# Continuous 研序 · macOS 启动器

原生 Swift (`WKWebView`) 桌面启动器，支持两种打包模式：

- **本机开发/安装模式（`./build.sh`）**：绑定本机仓库目录，轻量快速编译并本地签名。
- **独立便携发行模式（`./build.sh --portable` / `./make-dmg.sh`）**：将纯代码与预构建前端打入 `Contents/Resources/workbench/`，不包含任何本机路径或个人数据；首次双击自动在 `~/Library/Application Support/ContinuousXuyan/` 初始化数据与独立 Python 虚拟环境。

## 运行机制

启动器在本机 `127.0.0.1` 上检查端口 `8765` 的工作台页面，拒绝代理跳转和不匹配的页面。只有端口未监听时才会启动 `start.sh --no-browser`。服务就绪后用 `WKWebView` 打开工作台，支持文本文件选择和 ZIP 另存为，外部链接交给默认浏览器。关闭窗口不退出，退出只结束自己启动的进程。服务意外关闭时会尝试重新连接。

## 构建与验收

需 macOS 13+ 与 Xcode Command Line Tools（Swift 5+）。命令在 `launcher/` 目录中执行：

```bash
# 运行独立验收包（测试冷启动、端口复用与冲突拒绝）
testapp="$(./build.sh --test | tail -n 1)"
python3 verify.py "$testapp"

# 构建本机版 .app
./build.sh

# 构建零隐私泄露的独立便携版 .dmg（可直接上传 GitHub Releases）
./make-dmg.sh
```
