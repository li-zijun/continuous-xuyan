import AppKit
import UniformTypeIdentifiers
import WebKit

@MainActor
final class Launcher: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate,
  WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler
{
  let service = WorkbenchService()
  private var window: NSWindow!
  private var web: WKWebView!
  private var cover: NSView!
  private var statusTitle: NSTextField!
  private var details: NSTextField!
  private var spinner: NSProgressIndicator!
  private var retryButton: NSButton!
  private var browserButton: NSButton!
  private var statusItem: NSMenuItem!
  private var online = false
  private var pendingTermination = false
  private var exports = [ObjectIdentifier: (URL, String)]()

  func applicationDidFinishLaunching(_ notification: Notification) {
    makeMenu()
    createWindow()
    service.statusChanged = { [weak self] status in self?.update(status) }
    #if !LAUNCHER_TEST
      present()
    #endif
    service.connect()
  }

  private func menu(_ title: String, parent: NSMenu) -> NSMenu {
    let group = NSMenuItem(title: title, action: nil, keyEquivalent: "")
    let submenu = NSMenu(title: title)
    parent.addItem(group)
    group.submenu = submenu
    return submenu
  }

  private func makeMenu() {
    let bar = NSMenu()
    let appMenu = menu("Continuous 研序", parent: bar)
    appMenu.addItem(
      withTitle: "关于 Continuous 研序", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
      keyEquivalent: "")
    appMenu.addItem(.separator())
    appMenu.addItem(
      withTitle: "隐藏 Continuous 研序", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    appMenu.addItem(
      withTitle: "退出 Continuous 研序", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    let file = menu("工作台", parent: bar)
    statusItem = file.addItem(withTitle: "正在连接", action: nil, keyEquivalent: "")
    file.addItem(.separator())
    file.addItem(withTitle: "显示工作台", action: #selector(present), keyEquivalent: "1").target = self
    file.addItem(withTitle: "重新连接", action: #selector(refresh), keyEquivalent: "r").target = self
    file.addItem(withTitle: "在浏览器中打开", action: #selector(browser), keyEquivalent: "b").target = self
    file.addItem(withTitle: "打开项目目录", action: #selector(folder), keyEquivalent: "o").target = self
    file.addItem(.separator())
    file.addItem(
      withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    let edit = menu("编辑", parent: bar)
    for (label, action, key) in [
      ("撤销", "undo:", "z"), ("重做", "redo:", "Z"), ("剪切", "cut:", "x"), ("复制", "copy:", "c"),
      ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a"),
    ] {
      edit.addItem(withTitle: label, action: NSSelectorFromString(action), keyEquivalent: key)
    }
    let windows = menu("窗口", parent: bar)
    windows.addItem(
      withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    windows.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
    NSApp.windowsMenu = windows
    let help = menu("帮助", parent: bar)
    help.addItem(withTitle: "使用说明书", action: #selector(openGuide), keyEquivalent: "/").target = self
    NSApp.helpMenu = help
    NSApp.mainMenu = bar
  }

  func iconButton(_ symbol: String, _ title: String, _ selector: Selector) -> NSButton {
    let button = NSButton(
      image: NSImage(systemSymbolName: symbol, accessibilityDescription: title)!, target: self,
      action: selector)
    button.isBordered = false
    button.toolTip = title
    button.contentTintColor = .secondaryLabelColor
    button.widthAnchor.constraint(equalToConstant: 30).isActive = true
    button.heightAnchor.constraint(equalToConstant: 22).isActive = true
    return button
  }

  private func createWindow() {
    let bounds = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1320, height: 850)
    let frame = NSRect(
      x: 0, y: 0, width: min(1540, bounds.width - 46), height: min(950, bounds.height - 66))
    window = NSWindow(
      contentRect: frame,
      styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
      backing: .buffered,
      defer: false)
    window.title = "Continuous 研序"
    window.titleVisibility = .hidden
    window.titlebarAppearsTransparent = true
    window.delegate = self
    window.isReleasedWhenClosed = false
    window.contentMinSize = NSSize(width: 960, height: 615)
    window.center()
    window.setFrameAutosaveName("YanxuResearchWindow")
    browserButton = iconButton("safari", "在默认浏览器中打开  ⌘B", #selector(browser))
    let controls = NSStackView(views: [
      iconButton("arrow.clockwise", "重新连接  ⌘R", #selector(refresh)),
      iconButton("folder", "打开项目目录  ⌘O", #selector(folder)), browserButton,
    ])
    controls.spacing = 3
    controls.edgeInsets = NSEdgeInsets(top: 1, left: 0, bottom: 1, right: 8)
    controls.frame = NSRect(origin: .zero, size: controls.fittingSize)
    let accessory = NSTitlebarAccessoryViewController()
    accessory.layoutAttribute = .right
    accessory.view = controls
    window.addTitlebarAccessoryViewController(accessory)
    let area = window.contentView!
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .default()
    let macFlag = WKUserScript(
      source: "document.documentElement.classList.add('mac-app');",
      injectionTime: .atDocumentStart,
      forMainFrameOnly: true)
    config.userContentController.addUserScript(macFlag)
    config.userContentController.add(self, name: "yanxuNotify")
    web = WKWebView(frame: .zero, configuration: config)
    web.navigationDelegate = self
    web.uiDelegate = self
    web.allowsMagnification = true
    cover = NSView()
    for v in [web!, cover!] as [NSView] {
      v.translatesAutoresizingMaskIntoConstraints = false
      area.addSubview(v)
      NSLayoutConstraint.activate([
        v.leadingAnchor.constraint(equalTo: area.leadingAnchor),
        v.trailingAnchor.constraint(equalTo: area.trailingAnchor),
        v.topAnchor.constraint(equalTo: area.topAnchor),
        v.bottomAnchor.constraint(equalTo: area.bottomAnchor),
      ])
    }
    let icon = NSImageView(image: NSApp.applicationIconImage)
    icon.imageScaling = .scaleProportionallyUpOrDown
    icon.widthAnchor.constraint(equalToConstant: 90).isActive = true
    icon.heightAnchor.constraint(equalToConstant: 90).isActive = true
    statusTitle = NSTextField(labelWithString: "Continuous 研序")
    statusTitle.font = .systemFont(ofSize: 22, weight: .semibold)
    details = NSTextField(wrappingLabelWithString: "")
    details.widthAnchor.constraint(equalToConstant: 500).isActive = true
    details.textColor = .secondaryLabelColor
    details.alignment = .center
    details.font = .systemFont(ofSize: 14)
    spinner = NSProgressIndicator()
    spinner.style = .spinning
    spinner.controlSize = .small
    retryButton = NSButton(title: "重新连接", target: self, action: #selector(refresh))
    retryButton.keyEquivalent = "\r"
    let stack = NSStackView(views: [icon, statusTitle, details, spinner, retryButton])
    stack.orientation = .vertical
    stack.spacing = 14
    stack.alignment = .centerX
    stack.translatesAutoresizingMaskIntoConstraints = false
    cover.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.centerXAnchor.constraint(equalTo: cover.centerXAnchor),
      stack.centerYAnchor.constraint(equalTo: cover.centerYAnchor, constant: -15),
    ])
  }

  @objc func present() {
    NSApp.dockTile.badgeLabel = nil
    if window.isMiniaturized { window.deminiaturize(nil) }
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }
  func windowDidBecomeKey(_ notification: Notification) {
    NSApp.dockTile.badgeLabel = nil
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    guard message.name == "yanxuNotify" else { return }
    if !NSApp.isActive || !window.isVisible {
      NSApp.dockTile.badgeLabel = "•"
      NSApp.requestUserAttention(.informationalRequest)
    }
  }
  @objc func browser() {
    if online {
      NSWorkspace.shared.open(service.address)
    } else {
      present()
      service.connect()
    }
  }
  @objc func folder() { NSWorkspace.shared.open(service.root) }
  @objc func refresh() {
    present()
    service.connect()
  }
  @objc func openGuide() {
    present()
    if online {
      web.evaluateJavaScript("window.dispatchEvent(new Event('yanxu-guide'))", completionHandler: nil)
    }
  }

  private func update(_ status: WorkbenchService.Status) {
    switch status {
    case .connecting:
      online = false
      statusItem.title = "正在连接本地服务"
      showPanel("Continuous 研序", "正在连接本地工作台…", loading: true)
    case .ready:
      online = true
      statusItem.title = service.ownsServer ? "本地服务由 Continuous 研序启动" : "正在复用本地服务"
      web.load(
        URLRequest(
          url: service.address, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12))
    case .problem(let message):
      online = false
      statusItem.title = "本地服务暂不可用"
      showPanel("未能打开工作台", message, loading: false)
      #if LAUNCHER_TEST
        print("TEST_ERROR: " + message)
        NSApp.terminate(nil)
      #endif
    }
    browserButton.isEnabled = online
  }

  private func showPanel(_ title: String, _ detail: String, loading: Bool) {
    statusTitle.stringValue = title
    details.stringValue = detail
    retryButton.isHidden = loading
    spinner.isHidden = !loading
    if loading { spinner.startAnimation(nil) } else { spinner.stopAnimation(nil) }
    web.isHidden = true
    cover.isHidden = false
  }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    present()
    return true
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    if pendingTermination { return .terminateLater }
    if !service.ownsServer { return .terminateNow }
    #if !LAUNCHER_TEST
      let alert = NSAlert()
      alert.messageText = "退出 Continuous 研序并关闭本地服务？"
      alert.informativeText = "正在运行的任务将中断，已保存的记录会保留。只关闭窗口可以让任务继续在后台运行，完成后会有 Dock 提醒。"
      alert.addButton(withTitle: "退出")
      alert.addButton(withTitle: "取消")
      alert.buttons[1].keyEquivalent = "\u{1b}"
      guard alert.runModal() == .alertFirstButtonReturn else { return .terminateCancel }
    #endif
    pendingTermination = true
    DispatchQueue.main.async {
      self.service.quit { sender.reply(toApplicationShouldTerminate: true) }
    }
    return .terminateLater
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard online, webView.url == service.address else { return }
    cover.isHidden = true
    webView.isHidden = false
    window.makeFirstResponder(webView)
    #if LAUNCHER_TEST
      verifyUI(attempt: 0)
    #endif
  }
  #if LAUNCHER_TEST
    private func verifyUI(attempt: Int) {
      web.evaluateJavaScript(
        "document.documentElement.classList.contains('mac-app') && !!document.querySelector('.connStatusBtn') && !!document.querySelector('.composer textarea') && !!document.querySelector('.workdesk .chooseSkill') && !!document.querySelector('.workdesk .harnessBtn') && !!document.querySelector('.workdesk .resumeBtn') && !!document.querySelector('.workdesk .flowMapNavBtn') && !!document.querySelector('.workdesk .guideBtn')"
      ) { result, _ in
        if result as? Bool == true {
          print("TEST_OK: continuous-yanxu + apple-hig + mac-app + flowmap + doctor + harness + skills + history + guide; ownsServer=\(self.service.ownsServer)")
          NSApp.terminate(nil)
        } else if attempt > 35 {
          print("TEST_UI_FAILED")
          NSApp.terminate(nil)
        } else {
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
            self.verifyUI(attempt: attempt + 1)
          }
        }
      }
    }
  #endif

  private func navigationFailed(_ error: Error) {
    let e = error as NSError
    if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" && e.code == 102 { return }
    showPanel("工作台加载失败", error.localizedDescription, loading: false)
  }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) { navigationFailed(error) }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    navigationFailed(error)
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { service.connect() }

  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    if action.shouldPerformDownload
      && url.absoluteString.hasPrefix("blob:" + service.address.absoluteString)
    {
      decisionHandler(.download)
      return
    }
    if url == service.address && action.targetFrame?.isMainFrame == true {
      decisionHandler(.allow)
    } else {
      if action.navigationType == .linkActivated, let scheme = url.scheme,
        ["https", "http"].contains(scheme)
      {
        NSWorkspace.shared.open(url)
      }
      decisionHandler(.cancel)
    }
  }

  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void
  ) {
    guard frame.isMainFrame, webView.url == service.address else {
      completionHandler(nil)
      return
    }
    let picker = NSOpenPanel()
    picker.canChooseFiles = true
    picker.canChooseDirectories = false
    picker.allowsMultipleSelection = parameters.allowsMultipleSelection
    picker.beginSheetModal(for: window) { result in
      completionHandler(result == .OK ? picker.urls : nil)
    }
  }

  func webView(
    _ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload
  ) { download.delegate = self }
  func download(
    _ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
    completionHandler: @escaping (URL?) -> Void
  ) {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(
      "Yanxu-" + UUID().uuidString)
    do {
      try FileManager.default.createDirectory(
        at: dir, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
      let cleanName = (suggestedFilename as NSString).lastPathComponent
      let ext = (cleanName as NSString).pathExtension.lowercased()
      let allowed = ["zip", "png", "svg", "jpg", "jpeg", "webp", "gif"]
      let name = allowed.contains(ext) && !cleanName.isEmpty ? cleanName : "research.zip"
      let file = dir.appendingPathComponent(name)
      exports[ObjectIdentifier(download)] = (file, name)
      completionHandler(file)
    } catch {
      completionHandler(nil)
      NSApp.presentError(error)
    }
  }
  func downloadDidFinish(_ download: WKDownload) {
    guard let (file, name) = exports.removeValue(forKey: ObjectIdentifier(download)) else { return }
    let save = NSSavePanel()
    let ext = (name as NSString).pathExtension.lowercased()
    if let ut = UTType(filenameExtension: ext) {
      save.allowedContentTypes = [ut]
    } else {
      save.allowedContentTypes = [.zip]
    }
    save.nameFieldStringValue = name
    save.beginSheetModal(for: window) { result in
      defer { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
      guard result == .OK, let destination = save.url else { return }
      do { try Data(contentsOf: file).write(to: destination, options: .atomic) } catch {
        NSApp.presentError(error)
      }
    }
  }
  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    if let (file, _) = exports.removeValue(forKey: ObjectIdentifier(download)) {
      try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }
    NSApp.presentError(error)
  }
}

@main
@MainActor
enum Application {
  static func main() {
    let application = NSApplication.shared
    let delegate = Launcher()
    application.delegate = delegate
    #if LAUNCHER_TEST
      application.setActivationPolicy(.accessory)
    #else
      application.setActivationPolicy(.regular)
    #endif
    withExtendedLifetime(delegate) { application.run() }
  }
}
