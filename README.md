<div align="center">

# Magpie API Importer

### 轻量的一键导入脚本 · 将 New API / Sub2API Key 导入 Magpie

**中文** ｜ [English](./README.en.md)

一个轻量 Tampermonkey 用户脚本。在 Key 列表的每一行添加「添加到 Magpie」按钮，点击后选择 API 协议，将该行的 API Key、端点地址与站点信息带入 Magpie 确认导入。

![轻量单文件](https://img.shields.io/badge/轻量-单文件-20a779)
![Tampermonkey](https://img.shields.io/badge/Tampermonkey-用户脚本-00485B?logo=tampermonkey)
![依赖](https://img.shields.io/badge/依赖-零依赖-4c1)

</div>

## 特点

- **轻量单文件**：一个 `.user.js` 文件，无构建步骤、无额外依赖。
- **逐行导入**：按钮出现在对应 API Key 的行或卡片中，方便选择要导入的 Key。
- **识别完整密钥**：页面遮罩 Key 时，尝试调用该行原有的复制按钮获取完整内容；无法确认完整值时停止导入。
- **独立供应商 ID**：按站点域名生成 `id`（如 `go.go.example-site.xyz` → `go-go-example-site-xyz`），不同站点不会互相覆盖同一个 Magpie 供应商。
- **网页侧选择协议**：点击按钮后弹出菜单，可选 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini；记住上次选择，默认 OpenAI Chat Completions。
- **自动填充站点信息**：名称取站点配置 `site_name`（Sub2API 的 `window.__APP_CONFIG__.site_name`、NewAPI 的 `localStorage.user.system_name`）→ `og:site_name` → 页面标题 → 域名，不再使用行内 Key 名称；图标取 favicon / apple-touch-icon / `og:image`（仅 https）；同时传入 `website`。
- **本机确认**：由 Magpie 展示导入确认界面，确认后才添加供应商。
- **无外部请求**：脚本不把 Key 发送到第三方服务器，也不保存 Key。

## 安装

1. 安装 Tampermonkey 浏览器扩展。
2. 打开 [`add-to-magpie.user.js`](./add-to-magpie.user.js)，复制全部内容。
3. 在 Tampermonkey 中新建脚本并粘贴保存。
4. 打开 New API 或 Sub2API 的 API Key 页面，找到目标 Key 行中的「添加到 Magpie」按钮。

脚本版本：`1.4.0`。更新时用新版脚本内容覆盖旧脚本，保存后刷新页面。

## 使用

点击目标 Key 所在行的「添加到 Magpie」。脚本会读取完整 Key（必要时点按同一行的「复制 / Copy」按钮并捕获其复制内容），随后在按钮下方弹出协议菜单：

| 菜单选项 | 传给 Magpie 的参数 | 地址规则 |
| --- | --- | --- |
| OpenAI Chat Completions | `chat` | 站点 `/v1` 地址 |
| OpenAI Responses | `responses` | 站点 `/v1` 地址 |
| Anthropic Messages | `anthropic` | 站点根地址（去掉 `/v1`） |
| Google Gemini | `gemini` | 站点地址把 `/v1` 换成 `/v1beta` |

选择后脚本打开 `magpie://import?...`，参数包含 `id`、`name`、`key`、`website`、`icon`（有可用图标时）以及所选协议对应的端点。

如果按钮提示「请先用原按钮复制完整 Key」，说明页面没有向脚本提供完整密钥。请在网站中使用其显示或复制功能后再操作。脚本不会把遮罩字符或截断内容传给 Magpie。

## 隐私与安全

API Key 会作为 `magpie://import` 链接参数交给本机已注册的 Magpie 应用。浏览器可能会询问是否打开该应用。请在 Magpie 确认界面核对供应商名称、ID、协议和 Base URL，再决定是否保存。

用户脚本的匹配范围是 HTTP/HTTPS 页面，以兼容使用自定义域名部署的站点；脚本只在检测到 Key 页面后添加按钮。脚本源码不包含网络请求或密钥存储逻辑，仅在 `localStorage` 记住上次选择的协议。

## 兼容范围

当前按常见 API Key 列表结构、`sk-` 密钥前缀和 `/v1` OpenAI 兼容地址处理。不同站点版本可能调整页面结构或复制按钮行为；若页面没有显示按钮，或复制功能只返回遮罩值，需要针对该站点适配。

## 致谢

感谢 [linux.do](https://linux.do) 论坛提供的交流与反馈。

## 参考

- [Magpie 导入链接文档](https://usemagpie.ai/docs/import)
- [Sub2API 项目](https://v4.gh-proxy.org/https://github.com/Wei-Shaw/sub2api)
- [New API 项目](https://v4.gh-proxy.org/https://github.com/QuantumNous/new-api)
