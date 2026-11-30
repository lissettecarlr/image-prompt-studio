import Schema from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { defineTool } from '@deepseek-ai/dsh-tools'
import promptSchema from './prompt-schema.json' with { type: 'json' }

export const name = 'nano-banana-prompt'
export const inject = ['tools', 'systemPrompt', 'credentials', 'attachments']

const ProviderConfig = Schema.object({
  label: Schema.string().default('').description('在配置页显示的渠道名称。'),
  protocol: Schema.union(['openai-compatible', 'google']).default('openai-compatible').description('图片接口协议。'),
  baseURL: Schema.string().default('').description('图片接口的 Base URL。'),
  model: Schema.string().default('').description('图片模型名称。'),
  apiKeyRef: Schema.string().role('credential-ref').default('').description('API Key 的 DSH 凭据引用。'),
})

export const Config = Schema.object({
  activeProvider: Schema.string().default('').volatile(),
  providers: Schema.dict(ProviderConfig).default({}).volatile(),
})

const fields = promptSchema.categories.flatMap((category) => category.fields)
const overlays = promptSchema.overlays || []

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function getAtPath(source, path) {
  let current = source
  for (const key of path) {
    if (!isObject(current) || !Object.prototype.hasOwnProperty.call(current, key)) return undefined
    current = current[key]
  }
  return current
}

function setAtPath(target, path, value) {
  let current = target
  for (const key of path.slice(0, -1)) {
    if (!isObject(current[key])) current[key] = {}
    current = current[key]
  }
  current[path[path.length - 1]] = value
}

function normalizeValue(field, value) {
  if (field.type === 'string_list') {
    if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean)
    if (value === undefined || value === null || value === '') return []
    return String(value).split(',').map((item) => item.trim()).filter(Boolean)
  }
  if (value === undefined || value === null) return ''
  return typeof value === 'string' ? value.trim() : String(value)
}

function normalizePrompt(source) {
  if (!isObject(source)) throw new Error('prompt 必须是结构化 JSON 对象')
  const document = structuredClone(source)
  for (const field of fields) {
    const nested = getAtPath(source, field.path)
    const value = nested ?? source[field.id] ?? source[field.widget_key]
    setAtPath(document, field.path, normalizeValue(field, value))
    if (field.id !== field.path[0]) delete document[field.id]
    if (field.widget_key !== field.path[0]) delete document[field.widget_key]
  }
  if (!fields.some((field) => {
    const value = getAtPath(document, field.path)
    return value.length > 0
  }) && !document['角色线稿生成']?.启用) throw new Error('prompt 至少需要填写一个视觉字段')
  for (const overlay of overlays) {
    const value = getAtPath(source, overlay.path)
    if ((value === undefined || value === null) && overlay.default) setAtPath(document, overlay.path, overlay.default)
  }
  const keys = new Set([...promptSchema.root_order, ...Object.keys(document)])
  return Object.fromEntries([...keys].filter((key) => Object.hasOwn(document, key)).map((key) => [key, document[key]]))
}

function buildImagePrompt(document) {
  const { 特别要求: special, 角色线稿生成: lineArt, ...visible } = document
  const text = lineArt?.启用
    ? (typeof lineArt.提示词 === 'string' ? lineArt.提示词.trim() : '')
    : JSON.stringify(visible, null, 2)
  if (!text) throw new Error('线稿模式需要填写线稿提示词')
  return typeof special === 'string' && special.trim()
    ? `${text}\n\n${lineArt?.启用 ? '额外要求' : '特别要求'}：${special.trim()}`
    : text
}

function imageOutput(verb) {
  return {
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        attachment: {
          type: 'object',
          required: true,
          additionalProperties: false,
          properties: {
            attachmentId: { type: 'string', required: true },
            mediaType: { type: 'string', required: true },
            bytes: { type: 'integer', required: true },
            width: { type: 'integer', required: true },
            height: { type: 'integer', required: true },
            name: { type: 'string' },
            originalDimensions: {
              type: 'object',
              additionalProperties: false,
              properties: {
                width: { type: 'integer', required: true },
                height: { type: 'integer', required: true },
              },
            },
          },
        },
        provider: { type: 'string', required: true },
        model: { type: 'string', required: true },
      },
    },
    render: (_args, value) => [{
      type: 'text',
      text: `${verb} one image with ${value.provider}/${value.model}. The image is attached to the conversation.`,
    }, { type: 'image', attachment: value.attachment }],
    presentationMeta: (_args, value) => ({ kind: 'image-prompt-studio-image', attachment: value.attachment, provider: value.provider, model: value.model }),
  }
}

function httpURL(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error('请填写有效的 HTTP 或 HTTPS 地址')
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('图片地址必须使用 HTTP 或 HTTPS，凭据请填写在 API Key 字段')
  }
  return url
}

async function readBytes(response, limit) {
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`图片接口请求失败（HTTP ${response.status}）`)
  }
  const reader = response.body?.getReader()
  if (!reader) throw new Error('图片接口返回空响应')
  const parts = []
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(parts, bytes)
      bytes += value.byteLength
      if (bytes > limit) throw new Error('图片接口响应超过 DSH 大小限制')
      parts.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

function imageType(data) {
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png'
  if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg'
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (['GIF87a', 'GIF89a'].includes(data.toString('ascii', 0, 6))) return 'image/gif'
  throw new Error('图片接口返回了无法识别的图像格式')
}

async function requestImage(provider, args, refs, apiKey, signal, limit) {
  const endpoint = httpURL(provider.baseURL)
  if (endpoint.search || endpoint.hash) throw new Error('Base URL 不能包含查询参数或片段')
  const basePath = endpoint.pathname.replace(/\/+$/, '')
  const headers = new Headers()
  let body
  const google = provider.protocol === 'google'
  if (google) {
    endpoint.pathname = `${basePath}/models/${encodeURIComponent(provider.model.replace(/^models\//, ''))}:generateContent`
    headers.set('x-goog-api-key', apiKey)
    const parts = [{ text: args.prompt }, ...refs.map((ref) => ({
      inlineData: { mimeType: ref.ref.mediaType, data: Buffer.from(ref.data).toString('base64') },
    }))]
    body = {
      contents: [{ parts }],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
        ...(args.aspect_ratio ? { imageConfig: { aspectRatio: args.aspect_ratio } } : {}),
      },
    }
    if (args.size) throw new Error('Google Gemini 生图请使用 aspect_ratio')
  } else {
    endpoint.pathname = `${basePath.replace(/\/images\/(?:generations|edits)$/, '')}/images/${refs.length ? 'edits' : 'generations'}`
    headers.set('authorization', `Bearer ${apiKey}`)
    const size = args.size || (Object.hasOwn(OPENAI_SIZES, args.aspect_ratio) ? OPENAI_SIZES[args.aspect_ratio] : '')
    if (!size && args.aspect_ratio) throw new Error('此协议请使用 size 指定该画幅的像素尺寸')
    body = { model: provider.model, prompt: args.prompt, ...(size ? { size } : {}) }
    if (refs.length) {
      const form = new FormData()
      for (const [key, value] of Object.entries(body)) form.set(key, value)
      refs.forEach(({ ref, data }, index) => {
        const extension = ref.mediaType.split('/')[1]
        form.append(refs.length === 1 ? 'image' : 'image[]', new Blob([data], { type: ref.mediaType }), `reference-${index + 1}.${extension}`)
      })
      body = form
    }
  }
  if (!(body instanceof FormData)) {
    headers.set('content-type', 'application/json')
    body = JSON.stringify(body)
  }
  const response = await fetch(endpoint, {
    method: 'POST', headers, body, redirect: 'error', signal,
  })
  const raw = await readBytes(response, Math.ceil(limit * 4 / 3) + 1024 * 1024)
  let payload
  try {
    payload = JSON.parse(raw.toString())
  } catch {
    throw new Error('图片接口返回了无效的 JSON')
  }
  const item = payload?.data?.[0]
  const base64 = google
    ? payload?.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData.data
    : item?.b64_json
  let data
  if (typeof base64 === 'string' && base64.length) {
    data = Buffer.from(base64, 'base64')
  } else if (!google && typeof item?.url === 'string') {
    const url = httpURL(item.url)
    data = await readBytes(await fetch(url, { redirect: 'error', signal }), limit)
  } else {
    throw new Error('图片接口没有返回图片')
  }
  if (data.byteLength > limit) throw new Error('生成图片超过 DSH 大小限制')
  return { data, mediaType: imageType(data) }
}

async function resolveApiKey(ctx, provider) {
  if (!provider.apiKeyRef) throw new Error('请在「结构化生图工作室 → 图片渠道」中保存当前渠道的 API Key')
  const resolved = await ctx.credentials.resolve(credentialRef(provider.apiKeyRef))
  if (!resolved?.value) throw new Error(`未找到凭据 ${provider.apiKeyRef}`)
  return resolved.value
}

function activeProvider(config, requested) {
  const providers = config.providers || {}
  const id = requested || config.activeProvider
  if (!id || !Object.hasOwn(providers, id)) {
    throw new Error(requested
      ? `找不到指定的图片渠道 ${requested}，请检查「结构化生图工作室 → 图片渠道」`
      : '请在「结构化生图工作室 → 图片渠道」中添加并选择默认渠道')
  }
  const provider = providers[id]
  if (!provider.baseURL || !provider.model) throw new Error(`图片渠道 ${id} 缺少 Base URL 或模型`)
  return { id, provider }
}

const OPENAI_SIZES = { '1:1': '1024x1024', '3:2': '1536x1024', '2:3': '1024x1536' }
const imageParameters = {
  provider: { type: 'string', description: '用户指定渠道或模型时，填写对应的渠道 ID。用户未指定时省略此参数，使用默认渠道。' },
  aspect_ratio: { type: 'string', description: '如 16:9。OpenAI 接口其他画幅可用 size 指定实际像素值。' },
  size: { type: 'string', description: 'OpenAI 兼容接口的尺寸，如 1536x1024。与 aspect_ratio 任选其一。' },
}

const promptParameter = {
  type: 'string', required: true, description: 'image_prompt_studio_prepare_prompt 返回的 imagePrompt。',
}

async function referenceImages(ctx, exec, requested) {
  const messages = exec.agent?.session.deriveMessages() || []
  const imageRefs = (message) => Array.isArray(message?.content)
    ? message.content.filter((part) => part.type === 'image' && part.attachment).map((part) => part.attachment)
    : []
  const available = requested?.length
    ? new Map(messages.flatMap(imageRefs).map((ref) => [ref.attachmentId, ref]))
    : undefined
  const referenced = available
    ? requested.map((id) => available.get(id))
    : imageRefs(messages.findLast((message) => message.source?.kind === 'user'))
  const refs = referenced.length ? referenced : messages.map(imageRefs).findLast((images) => images.length) || []
  if (!refs.length || refs.some((ref) => !ref)) throw new Error('请上传参考图，或选择本对话中已有的图片附件')
  const limits = ctx.attachments.imageLimits
  if (refs.length > limits.maxImagesPerMessage || refs.reduce((total, ref) => total + ref.bytes, 0) > limits.maxMessageImageBytes) {
    throw new Error('参考图超过 DSH 数量或容量限制')
  }
  return Promise.all(refs.map((ref) => ctx.attachments.readImage(ref, exec.signal)))
}

export function apply(ctx, config) {
  async function generate(args, exec, refs = []) {
    exec.signal.throwIfAborted()
    if (!args.prompt.trim()) throw new Error('图片提示词不能为空')
    if (args.aspect_ratio && args.size) throw new Error('aspect_ratio 和 size 请选择一个')
    const { id, provider } = activeProvider({
      providers: config.providers.get(), activeProvider: config.activeProvider.get(),
    }, args.provider)
    const apiKey = await resolveApiKey(ctx, provider)
    const signal = AbortSignal.any([exec.signal, AbortSignal.timeout(180_000)])
    const generated = await requestImage(provider, args, refs, apiKey, signal, ctx.attachments.imageLimits.maxImageBytes)
    signal.throwIfAborted()
    const attachment = await ctx.attachments.saveImage({ ...generated, name: 'image-prompt-studio' })
    return { attachment, provider: id, model: provider.model }
  }

  ctx.tools.register(defineTool({
    name: 'image_prompt_studio_prepare_prompt',
    description: '校验并规范化结构化图片提示词，返回可传给 image_prompt_studio_generate_image 的 imagePrompt。',
    parameters: { prompt: { type: 'object', additionalProperties: true, required: true, description: '结构化图片提示词 JSON。' } },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { prompt: { type: 'object', additionalProperties: true, required: true }, imagePrompt: { type: 'string', required: true } } },
      render: (_args, value) => [{ type: 'text', text: `结构化提示词 JSON：\n${JSON.stringify(value.prompt, null, 2)}\n\nimagePrompt：\n${value.imagePrompt}` }],
    },
    async execute(args) {
      const prompt = normalizePrompt(args.prompt)
      return { prompt, imagePrompt: buildImagePrompt(prompt) }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'image_prompt_studio_generate_image',
    description: '通过结构化生图工作室配置的图片渠道生成一张图片。使用 image_prompt_studio_prepare_prompt 返回的 imagePrompt。',
    parameters: { prompt: promptParameter, ...imageParameters },
    output: imageOutput('Generated'),
    execute: (args, exec) => generate(args, exec),
  }))

  ctx.tools.register(defineTool({
    name: 'image_prompt_studio_edit_image',
    description: '通过结构化生图工作室配置的图片渠道，按结构化提示词编辑对话中的参考图。',
    parameters: {
      prompt: promptParameter,
      ...imageParameters,
      attachment_ids: { type: 'array', items: { type: 'string' }, description: '指定本对话的参考图附件 ID。省略时使用本轮上传或最近的图。' },
    },
    output: imageOutput('Edited'),
    async execute(args, exec) {
      return generate(args, exec, await referenceImages(ctx, exec, args.attachment_ids))
    },
  }))

  ctx.tools.register(defineTool({
    name: 'image_prompt_studio_generate_images',
    description: '通过结构化生图工作室配置的图片渠道，按多个结构化提示词批量生成图片。',
    parameters: {
      prompts: { type: 'array', items: { type: 'string' }, required: true, description: '每张图片的 imagePrompt，最多 10 条。' },
      ...imageParameters,
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { images: { type: 'array', items: { type: 'object', additionalProperties: true } }, failures: { type: 'array', items: { type: 'object', additionalProperties: true } } } },
      render: (_args, value) => [{ type: 'text', text: `已生成 ${value.images.length} 张图片，失败 ${value.failures.length} 张。` }, ...value.images.map((item) => ({ type: 'image', attachment: item.attachment }))],
    },
    async execute(args, exec) {
      if (args.prompts.length < 1 || args.prompts.length > 10) throw new Error('每批需要 1 至 10 条提示词')
      const result = { images: [], failures: [] }
      for (const [index, prompt] of args.prompts.entries()) {
        try {
          result.images.push(await generate({ ...args, prompt }, exec))
        } catch (error) {
          exec.signal.throwIfAborted()
          result.failures.push({ index, error: error instanceof Error ? error.message : String(error) })
        }
      }
      if (!result.images.length) throw new Error(result.failures[0].error)
      return result
    },
  }))

  ctx.systemPrompt.context({
    name: 'image-prompt-studio:workflow',
    order: 58,
    required: true,
    interpolate: false,
    text: () => {
      const defaultChannel = config.activeProvider.get()
      const channels = Object.entries(config.providers.get() || {})
        .filter(([, channel]) => channel.baseURL && channel.model)
        .map(([id, { label, model }]) => ({ id, label, model, isDefault: id === defaultChannel }))
      return [
        '用户要求使用结构化生图工作室（Image Prompt Studio）、创建结构化图片提示词，或使用此前由本插件准备的提示词时，使用本工作流。单独提到 Nano Banana、GPT Image 等图片模型名只表示模型选择。',
        '按以下字段路径组织 JSON，再调用 image_prompt_studio_prepare_prompt。',
        ...fields.map((field) => `${field.path.join(' → ')}${field.type === 'string_list' ? '（字符串数组）' : ''}`),
        '反向提示词可省略以使用默认值。特别要求可以单独填写。编辑既有 JSON 时保留用户未要求修改的字段。',
        '只请求 JSON 时返回工具给出的 prompt。请求生图时，把 imagePrompt 传给 image_prompt_studio_generate_image 或 image_prompt_studio_generate_images。有参考图并要求编辑时，使用 image_prompt_studio_edit_image。',
        `本插件的图片渠道（ID、名称、模型、默认状态）：${JSON.stringify(channels)}`,
        '用户未指定模型或渠道时省略 provider，使用默认渠道。用户指定模型或渠道时，在列表中匹配并填入渠道 ID。找不到对应渠道或有多个匹配时，先请用户确认。',
        '遇到生图错误时，按工具返回的信息说明原因。渠道在「结构化生图工作室 → 图片渠道」中配置。',
      ].join('\n')
    },
  })
}
