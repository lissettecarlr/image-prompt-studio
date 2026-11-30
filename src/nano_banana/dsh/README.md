# 结构化生图工作室（Image Prompt Studio）· DSH 插件

在 DSH 对话中生成结构化图片提示词，并通过用户配置的模型生图。DSH 原生凭据和附件服务负责保存 API Key 和生成的图片。

## 安装

### 从 DSH 对话安装

在 DSH Web 中把下面一行发给 Agent，将示例路径替换成 DSH 服务器上的插件目录。

```text
请在当前 DSH profile 安装并启用「结构化生图工作室」，然后确认插件已加载。安装地址是 link:/绝对路径/仓库目录/src/nano_banana/dsh
```

Agent 可以把安装地址交给 `plugin_manager` 的 `install_bundle`。出现 DSH 安装确认时，在界面确认即可。如果工具返回重载提示，按提示处理后重新打开会话。

插件推送到 GitHub 后，同一句话可使用下面的 Git 地址。把占位符替换成包含插件的 40 位提交 SHA。

```text
git+https://github.com/lissettecarlr/nano-banana-prompt-studio.git#<commit-sha>&path:/src/nano_banana/dsh
```

这个地址的 `path:` 参数指向包含 `package.json` 和 `cordis.patch.yml` 的插件子目录。[DSH Git 插件地址格式](https://deepseek-harness.github.io/deepseek-harness/en/guide/plugin-market)

### 从终端安装

如果 `dsh` 可从终端直接调用，在 Image Prompt Studio 项目根目录执行以下命令。

```sh
dsh plugin --profile web add ./src/nano_banana/dsh
dsh --profile web --dump-config
```

如果 DSH 通过 npm 安装在单独的目录，请在 DSH 的安装目录使用本地 CLI，并填入 Image Prompt Studio 项目的实际路径。

```sh
./node_modules/.bin/dsh plugin --profile web add "link:/absolute/path/to/checkout/src/nano_banana/dsh"
./node_modules/.bin/dsh --profile web --dump-config
```

配置输出中，安装包标识为 `dsh-nano-banana-plugin`，配置条目 ID 为 `nano-banana-prompt`。这些标识用于让已安装的本地插件继续读取原有渠道配置和凭据引用。

## 配置图片模型

打开 DSH Web 的「插件」→「已安装」→「结构化生图工作室」（Image Prompt Studio）。在**图片渠道**中点「新增渠道」，选择接口类型，填写 API 地址、图片模型和 API Key，再点「保存渠道」。渠道名称可选，渠道 ID 自动生成。第一条渠道自动成为默认渠道，之后可在列表中点「设为默认」。每个渠道的模型和密钥状态都显示在列表中。

支持 OpenAI 兼容 Images API 和 Google Gemini 的 `generateContent`，也可以使用服务商提供的自定义网关。表单会按接口类型给出 API 地址示例和模型建议，模型 ID 也可自行填写。OpenAI 兼容接口返回图片下载链接时，插件会直接下载。编辑已有渠道时，点「查看渠道 ID」可复制 ID，用于在对话中指定渠道。

修改已保存的渠道时，API Key 留空会保留现有凭据。已安装旧版的本地链接插件时，重启 DSH Web、刷新浏览器，再打开新对话即可使用新的显示名和工具。

## 验证安装

新建 DSH 对话，先测试提示词生成。

```text
用结构化生图工作室写一份雨夜书店的图片提示词，只输出 JSON。
```

应看到 `image_prompt_studio_prepare_prompt` 调用，以及含有 `场景`、`相机`、`审美控制` 等字段的 JSON。确认提示词后，可在同一对话测试生图。

```text
用刚才的结构化提示词生成一张图。
```

应看到 `image_prompt_studio_generate_image` 调用，图片使用默认渠道生成并显示在对话里。也可以说「用刚才的结构化提示词，指定 Nano Banana 渠道生成一张图」，其中「Nano Banana」指你已配置的模型或渠道名称。

上传参考图后，可以说「用结构化生图工作室保留这个物体的轮廓，把背景改成蓝色」，Agent 会调用 `image_prompt_studio_edit_image`。OpenAI 兼容渠道做图生图时需支持 `/images/edits`。

官方插件开发参考见 [DeepSeek Harness 基础开发文档](https://deepseek-harness.github.io/deepseek-harness/develop/basic/) 和 [工具编写参考](https://deepseek-harness.github.io/deepseek-harness/reference/cookbook/adding-a-tool)。
