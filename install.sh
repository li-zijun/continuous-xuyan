#!/usr/bin/env bash
# Continuous 研序 · One-Click Installer (macOS / Linux)
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/li-zijun/continuous-xuyan/main/install.sh | bash
#   or inside a cloned repo: ./install.sh
set -euo pipefail

REPO_URL="${XUYAN_REPO_URL:-${YANXU_REPO_URL:-https://github.com/li-zijun/continuous-xuyan.git}}"
INSTALL_DIR="${XUYAN_HOME:-${YANXU_HOME:-$HOME/.continuous-xuyan}}"
BIN_DIR="$HOME/.local/bin"

bold()  { printf "\033[1m%s\033[0m\n" "$*"; }
info()  { printf "\033[34m▸\033[0m %s\n" "$*"; }
ok()    { printf "\033[32m✓\033[0m %s\n" "$*"; }
warn()  { printf "\033[33m!\033[0m %s\n" "$*"; }
die()   { printf "\033[31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

bold "Continuous 研序 · 「研思有径，序以成章」"
printf "Continuous is created by Continuous\n\n"

# 1. Resolve project directory (local clone or remote curl install)
SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
fi

if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/backend/server.py" && -f "$SCRIPT_DIR/requirements.txt" ]]; then
  TARGET="$SCRIPT_DIR"
  info "使用本地仓库目录：$TARGET"
else
  command -v git >/dev/null 2>&1 || die "未检测到 git，请先安装 git（macOS 可运行 xcode-select --install）。"
  if [[ -d "$INSTALL_DIR/.git" ]]; then
    info "检测到已有安装，正在更新：$INSTALL_DIR"
    git -C "$INSTALL_DIR" pull --ff-only
  else
    info "正在克隆 Continuous 研序 到 $INSTALL_DIR …"
    git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
  fi
  TARGET="$INSTALL_DIR"
fi

cd "$TARGET"

# 2. Pick Python 3.11+
PYTHON_BIN=""
for cand in python3.13 python3.12 python3.11 python3; do
  if command -v "$cand" >/dev/null 2>&1; then
    if "$cand" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
      PYTHON_BIN="$(command -v "$cand")"
      break
    fi
  fi
done
if [[ -z "$PYTHON_BIN" ]]; then
  for cand in /Library/Frameworks/Python.framework/Versions/3.12/bin/python3 /opt/homebrew/bin/python3.12 /opt/homebrew/bin/python3; do
    if [[ -x "$cand" ]] && "$cand" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
      PYTHON_BIN="$cand"
      break
    fi
  done
fi
[[ -n "$PYTHON_BIN" ]] || die "需要 Python 3.11 或更高版本。请先安装 Python（macOS: brew install python@3.12）。"
ok "已找到 Python：$("$PYTHON_BIN" --version)"

# 3. Create / update isolated virtualenv
if [[ ! -x "$TARGET/.venv/bin/python" ]]; then
  info "正在创建独立 Python 虚拟环境 (.venv)…"
  "$PYTHON_BIN" -m venv "$TARGET/.venv"
fi
info "正在安装/校验后端依赖…"
"$TARGET/.venv/bin/python" -m pip install --quiet --upgrade pip >/dev/null 2>&1 || true
"$TARGET/.venv/bin/python" -m pip install --quiet -r "$TARGET/requirements.txt"
ok "后端依赖已就绪"

# 4. Ensure frontend bundle exists (uses prebuilt web/dist so Node.js is optional!)
if [[ ! -f "$TARGET/web/dist/index.html" ]]; then
  info "未发现预构建前端，正在使用 Node.js 构建 web/dist…"
  command -v npm >/dev/null 2>&1 || command -v pnpm >/dev/null 2>&1 || die "缺少 web/dist 且未安装 Node.js/npm，请先安装 Node.js 18+。"
  (
    cd "$TARGET/web"
    if command -v pnpm >/dev/null 2>&1; then
      pnpm install --frozen-lockfile || pnpm install
      pnpm build
    else
      npm install
      npm run build
    fi
  )
fi
ok "前端资源已就绪"

# 5. Install CLI shortcut (~/.local/bin/continuous-xuyan)
mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/continuous-xuyan" <<EOF
#!/usr/bin/env bash
exec "$TARGET/start.sh" "\$@"
EOF
chmod +x "$BIN_DIR/continuous-xuyan"
ok "已安装命令行启动器：$BIN_DIR/continuous-xuyan"

# 6. Build & install native macOS App bundle when on macOS with Swift compiler
if [[ "$(uname -s)" == "Darwin" ]]; then
  if command -v xcrun >/dev/null 2>&1 && xcrun --find swiftc >/dev/null 2>&1; then
    info "正在编译并签名 macOS 原生应用（Continuous 研序.app）…"
    APP_OUT="$(bash "$TARGET/launcher/build.sh" | tail -n 1)"
    mkdir -p "$HOME/Applications"
    rm -rf "$HOME/Applications/研序.app"
    ditto --norsrc --noextattr "$APP_OUT" "$HOME/Applications/研序.app"
    codesign --verify --strict "$HOME/Applications/研序.app" >/dev/null 2>&1 || true
    ok "已安装桌面应用：$HOME/Applications/研序.app"
  else
    warn "未检测到 Xcode Command Line Tools，已跳过桌面 App 编译（仍可直接运行 continuous-xuyan 在浏览器打开）。"
    warn "如需原生 macOS 窗口，请运行 xcode-select --install 后重新执行 ./install.sh。"
  fi
fi

# 7. Auto-detect installed local AI CLIs
printf "\n"
bold "本地 AI 客户端自检："
found_any=0
if command -v codex >/dev/null 2>&1 || [[ -x "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex" ]]; then
  ok "Codex CLI 已检测到（支持原生 thread/resume 续聊）"
  found_any=1
else
  warn "Codex CLI 未安装（可选：npm i -g @openai/codex 或安装 ChatGPT 桌面版）"
fi
if command -v agy >/dev/null 2>&1 || [[ -x "$TARGET/bin/agy" ]]; then
  ok "Antigravity CLI (agy) 已检测到"
  found_any=1
else
  warn "Antigravity CLI 未安装（可选：安装 Antigravity 官方 CLI）"
fi
if command -v claude >/dev/null 2>&1 || [[ -x "$HOME/.local/bin/claude" ]] || [[ -x "$HOME/.claude/local/claude" ]]; then
  ok "Claude Code CLI 已检测到（支持原生 --resume 续聊与 5 档推理）"
  found_any=1
else
  warn "Claude Code CLI 未安装（可选：curl -fsSL https://claude.ai/install.sh | bash）"
fi
if [[ "$found_any" -eq 0 ]]; then
  warn "尚未检测到任何官方 CLI；请至少安装并登录 Codex / Antigravity / Claude Code 中的任意一个。"
fi

printf "\n"
bold "安装完成！"
if [[ -d "$HOME/Applications/研序.app" ]]; then
  printf "  • 桌面启动：打开 \033[1m~/Applications/研序.app\033[0m（或执行 open \"\$HOME/Applications/研序.app\"）\n"
fi
printf "  • 终端启动：\033[1m%s\033[0m\n" "$BIN_DIR/continuous-xuyan"
printf "  • 隐私承诺：所有对话、设置与历史仅保留在本机，不上传任何第三方服务器。\n"
