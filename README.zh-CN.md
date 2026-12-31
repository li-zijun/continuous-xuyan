<div align="center">

<img src="docs/assets/logo.png" alt="Continuous 研序" width="84" />

# Continuous · 研序

### 「研思有径，序以成章」 · *Continuous is created by Continuous*

**面向 Codex、Antigravity 与 Claude Code 的本机统一工作台。**<br/>
点开历史对话即在原会话继续，无需强迫新建；跨助手上下文可直达任意已有对话；多模型严谨对比、Git Worktree 防覆盖与一键回滚，全流程留在你自己的电脑里。

<p>
  <a href="https://li-zijun.github.io/continuous-xuyan/"><strong>🌐 产品官网</strong></a> ·
  <a href="README.md"><strong>English</strong></a> ·
  <a href="#-一键安装">一键安装</a> ·
  <a href="#-核心特性">核心特性</a> ·
  <a href="#-支持的本机-ai-客户端">支持的客户端</a> ·
  <a href="#-安全与隐私保护">安全与隐私</a> ·
  <a href="https://github.com/li-zijun/continuous-xuyan/discussions">社区讨论</a>
</p>

<p>
  <a href="https://github.com/li-zijun/continuous-xuyan/actions/workflows/ci.yml"><img src="https://github.com/li-zijun/continuous-xuyan/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/li-zijun/continuous-xuyan/releases"><img src="https://img.shields.io/github/v/release/li-zijun/continuous-xuyan?style=flat-square&color=0071e3" alt="Latest Release" /></a>
  <a href="https://github.com/li-zijun/continuous-xuyan/stargazers"><img src="https://img.shields.io/github/stars/li-zijun/continuous-xuyan?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/License-MIT-1d1d1f.svg?style=flat-square" alt="License: MIT" />
  <img src="https://img.shields.io/badge/官方直连-Codex%20%C2%B7%20Antigravity%20%C2%B7%20Claude%20Code-5856d6.svg?style=flat-square" alt="Supported CLIs" />
  <img src="https://img.shields.io/badge/隐私-100%25%20纯本机运行-1f9d55.svg?style=flat-square" alt="Local-First" />
</p>

<br/>

<img src="docs/assets/showcase.gif" alt="Continuous 研序 界面动态演示" width="100%" />

</div>

---

## ✨ 核心特性

- **历史对话点开即继续**：统一读取本机 Codex、Antigravity、Claude Code 与研序记录。默认直接恢复原会话（Codex `thread/resume`、Claude `--resume`、Antigravity `session/load`）与原工作目录——回到原客户端打开同一条历史依然能看到完整交流，不产生多余对话。
- **A 对话直接发给已有 B 对话**：无需被迫新建任务。勾选 A 对话中的关键片段，直接带入研序、Codex、Antigravity 或 Claude 中**已有的 B 对话**，保留 B 原有上下文。
- **多栏实时共享上下文、一键转交 & 底部直选模型**：开启双栏或四栏即自动增量共享对话进展（随时可一键切换为「独立盲评」）；底部输入框直接展示 `全部 / A · Codex / B · Antigravity / C · Claude` 胶囊栏，一键点选发请求的模型；每条回复下方支持**免弹窗一键交给另一助手**，同时保留推理档位不一致提醒与一键对齐。
- **10 种主流语言与国家文化排版**：支持简体中文、繁體中文、English、日本語、한국어、Español、Français、Deutsch、Português、Русский，品牌与标语自动切换对应文化风格的经典字体与标点（宋韵、明朝、明조、New York、Didot、Palatino、包豪斯几何、西里尔古典衬线）。
- **技能库、Harness 工程与 GitHub URL 安装**：内置 5 阶段 Harness 纪律（`Plan → Work → Review → Sync → Release`）；粘贴任意 `github.com` 技能或 Harness 链接即可扫描差异、来源、版本与许可证，确认后再安装。
- **安全护栏与一键回滚**：只读 / 改前确认 / 自动执行三档权限；原会话恢复失败绝不静默新建空白对话；审查模式彻底拦截写入；智能 Git Worktree（单助手直连可见未提交改动，多助手自动独立副本）配防覆盖冲突检测与一键回滚。
- **Auto-Research 7 阶段科研流水线**：文献 → 选题 → 方案冻结 → 沙箱实验棘轮 → 证据审计 → 写作 → 独立终审，全程留存运行账本且支持结论数字点击溯源。

---

## ⚡ 一键安装

### 方式一：单行命令安装（推荐 · macOS & Linux）

仅需本机已有 **Python 3.11+**（无需安装 Node.js）。在 macOS 上会自动编译并签名 **`~/Applications/研序.app`**，同时安装命令行快捷入口 `continuous-xuyan`，并自动扫描本机已安装的 Codex / Antigravity / Claude Code 客户端。

```bash
curl -fsSL https://raw.githubusercontent.com/li-zijun/continuous-xuyan/main/install.sh | bash
```

或者先克隆仓库后一键安装：

```bash
git clone https://github.com/li-zijun/continuous-xuyan.git
cd continuous-xuyan
./install.sh
```

### 方式二：下载 macOS `.dmg` 安装包

前往 [**Releases**](../../releases) 下载 `Continuous-Xuyan-1.0.0-macOS-arm64.dmg`，将 **`Continuous 研序.app`** 拖进「应用程序」文件夹即可双击使用。

### 方式三：免编译直接启动浏览器版

```bash
./start.sh
```

---

## 🤖 支持的本机 AI 客户端

本机只要安装并登录以下任意 1 个或多个官方 CLI 即可开箱使用（点击左下角「本地已连接」随时一键体检）：

| 助手 | 官方 CLI / 协议 | 原会话直连 | 推理档位 | 历史读取 |
| :--- | :--- | :---: | :---: | :---: |
| **Codex** (OpenAI) | `codex app-server` | ✅ `thread/resume` + 主动 `thread/fork` | 7 档（低 → 持久） | ✅ 本机只读 |
| **Antigravity** (Google) | `agy acp` | ✅ CLI `session/load` / 桌面零表单续接 | 按模型动态读取 | ✅ 本机只读 |
| **Claude Code** (Anthropic) | `claude -p --output-format stream-json` | ✅ `--resume` | 5 档（低 → 最高） | ✅ `~/.claude/projects` |

---

## 🛡️ 安全与隐私保护

- **纯本机运行**：服务仅监听 `127.0.0.1`，严格校验 `Host` / `Origin` 与随机 `HttpOnly` Cookie，不向任何第三方中转服务器上传聊天记录或代码。
- **零凭据读取**：绝不读取你的账号密码、API Key 或本地 Cookie，全部通过官方 CLI 自身会话执行。
- **多窗口防串线 & 防覆盖**：每个标签页/窗口独立维护当前对话 ID；Worktree 合入与一键回滚均先核对基线哈希，绝不静默覆盖你后来手动修改的文件。

---

## 🤝 参与贡献与路线图

希望接入 Gemini CLI、OpenCode、Aider 或其他本机 AI CLI？欢迎提交 [新 CLI 适配申请](https://github.com/li-zijun/continuous-xuyan/issues/new?template=cli_adapter_request.yml) 或阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [SECURITY.md](SECURITY.md)。

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。如果它帮你省去了在多个 AI 终端之间反复复制粘贴的时间，欢迎点一颗 ⭐ 支持！
