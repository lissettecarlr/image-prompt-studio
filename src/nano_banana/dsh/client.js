window.__ModuleLoader__.load({
  id: 'dsh-nano-banana-plugin',
  factory(require) {
    const { createElement: h, useEffect, useId, useRef, useState, useSyncExternalStore } = require('react')
    const protocols = {
      'openai-compatible': {
        label: 'OpenAI 兼容',
        description: '使用 Images API 的服务商或自定义网关',
        baseURL: 'https://api.openai.com/v1',
        models: ['gpt-image-2'],
      },
      google: {
        label: 'Google Gemini',
        description: '使用 Gemini 原生接口，可填写自定义网关',
        baseURL: 'https://generativelanguage.googleapis.com/v1beta',
        models: ['gemini-3-pro-image-preview', 'gemini-3.1-flash-image-preview'],
      },
    }
    const blank = { label: '', protocol: 'openai-compatible', baseURL: '', model: '' }
    const emptyProviders = Object.freeze({})
    const styles = `
      .nb-channel {
        --nb-text: var(--dsw-alias-label-primary, CanvasText);
        --nb-muted: var(--dsw-alias-label-secondary, CanvasText);
        --nb-border: var(--dsw-alias-settings-card-stroke, GrayText);
        --nb-fill: var(--dsw-alias-settings-card-fill, Canvas);
        --nb-accent: var(--dsw-alias-state-business-primary, LinkText);
        --nb-error: var(--dsw-alias-state-error-primary, #db504b);
        display: grid; gap: 16px; max-width: 780px;
        color: var(--nb-text); font: inherit; line-height: 1.5;
      }
      .nb-channel :where(h3, h4, p, ul, fieldset) { margin: 0; }
      .nb-channel :where(h3, h4) { color: var(--nb-text); font-weight: 650; }
      .nb-channel h3 { font-size: 18px; }
      .nb-channel h4 { font-size: 15px; overflow-wrap: anywhere; }
      .nb-channel :where(.nb-header, .nb-row, .nb-actions, .nb-identity) {
        display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      }
      .nb-channel :where(.nb-header, .nb-row) { justify-content: space-between; gap: 12px; }
      .nb-channel :where(.nb-list, .nb-form, .nb-field) { display: grid; gap: 10px; }
      .nb-channel .nb-list { list-style: none; padding: 0; }
      .nb-channel :where(.nb-card, .nb-empty, .nb-form) {
        box-sizing: border-box; border: 1px solid var(--nb-border);
        border-radius: var(--dsw-radius-xl, 12px); background: var(--nb-fill);
        padding: 14px 16px; min-width: 0;
      }
      .nb-channel .nb-empty { display: grid; gap: 4px; padding: 24px 16px; }
      .nb-channel :where(.nb-muted, .nb-status, .nb-error, .nb-chip) { font-size: 13px; }
      .nb-channel .nb-muted { color: var(--nb-muted); overflow-wrap: anywhere; }
      .nb-channel .nb-error { color: var(--nb-error); }
      .nb-channel .nb-status { color: var(--dsw-alias-state-success-primary, var(--nb-text)); }
      .nb-channel .nb-chip {
        color: var(--nb-muted); border: 1px solid var(--nb-border);
        border-radius: 999px; padding: 1px 7px; font-size: 11px;
      }
      .nb-channel .nb-default { color: var(--nb-accent); border-color: var(--nb-accent); }
      .nb-channel .nb-missing { color: var(--dsw-alias-state-warn-label, var(--nb-muted)); }
      .nb-channel button {
        box-sizing: border-box; min-height: 34px; padding: 5px 12px;
        border: 1px solid var(--nb-border); border-radius: var(--dsw-radius-sm, 7px);
        font: inherit; font-size: 13px; font-weight: 550;
        color: var(--nb-text); background: transparent; cursor: pointer;
      }
      .nb-channel button:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, currentColor 8%, transparent));
      }
      .nb-channel .nb-primary {
        border-color: transparent; background: var(--dsw-alias-button-primary-fill, Highlight);
        color: var(--dsw-alias-label-primary-foreground, HighlightText);
      }
      .nb-channel .nb-primary:hover:not(:disabled) {
        background: var(--dsw-alias-button-primary-hover, Highlight);
      }
      .nb-channel .nb-danger { color: var(--nb-error); }
      .nb-channel button:disabled { opacity: .55; cursor: default; }
      .nb-channel :where(button, input, summary, .nb-choice):focus-visible,
      .nb-channel .nb-choice:has(:focus-visible) { outline: 2px solid var(--nb-accent); outline-offset: 2px; }
      .nb-channel .nb-form { gap: 16px; }
      .nb-channel fieldset { min-width: 0; padding: 0; border: 0; }
      .nb-channel legend { padding: 0; margin-bottom: 7px; font-weight: 600; }
      .nb-channel .nb-grid {
        display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr)); gap: 12px;
      }
      .nb-channel .nb-choice {
        display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px;
        align-items: start; padding: 10px; border-radius: 8px;
        border: 1px solid var(--nb-border); cursor: pointer;
      }
      .nb-channel .nb-choice:has(:checked) {
        border-color: var(--nb-accent);
        background: color-mix(in srgb, var(--nb-accent) 8%, transparent);
      }
      .nb-channel .nb-choice input { margin: 4px 0 0; accent-color: var(--nb-accent); }
      .nb-channel .nb-choice span { display: block; }
      .nb-channel .nb-field { gap: 5px; align-content: start; min-width: 0; }
      .nb-channel .nb-field label { font-weight: 600; }
      .nb-channel .nb-field input {
        box-sizing: border-box; width: 100%; min-width: 0; min-height: 36px;
        border: 1px solid var(--dsw-alias-border-l3, var(--nb-border));
        border-radius: var(--dsw-radius-sm, 7px); padding: 6px 10px;
        color: var(--nb-text); background: var(--dsw-alias-settings-module-fill, Field);
        font: inherit; font-size: 14px;
      }
      .nb-channel .nb-field input::placeholder { color: var(--nb-muted); opacity: .8; }
      .nb-channel .nb-field input[aria-invalid=true] { border-color: var(--nb-error); }
      .nb-channel .nb-advanced { border-top: 1px solid var(--nb-border); padding-top: 12px; }
      .nb-channel .nb-advanced summary { cursor: pointer; color: var(--nb-muted); width: fit-content; }
      .nb-channel .nb-advanced[open] summary { margin-bottom: 10px; }
      .nb-channel .nb-advanced code { overflow-wrap: anywhere; }
      .nb-channel .nb-footer { border-top: 1px solid var(--nb-border); padding-top: 12px; }
      .nb-channel .nb-footer .nb-actions { margin-inline-start: auto; }
    `

    function channelName(id, channel) {
      return channel.label || id
    }

    function channelId(label, model, providers) {
      const slug = (text) => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      const stem = [slug(label), slug(model)].find(Boolean)?.slice(0, 26).replace(/-+$/, '')
      const base = stem ? `image-${stem}` : 'image'
      let id = base
      for (let n = 2; Object.hasOwn(providers, id); n++) id = `${base}-${n}`
      return id
    }

    function parseURL(text) {
      try {
        return new URL(text.trim())
      } catch {
        return null
      }
    }

    function httpURL(text) {
      const url = parseURL(text)
      return url && ['https:', 'http:'].includes(url.protocol) && url.hostname && !url.username && !url.password
        && !url.search && !url.hash ? url : null
    }

    async function writeConfig(form, ops, revision) {
      if (!await form.mutate(ops, revision)) throw new Error('渠道配置未能保存。请返回列表，刷新配置后重试。')
    }

    async function writeKey(credentials, ref, value, failure) {
      try {
        if ((await credentials.set(ref, value)).ok) return
      } catch {}
      throw new Error(failure)
    }

    function Field({ label, hint, error, ...props }) {
      const id = useId()
      return h('div', { className: 'nb-field' },
        h('label', { htmlFor: id }, label),
        h('input', { ...props, id, 'aria-invalid': error ? true : undefined, 'aria-describedby': hint || error ? `${id}-info` : undefined }),
        (hint || error) && h('p', { id: `${id}-info`, className: error ? 'nb-error' : 'nb-muted' }, error || hint))
    }

    function ChannelEditor({ selected, snapshot, form, credentials, credentialState, onCancel, onSaved }) {
      const providers = snapshot.value.providers || emptyProviders
      const [saved] = useState(() => providers[selected])
      const [revision, setRevision] = useState(snapshot.revision)
      const [draft, setDraft] = useState(() => ({ ...blank, ...saved }))
      const [key, setKey] = useState('')
      const [busy, setBusy] = useState(false)
      const [errors, setErrors] = useState({})
      const [status, setStatus] = useState('')
      const [confirmRemove, setConfirmRemove] = useState(false)
      const modelsId = useId()
      const title = useRef(null)
      useEffect(() => { title.current?.focus() }, [])
      const protocol = protocols[draft.protocol]
      const url = httpURL(draft.baseURL)
      const originChanged = Boolean(saved?.baseURL && url && httpURL(saved.baseURL)?.origin !== url.origin)
      const credentialName = saved?.apiKeyRef
      const keyRequired = !credentialName || originChanged || credentialState === false
      const nextDefault = Object.keys(providers).find((id) => id !== selected)
      const removeDefault = selected === snapshot.value.activeProvider

      function edit(field, value) {
        setDraft((current) => ({ ...current, [field]: value }))
        setErrors((current) => ({ ...current, [field]: '' }))
        setStatus('')
      }

      function changeProtocol(value) {
        setDraft((current) => ({
          ...current,
          protocol: value,
          baseURL: !saved && (!current.baseURL || current.baseURL === protocols.google.baseURL)
            ? (value === 'google' ? protocols.google.baseURL : '') : current.baseURL,
        }))
        setErrors({})
        setStatus('')
      }

      async function save(event) {
        event.preventDefault()
        if (busy || !snapshot.writable || confirmRemove) return
        const formElement = event.currentTarget
        const model = draft.model.trim()
        const apiKey = key.trim()
        const validation = {}
        if (!url) validation.baseURL = '请输入完整的 HTTP(S) API 地址。地址中不能包含密钥、查询参数或片段。'
        if (!model) validation.model = '请输入服务商提供的图片模型 ID。'
        if (keyRequired && !apiKey) validation.key = originChanged ? '请填写新接口地址对应的 API Key。' : '请填写服务商提供的 API Key。'
        setErrors(validation)
        setStatus('')
        const firstError = Object.keys(validation)[0]
        if (firstError) {
          const input = formElement.elements.namedItem(firstError)
          input?.focus()
          return
        }

        setBusy(true)
        try {
          const id = selected || channelId(draft.label.trim(), model, providers)
          // A fresh reference keeps the old channel usable until an address change is committed.
          const newRef = !credentialName || originChanged
          const nonce = newRef ? Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase() : ''
          const apiKeyRef = newRef ? `IMAGE_PROMPT_STUDIO_${id.replaceAll('-', '_').toUpperCase()}_${nonce}` : credentialName
          if (newRef) await writeKey(credentials, apiKeyRef, apiKey, 'API Key 未保存，请重试。')
          const ops = [{ op: 'set', path: ['providers', id], value: {
            label: draft.label.trim() || (selected ? '' : model), protocol: draft.protocol,
            baseURL: url.href, model, apiKeyRef,
          } }]
          if (!snapshot.value.activeProvider) ops.push({ op: 'set', path: ['activeProvider'], value: id })
          if (newRef && !await form.mutate(ops, revision)) {
            // The Host refused the config write. Only the new, unreferenced key belongs to this attempt.
            await credentials.unset(apiKeyRef).catch(() => {})
            throw new Error('渠道配置未能保存。请返回列表，刷新配置后重试。')
          }
          if (!newRef) {
            await writeConfig(form, ops, revision)
            setRevision(form.getSnapshot().revision)
            if (apiKey) await writeKey(credentials, apiKeyRef, apiKey, '渠道信息已保存，API Key 未更新。请重试。')
          }
          onSaved('渠道已保存。')
        } catch (error) {
          setStatus(error.message)
        } finally {
          setBusy(false)
        }
      }

      async function remove() {
        setBusy(true)
        setStatus('')
        try {
          const ops = [{ op: 'unset', path: ['providers', selected] }]
          if (removeDefault) ops.push({ op: 'set', path: ['activeProvider'], value: nextDefault || '' })
          await writeConfig(form, ops, revision)
          onSaved('渠道已移除。')
        } catch (error) {
          setStatus(error.message)
        } finally {
          setBusy(false)
        }
      }

      const field = (name, label, props) => h(Field, {
        name, label, value: draft[name], error: errors[name], onChange: (event) => edit(name, event.target.value), ...props,
      })
      return h('form', { className: 'nb-form', onSubmit: save, noValidate: true },
        h('h4', { ref: title, tabIndex: -1 }, selected ? `渠道设置 · ${channelName(selected, saved)}` : '新增渠道'),
        h('fieldset', { disabled: busy || !snapshot.writable || confirmRemove },
          h('legend', null, '接口类型'),
          h('div', { className: 'nb-grid' }, Object.entries(protocols).map(([value, info]) =>
            h('label', { key: value, className: 'nb-choice' },
              h('input', { name: modelsId, type: 'radio', checked: draft.protocol === value, onChange: () => changeProtocol(value) }),
              h('span', null, h('strong', null, info.label), h('span', { className: 'nb-muted' }, info.description)))))),
        h('fieldset', { className: 'nb-form', disabled: busy || !snapshot.writable || confirmRemove },
          field('baseURL', 'API 地址（Base URL）', {
            type: 'url', placeholder: protocol.baseURL, required: true, spellCheck: false,
            hint: draft.protocol === 'google' ? '使用自定义网关时，填写服务商提供的 API 根地址。' : '填写服务商提供的 API 根地址，通常以 /v1 结尾。',
          }),
          h('div', { className: 'nb-grid' },
            field('model', '图片模型', {
              required: true, placeholder: protocol.models[0], list: modelsId, spellCheck: false,
              hint: '可选用建议值，也可以填写服务商提供的模型 ID。',
            }),
            field('label', '渠道名称（选填）', { placeholder: '例如「我的生图网关」', hint: '留空时，新渠道会使用模型名。' })),
          h('datalist', { id: modelsId }, protocol.models.map((model) => h('option', { key: model, value: model }))),
          h(Field, {
            name: 'key', label: 'API Key', type: 'password', autoComplete: 'new-password',
            value: key, required: keyRequired, error: errors.key,
            onChange: (event) => { setKey(event.target.value); setErrors((current) => ({ ...current, key: '' })); setStatus('') },
            placeholder: keyRequired ? '粘贴 API Key' : '留空保留当前 Key',
            hint: originChanged ? '接口域名或端口已变更，请提供新地址的 Key。'
              : credentialState === true ? '已保存 API Key。留空保留，需要替换时再填写。' : undefined,
          }),
          selected && h('details', { className: 'nb-advanced' },
            h('summary', null, '查看渠道 ID'),
            h('p', { className: 'nb-muted' }, '对话中可用渠道 ID 指定此渠道 ', h('code', null, selected)))),
        status && h('p', { role: 'alert', className: 'nb-error' }, status),
        confirmRemove
          ? h('div', { className: 'nb-row nb-footer' },
            h('p', null, `移除「${channelName(selected, saved)}」？`,
              removeDefault && (nextDefault ? `「${channelName(nextDefault, providers[nextDefault])}」将成为默认渠道。` : '移除后将暂无图片渠道。')),
            h('div', { className: 'nb-actions' },
              h('button', { type: 'button', disabled: busy, onClick: () => { setConfirmRemove(false); setStatus('') } }, '取消移除'),
              h('button', { type: 'button', className: 'nb-danger', disabled: busy || !snapshot.writable, onClick: remove }, '确认移除')))
          : h('div', { className: 'nb-row nb-footer' },
            selected && h('button', { type: 'button', className: 'nb-danger', disabled: busy || !snapshot.writable, onClick: () => { setConfirmRemove(true); setStatus('') } }, '移除渠道'),
            h('div', { className: 'nb-actions' },
              h('button', { type: 'button', disabled: busy, onClick: onCancel }, '取消'),
              h('button', { type: 'submit', className: 'nb-primary', disabled: busy || !snapshot.writable }, busy ? '保存中…' : '保存渠道'))))
    }

    function ChannelPage({ form, credentials }) {
      const snapshot = useSyncExternalStore((notify) => form.subscribe(notify), () => form.getSnapshot())
      const providers = snapshot.value?.providers || emptyProviders
      const [editor, setEditor] = useState(null)
      const [feedback, setFeedback] = useState(null)
      const [busy, setBusy] = useState(false)
      const [keyStates, setKeyStates] = useState({})
      const [keyRefresh, setKeyRefresh] = useState(0)
      useEffect(() => {
        const refs = [...new Set(Object.values(providers).map(({ apiKeyRef }) => apiKeyRef).filter(Boolean))]
        let live = true
        async function readKeyStates() {
          const states = {}
          for (let index = 0; index < refs.length; index += 64) {
            const result = await credentials.describe(refs.slice(index, index + 64)).catch(() => null)
            if (!live) return
            if (result?.ok) Object.assign(states, result.value)
          }
          setKeyStates(states)
        }
        readKeyStates()
        return () => { live = false }
      }, [credentials, providers, keyRefresh])

      function openEditor(id) {
        setFeedback(null)
        setEditor(id)
      }

      async function makeDefault(id) {
        setBusy(true)
        setFeedback(null)
        try {
          await writeConfig(form, [{ op: 'set', path: ['activeProvider'], value: id }], snapshot.revision)
          setFeedback({ message: `已将「${channelName(id, providers[id])}」设为默认渠道。` })
        } catch (error) {
          setFeedback({ error: true, message: error.message })
        } finally {
          setBusy(false)
        }
      }

      const entries = Object.entries(providers)
      const canEdit = snapshot.writable && !busy
      const showEditor = editor !== null && (!editor || Object.hasOwn(providers, editor))
      return h('section', { className: 'nb-channel', 'aria-label': '图片渠道' },
        h('style', null, styles),
        h('header', { className: 'nb-header' },
          h('h3', null, '图片渠道'),
          snapshot.value && !showEditor && h('button', {
            type: 'button', className: 'nb-primary', disabled: !canEdit, onClick: () => openEditor(''),
          }, '新增渠道')),
        !snapshot.value ? h('p', { className: 'nb-muted', role: 'status' }, snapshot.status === 'unavailable' ? '配置不可用，请检查插件是否已启用。' : '正在读取图片渠道配置…')
          : h('div', { className: 'nb-list' },
            !snapshot.writable && h('p', { className: 'nb-muted', role: 'status' }, '当前配置为只读。'),
            showEditor
              ? h(ChannelEditor, {
                key: editor, selected: editor, snapshot, form, credentials,
                credentialState: keyStates[providers[editor]?.apiKeyRef]?.configured,
                onCancel: () => setEditor(null),
                onSaved(message) {
                  setEditor(null)
                  setFeedback({ message })
                  setKeyRefresh((value) => value + 1)
                },
              })
              : !entries.length
                ? h('div', { className: 'nb-empty' },
                  h('h4', null, '还没有图片渠道'),
                  h('p', { className: 'nb-muted' }, '添加你的图片模型渠道后，即可在 DSH 对话中生成图片。'))
                : h('ul', { className: 'nb-list', 'aria-label': '已添加的图片渠道' },
                  entries.map(([id, channel]) => {
                    const isDefault = snapshot.value.activeProvider === id
                    const keyState = channel.apiKeyRef ? keyStates[channel.apiKeyRef]?.configured : false
                    const keyLabel = keyState === true ? '密钥已保存' : keyState === false ? '未配置密钥' : '密钥状态未确认'
                    return h('li', { key: id, className: 'nb-card nb-row' },
                      h('div', null,
                        h('div', { className: 'nb-identity' },
                          h('h4', null, channelName(id, channel)),
                          isDefault && h('span', { className: 'nb-chip nb-default' }, '默认'),
                          h('span', { className: keyState === false ? 'nb-chip nb-missing' : 'nb-chip' }, keyLabel)),
                        h('p', { className: 'nb-muted' }, [protocols[channel.protocol]?.label, channel.model, httpURL(channel.baseURL || '')?.host].filter(Boolean).join(' · '))),
                      h('div', { className: 'nb-actions' },
                        !isDefault && h('button', { type: 'button', disabled: !canEdit, onClick: () => makeDefault(id) }, '设为默认'),
                        h('button', { type: 'button', disabled: busy, onClick: () => openEditor(id) }, snapshot.writable ? '编辑' : '查看')))
                  })),
            feedback && h('p', { role: feedback.error ? 'alert' : 'status', className: feedback.error ? 'nb-error' : 'nb-status' }, feedback.message)))
    }

    return {
      inject: ['slots', 'configForms', 'remote.credentials'],
      apply(ctx) {
        const form = ctx.configForms.get('nano-banana-prompt')
        const credentials = ctx.get('remote.credentials')
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: 'dsh-nano-banana-plugin',
          inject: () => ({ form, credentials }),
        }, ChannelPage))
      },
    }
  },
})
