# GLM for Copilot Chat

Pick **GLM-5.1**, **GLM-5 Turbo**, **GLM-4.7**, and **GLM-4.5 Air** from the Copilot Chat model picker — zero config, BYOK.

## Quick Start

1. Install this extension
2. Run `GLM: Set API Key` from the Command Palette
3. Get your API key at [open.bigmodel.cn](https://open.bigmodel.cn/usercenter/apikeys)
4. Open Copilot Chat and select a GLM model from the picker

## Features

- **4 Models**: GLM-5.1, GLM-5 Turbo, GLM-4.7, GLM-4.5 Air
- **Thinking Mode**: Toggle reasoning on/off per model
- **Agent Tools**: Full function calling support for Copilot Agent mode
- **Vision Proxy**: Image attachments are described by a vision-capable model
- **BYOK**: Your API key stays secure in your OS keychain

## Configuration

| Setting | Description | Default |
|---|---|---|
| `glm-copilot.baseUrl` | API base URL | `https://open.bigmodel.cn/api/paas/v4` |
| `glm-copilot.maxTokens` | Max output tokens (0 = unlimited) | `0` |
| `glm-copilot.debug` | Enable diagnostic logging | `false` |
| `glm-copilot.visionModel` | Vision proxy model ID | Auto-detect |

## Commands

- `GLM: Set API Key` — Store your ZhiPu API key securely
- `GLM: Clear API Key` — Remove stored key
- `GLM: Get API Key` — Open the ZhiPu API key page
- `GLM: Set Vision Proxy Model` — Pick which model describes images
- `GLM: Open Settings` — Open extension settings
- `GLM: Show Logs` — Show diagnostic output

## License

MIT

---

<p align="center">
  <img src="https://img.shields.io/github/stars/yang66yang/GLM-for-Copilot-Chat?style=social" alt="GitHub stars">
  <img src="https://img.shields.io/github/forks/yang66yang/GLM-for-Copilot-Chat?style=social" alt="GitHub forks">
  <img src="https://img.shields.io/github/license/yang66yang/GLM-for-Copilot-Chat" alt="License">
  <img src="https://img.shields.io/github/v/tag/yang66yang/GLM-for-Copilot-Chat?label=version" alt="Version">
  <img src="https://img.shields.io/github/last-commit/yang66yang/GLM-for-Copilot-Chat" alt="Last Commit">
  <img src="https://img.shields.io/github/issues/yang66yang/GLM-for-Copilot-Chat" alt="Issues">
  <img src="https://visitor-badge.laobi.icu/badge?page_id=yang66yang.GLM-for-Copilot-Chat" alt="Visitors">
</p>

<p align="center">
  <img src="https://api.star-history.com/svg?repos=yang66yang/GLM-for-Copilot-Chat&type=Date" alt="Star History" width="600">
</p>
