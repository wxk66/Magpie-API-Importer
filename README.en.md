<div align="center">

# Magpie API Importer

### One-click import for New API / Sub2API keys into Magpie

[中文](./README.md) ｜ **English**

A lightweight Tampermonkey userscript that adds an "Add to Magpie" button to every API key row. After clicking, pick the API protocol and the script hands the key, endpoint and site info to Magpie's local confirmation dialog.

![Lightweight](https://img.shields.io/badge/lightweight-single%20file-20a779)
![Tampermonkey](https://img.shields.io/badge/Tampermonkey-userscript-00485B?logo=tampermonkey)
![Dependencies](https://img.shields.io/badge/dependencies-none-4c1)

</div>

## Features

- **Single lightweight file**: one `.user.js`, no build step, no dependencies.
- **Per-row import**: the button appears in each API key row or card, so you can choose exactly which key to import.
- **Full key detection**: if the page masks the key, the script tries the row's own copy button and captures what it copies; it stops when no full key can be confirmed.
- **Per-site provider ID**: `id` is derived from the site host (`go.go.example-site.xyz` → `go-go-example-site-xyz`), so different sites never overwrite each other's provider in Magpie.
- **Protocol picker on the page**: clicking the button opens a menu with OpenAI Chat Completions, OpenAI Responses, Anthropic Messages and Google Gemini. The last choice is remembered; the default is OpenAI Chat Completions.
- **Auto-filled site info**: the name comes from the site config `site_name` (Sub2API `window.__APP_CONFIG__.site_name`, NewAPI `localStorage.user.system_name`) → `og:site_name` → page title → host; the per-row key name is no longer used. The icon is taken from favicon / apple-touch-icon / `og:image` (https only). `website` is sent as well.
- **Local confirmation**: Magpie shows its own import dialog; nothing is added until you confirm.
- **No external requests**: the script never sends the key to a third-party server and never stores it.

## Install

1. Install the Tampermonkey browser extension.
2. Open [`add-to-magpie.user.js`](./add-to-magpie.user.js) and copy the whole file.
3. Create a new script in Tampermonkey and paste it in.
4. Open the API Keys page of New API or Sub2API and find the "添加到 Magpie" button on the target key row.

Script version: `1.4.0`. To update, overwrite the old script with the new content, save and refresh the page.

## Usage

Click "添加到 Magpie" on the target key row. The script reads the full key (clicking the row's own "Copy" button and capturing the clipboard when needed), then opens a protocol menu below the button:

| Menu item | Parameter sent to Magpie | URL rule |
| --- | --- | --- |
| OpenAI Chat Completions | `chat` | site `/v1` URL |
| OpenAI Responses | `responses` | site `/v1` URL |
| Anthropic Messages | `anthropic` | site root (without `/v1`) |
| Google Gemini | `gemini` | site URL with `/v1` replaced by `/v1beta` |

After you choose, the script opens `magpie://import?...` carrying `id`, `name`, `key`, `website`, `icon` (when an https icon is available) and the endpoint for the chosen protocol.

If the button says "请先用原按钮复制完整 Key", the page did not give the script a full key. Use the site's own reveal or copy function and try again. Masked or truncated keys are never passed to Magpie.

## Privacy and security

The API key is passed to the locally registered Magpie app as a `magpie://import` link parameter. The browser may ask whether to open the app. Check the provider name, ID, protocol and base URL in Magpie's confirmation dialog before saving.

The userscript matches all HTTP/HTTPS pages so it works on custom domains, and only adds buttons on detected key pages. The source contains no network requests or key storage; it only remembers the last chosen protocol in `localStorage`.

## Compatibility

The script assumes a typical API key list layout, the `sk-` key prefix and an OpenAI-compatible `/v1` base URL. Sites may change their page structure or copy behaviour; if no button appears, or copying returns a masked value, the site needs its own adaptation.

## Acknowledgements

Thanks to the [linux.do](https://linux.do) forum for discussion and feedback.

## References

- [Magpie import link docs](https://usemagpie.ai/docs/import)
- [Sub2API](https://v4.gh-proxy.org/https://github.com/Wei-Shaw/sub2api)
- [New API](https://v4.gh-proxy.org/https://github.com/QuantumNous/new-api)
