import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Boxes,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Folder,
  Forward,
  GitCompareArrows,
  Image as ImageIcon,
  Maximize2,
  Orbit,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Split,
  SquareTerminal,
  X,
} from "lucide-react";
import "./style.css";
import "./desk.css";
import { Workspace, Starter, ExtraModal } from "./Workspace";
import { ResearchInspector, RESEARCH_STATUS } from "./ResearchOverlay";
import { useLibrary, who } from "./Skills";
import {
  FALLBACK_EFFORTS,
  effortLabel,
  effortShort,
  formatQuotaSummary,
  resolveModelMeta,
} from "./effort";
import { AppleSelect } from "./AppleSelect";
import { I18nProvider, useI18n } from "./i18n";
import {
  Reply,
  downloadBlobFile,
  downloadSvgFile,
  exportSvgAsPng,
  isBinaryImagePath,
  isImagePath,
  mediaUrl,
  svgToDataUrl,
  type PreviewImage,
} from "./Reply";
const key = "yx.current.v2";
// Per-tab isolated project pointer: prevents Window 2 switching projects from hijacking Window 1's requests!
let activePid: string | null = (() => {
  try {
    const hashPid = new URLSearchParams(location.hash.replace(/^#/, "")).get("p");
    return hashPid || sessionStorage.getItem(key) || localStorage.getItem(key);
  } catch {
    return null;
  }
})();
function setActivePid(id: string | null) {
  activePid = id;
  try {
    if (id) {
      sessionStorage.setItem(key, id);
      localStorage.setItem(key, id);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {}
}
const time = (at) =>
  new Date(at * 1000).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
async function login() {
  const res = await fetch("/session", {
    method: "POST",
    headers: { "X-Research-Client": "1" },
  });
  if (!res.ok) throw Error("本地会话不可用，请刷新");
}
async function api(action, body = {} as any, retry = true): Promise<any> {
  const res = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pid: activePid, ...body }),
  });
  if (res.status === 403 && retry) {
    await login();
    return api(action, body, false);
  }
  if (action === "export" && res.ok) {
    let url = URL.createObjectURL(await res.blob());
    let a = document.createElement("a");
    a.href = url;
    a.download = "xuyan-" + (activePid || "export") + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return;
  }
  let d = await res.json();
  if (!res.ok) throw Error(d.error || "请求失败");
  return d;
}
function Brand({ i, provider }: { i?: number; provider?: string }) {
  const kind = provider || (i !== undefined && i % 2 ? "antigravity" : "codex");
  if (kind === "claude") {
    return (
      <span className="claudeMark" aria-label="Claude Code">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
          <path
            d="M12 2.5v19M2.5 12h19M5.2 5.2l13.6 13.6M18.8 5.2L5.2 18.8"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  return kind === "antigravity" ? (
    <svg viewBox="0 0 32 32" width="22" height="22" aria-label="Antigravity">
      <path
        d="M4 25C10 21 11 6 16 6S22 21 28 25"
        fill="none"
        stroke="#5285f5"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <path
        d="M4 25Q10 23 16 18"
        stroke="#23af8d"
        fill="none"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <path
        d="M16 18Q22 23 28 25"
        stroke="#f19b42"
        fill="none"
        strokeLinecap="round"
        strokeWidth="5"
      />
    </svg>
  ) : (
    <span className="codex">
      <SquareTerminal size={16} />
    </span>
  );
}
function Formatted({
  text,
  pid,
  rev,
  onPreviewImage,
}: {
  text: string;
  pid?: string;
  rev?: number | string;
  onPreviewImage?: (img: PreviewImage) => void;
}) {
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {}
  if (json?.score != null && json?.must)
    return (
      <div className="review">
        <span className="pill">
          <CheckCheck />
          {json.score} / 10
        </span>{" "}
        {json.must.length ? "必须修改" : "无必改项"}
        <p>{[...json.must, ...(json.suggest || [])].join(" · ")}</p>
      </div>
    );
  if (json?.winner)
    return (
      <>
        <b>盲评推荐 · 方案 {json.winner}</b>
        <p>{json.reason}</p>
      </>
    );
  return (
    <Reply
      text={text}
      pid={pid}
      rev={rev}
      onPreviewImage={onPreviewImage}
    />
  );
}
function Pane(props: any) {
  const { lang, t } = useI18n();
  const {
    i,
    p,
    size = 2,
    run,
    open,
    focus,
    setFocus,
    configure,
    fill,
    reveal,
    quickHandoff,
    lib,
    single,
    notify,
    codexCatalog,
    agyCatalog,
    claudeCatalog,
    hideQuick,
    onDismissQuick,
    onForward,
    onScheduleRetry,
    scheduledRetry,
    retryCountdownLabel,
    onCancelRetry,
    onPreviewImage,
    readFile,
  } = props;
  const general = p.kind === "general",
    pane = p.panes[i],
    label = who(pane.provider),
    skill = () => props.skill(i);
  const copyReply = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify?.("已复制回答");
    } catch {
      notify?.("请选中文字后按 ⌘C 复制");
    }
  };
  const blocked = p.active.includes(i) || p.active.includes("pipe");
  const catalog =
    pane.provider === "codex"
      ? codexCatalog
      : pane.provider === "claude"
        ? claudeCatalog
        : agyCatalog;
  const modelMeta = resolveModelMeta(catalog, pane.provider, pane.model);
  const defaultEff =
    pane.provider === "codex"
      ? "low"
      : pane.provider === "claude"
        ? "medium"
        : "high";
  const effEffort = pane.effort || modelMeta.defaultEffort || defaultEff;
  const codexQuota =
    pane.provider === "codex"
      ? formatQuotaSummary(codexCatalog?.quota)
      : null;
  let box = ref<HTMLDivElement>(null),
    follow = ref(true),
    logs = p.logs[i],
    last = logs.at(-1),
    waiting = p.pending.some((x) => x.pane == i),
    busy =
      p.active.includes(i) ||
      (p.active.includes("pipe") &&
        (general
          ? p.stages[p.idx]?.slot === i
          : i < 2 && ["tool", "stream"].includes(last?.kind)));
  const quotaBlocked = !waiting && !busy && !!codexQuota?.blocked;
  effect(() => {
    let el = box.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [last?.text, logs.length, p.id]);
  return (
    <section
      className={"pane " + (focus === i || focus === -1 ? "focused" : "")}
      onMouseDown={() => setFocus(i)}
    >
      <header>
        <button
          className="paneModel"
          title={
            p.demo
              ? "离线示例使用固定模拟模型"
              : "更换助手、模型、推理等级或角色"
          }
          disabled={blocked || p.demo}
          onClick={() => configure(i)}
        >
          {!single && <span className="letter">{"ABCD"[i]}</span>}
          <Brand provider={pane.provider} />
          <strong>{label}</strong>
          {!p.demo && <ChevronDown />}
        </button>
        {(p.demo || pane.model) && (
          <span className="muted" title={p.demo ? "模拟" : pane.model}>
            {p.demo ? "模拟" : pane.model}
          </span>
        )}
        {!p.demo && (!modelMeta.known || modelMeta.efforts.length > 0) && (
          <button
            type="button"
            className={"effortBadge " + (pane.effort ? "custom" : "def")}
            title={t("effortKeepNote")}
            disabled={blocked}
            onClick={() => configure(i)}
          >
            {effortShort(effEffort, lang)}
            {!pane.effort ? ` · ${t("defaultWord")}` : ""}
          </button>
        )}
        {p.pane_meta?.[i]?.native_mode === "native" && (
          <span
            className="nativeTag"
            title={`直连原 ${who(p.pane_meta[i].native_source)} 会话（${p.pane_meta[i].native_id.slice(0, 8)}…），发送消息会直接写入原历史`}
          >
            原生直连
          </span>
        )}
        {p.pane_meta?.[i]?.native_mode === "context" && (
          <span
            className="nativeTag ctx"
            title="已携带前序对话上下文，发下一条时自动续接"
          >
            上下文续接
          </span>
        )}
        <div className="grow" />
        {!p.demo && (
          <button
            title={t("skillLibrary")}
            className="paneSkill"
            disabled={blocked}
            onClick={skill}
          >
            <Boxes />
            {pane.skills.length
              ? t("skillCount", { n: pane.skills.length })
              : t("skillShort")}
          </button>
        )}
        <i
          className={
            "dot " +
            (waiting
              ? "amber"
              : busy
                ? "green"
                : quotaBlocked
                  ? "red"
                  : "")
          }
        />
        <small className={quotaBlocked ? "quotaExhaustedText" : ""}>
          {waiting
            ? t("waitingApproval")
            : busy
              ? t("working")
              : quotaBlocked
                ? codexQuota?.resetClock
                  ? t("quotaExhaustedStatus", { time: codexQuota.resetClock })
                  : t("quotaExhaustedShort")
                : p.sessions[i]
                  ? t("resumable")
                  : t("idle")}
        </small>
        <button
          className="icon"
          title="新建独立会话"
          disabled={p.active.length > 0}
          onClick={() =>
            open({
              type: "confirm",
              title: "新建会话",
              body: "将清空这个窗格显示的消息并重新开始，项目文件保持不变。",
              yes: () => run("new_session", { slot: i }),
            })
          }
        >
          <Plus />
        </button>
      </header>
      {!!pane.skills.length && (
        <div className="boundSkills">
          {pane.skills.map((id) => (
            <button disabled={blocked} key={id} onClick={skill}>
              <Boxes />
              {lib.items.find((x) => x.id === id)?.name || id}
            </button>
          ))}
        </div>
      )}
      <div
        className="chat"
        ref={box}
        onScroll={() => {
          let e = box.current!;
          follow.current = e.scrollHeight - e.scrollTop - e.clientHeight < 75;
        }}
      >
        {!logs.length &&
          (!p.demo ? (
            <Starter
              {...{
                p,
                i,
                fill,
                skills: skill,
                lib,
                single,
                run,
                hideQuick,
                onDismissQuick,
              }}
            />
          ) : (
            <div className="empty">
              <div className="emptyico">
                {i % 2 ? <GitCompareArrows /> : <SquareTerminal />}
              </div>
              <b>{i % 2 ? "独立提出备选方案" : "准备比较研究方案"}</b>
              <p>点击「运行流程」查看完整示例，不消耗模型额度。</p>
            </div>
          ))}
        {logs.map((l) => {
          if (l.kind === "tool") {
            const chId = l.meta?.change_id;
            const chRec = chId
              ? (p.file_history || []).find((x) => x.id === chId)
              : null;
            const matchWritten = (l.text || "").match(
              /^(?:已自动写入|已写入|已生成图片)\s+(.+)$/,
            );
            const mediaPath =
              l.meta?.path ||
              chRec?.path ||
              (matchWritten ? matchWritten[1].trim() : "");
            const mediaScope: "auto" | "local" | "shared" =
              (l.meta?.scope || chRec?.scope) === "shared"
                ? "shared"
                : (l.meta?.scope || chRec?.scope) === "workspace"
                  ? "local"
                  : "auto";
            const showToolMedia =
              Boolean(mediaPath) &&
              isImagePath(mediaPath) &&
              !(chRec && chRec.rolled_back);
            const toolMediaSrc = showToolMedia
              ? mediaUrl(p.id, mediaPath, mediaScope, p.updated)
              : "";
            return (
              <div key={l.id} className="toolWrap">
                <details className="tool">
                  <summary>
                    <ChevronRight />
                    {showToolMedia ? <ImageIcon /> : <FileCode2 />}
                    <span>{l.text}</span>
                    {chId && chRec && !chRec.rolled_back && (
                      <button
                        type="button"
                        className="inlineRollback"
                        disabled={!!p.active.length}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          run("rollback", { id: chId }, `已回滚 ${chRec.path}`);
                        }}
                      >
                        <RotateCcw />
                        {t("rollbackBtn")}
                      </button>
                    )}
                    {chId && chRec?.rolled_back && (
                      <span className="rolledTag inline">{t("rolledBack")}</span>
                    )}
                  </summary>
                  <pre>{l.text}</pre>
                </details>
                {showToolMedia && (
                  <div className="toolMediaCard">
                    <div className="toolMediaHead">
                      <span title={mediaPath}>
                        <ImageIcon />
                        {mediaPath}
                      </span>
                      <div className="toolMediaBtns">
                        {onPreviewImage && (
                          <button
                            type="button"
                            className="light"
                            onClick={() =>
                              onPreviewImage({
                                src: toolMediaSrc,
                                title: mediaPath.split("/").at(-1) || mediaPath,
                                downloadName:
                                  mediaPath.split("/").at(-1) || "image.png",
                              })
                            }
                          >
                            放大
                          </button>
                        )}
                        {readFile && mediaScope !== "shared" && (
                          <button
                            type="button"
                            className="light"
                            onClick={() => readFile(mediaPath)}
                          >
                            打开
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="toolMediaBody">
                      <img
                        src={toolMediaSrc}
                        alt={mediaPath}
                        loading="lazy"
                        onClick={() =>
                          onPreviewImage?.({
                            src: toolMediaSrc,
                            title: mediaPath.split("/").at(-1) || mediaPath,
                            downloadName:
                              mediaPath.split("/").at(-1) || "image.png",
                          })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          }
          if (l.kind === "error") {
            const meta = l.meta || {};
            const isQuota =
              meta.kind === "quota" ||
              /额度|usage limit|rate limit/i.test(l.text || "");
            const whoErr = meta.who || l.provider || pane.provider;
            const resetMatch = (meta.raw || l.text || "").match(
              /(?:try again at|预计)\s*([^.,。\n）)]+)/i,
            );
            const resetHint =
              meta.reset_hint ||
              (resetMatch ? resetMatch[1].trim() : "") ||
              (whoErr === "codex" ? codexQuota?.resetClock || "" : "");
            const localizedMsg = isQuota
              ? t(whoErr === "codex" ? "codexQuotaMsg" : "agyQuotaMsg", {
                  when: resetHint ? `（${resetHint}）` : "",
                })
              : l.text;
            const rawText = meta.raw || l.text || "";
            const isScheduledHere = scheduledRetry?.slot === i;
            return (
              <article className="error errorCard" key={l.id}>
                <div className="meta">
                  <b>{t("execNotice")}</b>
                  <small>{time(l.at)}</small>
                </div>
                <p className="errorLead">{localizedMsg}</p>
                {!p.demo && (
                  <div className="errorActions">
                    {isQuota ? (
                      <>
                        {isScheduledHere ? (
                          <button
                            type="button"
                            className="light"
                            onClick={onCancelRetry}
                          >
                            <Clock />
                            {retryCountdownLabel} · {t("cancel")}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="light"
                            disabled={!!p.active.length}
                            onClick={() => onScheduleRetry?.(i)}
                          >
                            <Clock />
                            {t("retryAtReset")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="solid"
                          disabled={!!p.active.length}
                          onClick={() =>
                            onForward?.(
                              i,
                              whoErr === "codex" ? "antigravity" : "codex",
                            )
                          }
                        >
                          {whoErr === "codex"
                            ? t("forwardToAgy")
                            : t("forwardToCodex")}
                        </button>
                        {whoErr === "codex" && (
                          <a
                            className="light linkBtn"
                            href="https://chatgpt.com/settings/usage"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t("viewUsage")}
                            <ExternalLink />
                          </a>
                        )}
                      </>
                    ) : meta.kind === "session_locked" ||
                      meta.kind === "session_lost" ? (
                      <>
                        {p.last_turns?.[i] && (
                          <button
                            type="button"
                            className="light"
                            disabled={!!p.active.length}
                            onClick={() => run("retry", { slot: i })}
                          >
                            <RotateCcw />
                            {t("retryNow")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="solid"
                          disabled={!!p.active.length}
                          onClick={() =>
                            run(
                              "fork_session",
                              { slot: i, carry_context: true },
                              "已新建分支对话（保留上下文），可继续发送",
                            )
                          }
                        >
                          <Split />
                          新建分支继续
                        </button>
                      </>
                    ) : (
                      p.last_turns?.[i] && (
                        <button
                          type="button"
                          className="light"
                          disabled={!!p.active.length}
                          onClick={() => run("retry", { slot: i })}
                        >
                          <RotateCcw />
                          {t("retryNow")}
                        </button>
                      )
                    )}
                  </div>
                )}
                {rawText && rawText !== localizedMsg && (
                  <details className="rawError">
                    <summary>{t("showRawError")}</summary>
                    <pre>{rawText}</pre>
                  </details>
                )}
              </article>
            );
          }
          return (
            <article className={l.kind} key={l.id}>
              <div className="meta">
                <b>
                  {l.kind === "user"
                    ? "你"
                    : l.provider
                      ? who(l.provider)
                      : label}
                </b>
                <small>{time(l.at)}</small>
              </div>
              <Formatted
                text={l.text}
                pid={p.id}
                rev={p.updated}
                onPreviewImage={onPreviewImage}
              />
              {l.kind === "assistant" &&
                (() => {
                  const isZh = lang === "zh-CN" || lang === "zh-TW";
                  const nextSlot = size === 4 ? (i + 1) % 4 : i ^ 1;
                  const nextLabel = `${"ABCD"[nextSlot]} · ${who(p.panes[nextSlot]?.provider || "antigravity")}`;
                  return (
                    <div className="inline">
                      <button
                        className="handoff primary"
                        disabled={!!p.active.length}
                        title={
                          isZh
                            ? `一键直接发送给 ${nextLabel} 延续处理，无需填写弹窗`
                            : `Send straight to ${nextLabel} in 1 click`
                        }
                        onClick={() =>
                          quickHandoff
                            ? quickHandoff(i, l.id)
                            : open({
                                type: "handoff",
                                title: "转交给另一助手",
                                message: l.id,
                                slot: i,
                                target: nextSlot,
                                text: "",
                                reveal,
                              })
                        }
                      >
                        <Forward />
                        {isZh ? `一键交给 ${nextLabel}` : `1-Click → ${nextLabel}`}
                      </button>
                      <button
                        className="handoff subtle"
                        disabled={!!p.active.length}
                        title={
                          isZh
                            ? "自定义目标窗格、附加要求或独立只读审查"
                            : "Custom target, instructions, or read-only audit"
                        }
                        onClick={() =>
                          open({
                            type: "handoff",
                            title: isZh ? "指定要求转交" : "Custom Handoff",
                            message: l.id,
                            slot: i,
                            target: nextSlot,
                            text: "",
                            reveal,
                          })
                        }
                      >
                        {isZh ? "带指令转交" : "Custom"}
                      </button>
                      <button
                        className="handoff"
                        disabled={!!p.active.length}
                        onClick={() =>
                          open({
                            type: "file",
                            path: "notes/" + l.id + ".md",
                            old: "",
                            text: l.text,
                            new: true,
                            edit: true,
                          })
                        }
                      >
                        <Save />
                        {isZh ? "存为文件" : "Save"}
                      </button>
                      <button
                        className="handoff"
                        onClick={() => copyReply(l.text)}
                      >
                        <Copy />
                        {isZh ? "复制" : "Copy"}
                      </button>
                    </div>
                  );
                })()}
            </article>
          );
        })}
      </div>
    </section>
  );
}
function App() {
  const [p, P] = state<any>(null),
    [online, O] = state(false),
    [modal, M] = state<any>(null),
    [lightbox, setLightbox] = state<PreviewImage | null>(null),
    [toast, N] = state(""),
    [theme, H] = state(localStorage.theme || "light"),
    [now, Y] = state(Date.now()),
    [loading, B] = state(false);
  const lib = useLibrary(api, online);
  const toastId = ref<any>(0),
    version = ref(0);
  function notify(s) {
    N(s);
    clearTimeout(toastId.current);
    toastId.current = setTimeout(() => N(""), 4800);
  }
  function accept(v) {
    if (v?.id) {
      if (v.focus_slot != null) {
        try {
          sessionStorage["yx.slot." + v.id] = String(v.focus_slot);
          if (Number(v.focus_slot) >= 1 && !localStorage["yx.size." + v.id]) {
            localStorage["yx.size." + v.id] =
              Number(v.focus_slot) >= 2 ? "4" : "2";
          }
        } catch {}
      }
      setActivePid(v.id);
      P({ ...v, seen: Date.now() });
    }
  }
  async function reload() {
    let seq = ++version.current;
    let v = await api("state");
    if (seq === version.current) accept(v);
  }
  async function run(action, b = {} as any, success = "") {
    try {
      B(true);
      let v = await api(action, b);
      version.current++;
      accept(v);
      if (success) notify(success);
      return true;
    } catch (e: any) {
      notify(e.message);
      return false;
    } finally {
      B(false);
    }
  }
  effect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  effect(() => {
    let live = true,
      socket: WebSocket,
      timer: any,
      clock = setInterval(() => Y(Date.now()), 1000);
    async function connect() {
      try {
        await login();
        try {
          await reload();
        } catch {
          setActivePid(null);
          try {
            localStorage.removeItem(key);
          } catch {}
          await reload();
        }
        if (!live) return;
        socket = new WebSocket("ws://" + location.host + "/events");
        socket.onopen = () => O(true);
        socket.onmessage = () => reload().catch(() => {});
        socket.onclose = retry;
      } catch {
        retry();
      }
    }
    function retry() {
      O(false);
      if (live) timer = setTimeout(connect, 1700);
    }
    connect();
    return () => {
      live = false;
      clearInterval(clock);
      clearTimeout(timer);
      socket?.close();
    };
  }, []);
  effect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox((cur) => {
          if (cur) return null;
          M(null);
          return null;
        });
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
  if (!p)
    return (
      <div className="splash">
        <Orbit size={34} />
        正在连接本地工作台…
      </div>
    );
  const general = p.kind === "general",
    active = p.active.length > 0;
  const read = async (path) => {
    try {
      let r = await api("read", { path });
      M({
        type: "file",
        path,
        text: r.text || "",
        old: r.text || "",
        edit: false,
        isImage: Boolean(r.is_image || isImagePath(path)),
        binary: Boolean(r.binary || isBinaryImagePath(path)),
        scope: r.scope || "local",
      });
    } catch (e: any) {
      notify(e.message);
    }
  };
  const create = (demo = false) =>
    M({
      type: "create",
      name: demo ? "本地复现实验" : "",
      brief: demo ? "固定置信度筛选的离线实验" : "",
      demo,
    });
  const configure = () => M({ type: "settings", settings: { ...p.settings } });
  const elapsed = p.elapsed + (active ? Math.max(0, (now - p.seen) / 1000) : 0);
  const isRunning = p.projects.some((x) => x.status === "running");
  const changeProject = async (id) => {
    if (await run("state", { pid: id })) {
      M(null);
    }
  };
  const setModal = (x) => M({ ...modal, ...x });
  const lookup = async () => {
    const selected = modal;
    setModal({ searching: true });
    try {
      const result = await api("lookup", { query: selected.query });
      M((current) =>
        current?.type === "lookup"
          ? { ...selected, searching: false, results: result.items }
          : current,
      );
    } catch (e: any) {
      notify(e.message);
      M((current) =>
        current?.type === "lookup"
          ? { ...selected, searching: false }
          : current,
      );
    }
  };
  const openFile = async (f: File) => {
    if (f.type.startsWith("image/") || isImagePath(f.name)) {
      if (f.size > 8_000_000) return notify("图片附件请控制在 8 MB 以内");
      try {
        const dataUrl: string = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("读取图片失败"));
          reader.readAsDataURL(f);
        });
        const r = await api("upload_media", {
          name: f.name || "image.png",
          mime: f.type || "",
          data_base64: dataUrl,
        });
        if (r) {
          accept(r);
          notify(`已添加图片 ${r.uploaded_path || f.name}`);
        }
      } catch (e: any) {
        notify(e.message || "上传图片失败");
      }
      return;
    }
    if (general && f.size > 300000)
      return notify("通用任务支持 300 KB 以内的文本文件");
    if (f.size > 900000) return notify("限 900 KB 以内的文本文件");
    const t = await f.text();
    if (t.includes("\0")) return notify("仅支持文本文件或图片文件");
    M({
      type: "file",
      path: "inputs/" + f.name,
      text: t,
      old: "",
      edit: true,
      new: true,
    });
  };
  const downloadMediaHref = async (src: string, filename: string) => {
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error("下载失败");
      downloadBlobFile(await res.blob(), filename);
    } catch {
      notify("下载图片失败");
    }
  };
  return (
    <div className="deskHost">
      <Workspace
        key={p.id}
        {...{
          p,
          api,
          lib,
          run,
          M,
          changeProject,
          online,
          notify,
          read,
          theme,
          H,
          loading,
          openFile,
          onPreviewImage: setLightbox,
          Pane,
          modal,
          Brand,
          elapsed,
          isRunning,
          configureSettings: configure,
          ResearchInspector,
        }}
      />
      {modal && (
        <div
          className="backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) M(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className={"dialog " + modal.type}
          >
            <header>
              <h3>
                {modal.title ||
                  {
                    file: general ? "项目文件" : "研究文件",
                    settings: "项目与预算",
                    projects: "切换项目",
                    create: "新建研究项目",
                    help: "使用说明",
                    lookup: "检索文献",
                  }[modal.type]}
              </h3>
              <div className="grow" />
              <button
                className="icon"
                aria-label="关闭"
                onClick={() => M(null)}
              >
                <X />
              </button>
            </header>
            <div className="contents">
              <ExtraModal
                {...{
                  p,
                  api,
                  lib,
                  modal,
                  M,
                  run,
                  notify,
                  read,
                  changeProject,
                  loading,
                  create,
                }}
              />
              {modal.type === "confirm" && (
                <>
                  <p>{modal.body}</p>
                  <div className="actions">
                    <button className="light" onClick={() => M(null)}>
                      取消
                    </button>
                    <button
                      className="solid"
                      onClick={() => {
                        M(null);
                        modal.yes();
                      }}
                    >
                      确认
                    </button>
                  </div>
                </>
              )}
              {modal.type === "approval" && (
                <>
                  <pre>{modal.detail}</pre>
                  <div className="actions">
                    {[false, true].map((ok) => (
                      <button
                        className={ok ? "solid" : "light"}
                        key={String(ok)}
                        onClick={() => {
                          M(null);
                          run("answer", { id: modal.id, ok });
                        }}
                      >
                        {ok ? "仅批准本次" : "拒绝"}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {modal.type === "projects" && (
                <>
                  {p.projects.map((pr) => (
                    <button
                      className="pr"
                      key={pr.id}
                      onClick={() => changeProject(pr.id)}
                    >
                      <Folder />
                      <b>{pr.name}</b>
                      <small>
                        {pr.kind === "general"
                          ? "通用任务"
                          : pr.demo
                            ? "离线示例"
                            : "真实研究"}{" "}
                        · {RESEARCH_STATUS[pr.status]}
                      </small>
                      <div className="grow" />
                      {pr.id === p.id && <Check />}
                    </button>
                  ))}
                  <div className="actions">
                    <button className="light" onClick={() => create(true)}>
                      新建离线示例
                    </button>
                    <button className="solid" onClick={() => create()}>
                      <Plus />
                      新建真实项目
                    </button>
                  </div>
                </>
              )}
              {modal.type === "create" && (
                <>
                  <label>
                    项目名称
                    <input
                      autoFocus
                      value={modal.name}
                      placeholder="例如，工具调用的可靠性评测"
                      onChange={(e) => setModal({ name: e.target.value })}
                    />
                  </label>
                  <label>
                    研究任务书 · brief.md
                    <textarea
                      disabled={modal.demo}
                      value={modal.brief}
                      placeholder="描述研究问题、指标、数据来源与限制条件…"
                      onChange={(e) => setModal({ brief: e.target.value })}
                    />
                  </label>
                  <p>
                    {modal.demo
                      ? "固定案例，不调用真实模型。"
                      : "新项目保存在本机独立目录。启动真实任务将使用官方客户端的网络与额度。任务会读取研究原文和导入资料。请勿输入密钥。"}
                  </p>
                  <div className="actions">
                    <button
                      className="light"
                      onClick={() => create(!modal.demo)}
                    >
                      {modal.demo ? "改为真实项目" : "改用离线示例"}
                    </button>
                    <button
                      disabled={loading}
                      className="solid"
                      onClick={async () => {
                        if (await run("create", modal)) {
                          M(null);
                        }
                      }}
                    >
                      创建项目
                    </button>
                  </div>
                </>
              )}
              {modal.type === "lookup" && (
                <>
                  <p>
                    仅将输入的检索词发给 Crossref。保存前请核对题名和
                    DOI，书目记录不能代替原文。
                  </p>
                  <div className="lookupbar">
                    <input
                      autoFocus
                      value={modal.query}
                      disabled={modal.searching}
                      placeholder="公开关键词、论文题名或 DOI"
                      onChange={(e) => setModal({ query: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing)
                          lookup();
                      }}
                    />
                    <button
                      className="solid"
                      disabled={
                        modal.searching || modal.query.trim().length < 2
                      }
                      onClick={lookup}
                    >
                      {modal.searching ? "检索中…" : "检索"}
                    </button>
                  </div>
                  {modal.results?.length === 0 && (
                    <p>未找到可用记录，请换一个检索词。</p>
                  )}
                  {modal.results?.map((r) => (
                    <div key={r.doi} className="paperhit">
                      <b>{r.title}</b>
                      <small>{r.summary}</small>
                      <div className="row">
                        <a
                          href={"https://doi.org/" + r.doi}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {r.doi}
                        </a>
                        <div className="grow" />
                        <button
                          className="light"
                          disabled={
                            active || p.files.includes(r.path) || loading
                          }
                          onClick={() =>
                            run(
                              "write",
                              { path: r.path, text: r.text, old: "" },
                              "书目已存入 literature/",
                            )
                          }
                        >
                          {p.files.includes(r.path) ? "已保存" : "保存书目"}
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
              {modal.type === "file" &&
                (() => {
                  const isImg = Boolean(
                    modal.isImage || isImagePath(modal.path || ""),
                  );
                  const isBin = Boolean(
                    modal.binary || isBinaryImagePath(modal.path || ""),
                  );
                  const isSvgFile = String(modal.path || "")
                    .toLowerCase()
                    .endsWith(".svg");
                  const fileBaseName =
                    String(modal.path || "image").split("/").at(-1) || "image";
                  const fileImgSrc = isImg
                    ? isSvgFile && modal.text && !isBin
                      ? svgToDataUrl(modal.text)
                      : mediaUrl(
                          p.id,
                          modal.path,
                          modal.scope === "shared" ? "shared" : "local",
                          p.updated,
                        )
                    : "";
                  return (
                    <>
                      {modal.new ? (
                        <input
                          value={modal.path}
                          onChange={(e) => setModal({ path: e.target.value })}
                        />
                      ) : (
                        <div className="filepath">
                          {modal.titlePath ||
                            (general ? "files" : "research") + "/" + modal.path}
                        </div>
                      )}
                      {modal.edit && !isBin ? (
                        <textarea
                          className="editor"
                          spellCheck={false}
                          autoFocus
                          value={modal.text}
                          onChange={(e) => setModal({ text: e.target.value })}
                        />
                      ) : isImg ? (
                        <div className="fileImagePreview">
                          <img
                            src={fileImgSrc}
                            alt={fileBaseName}
                            onClick={() =>
                              setLightbox({
                                src: fileImgSrc,
                                title: fileBaseName,
                                downloadName: fileBaseName,
                                svgCode:
                                  isSvgFile && modal.text
                                    ? modal.text
                                    : undefined,
                              })
                            }
                          />
                        </div>
                      ) : (
                        <div className="preview">
                          {modal.path.endsWith(".md") ? (
                            <Formatted
                              text={modal.text}
                              pid={p.id}
                              rev={p.updated}
                              onPreviewImage={setLightbox}
                            />
                          ) : (
                            <pre>{modal.text}</pre>
                          )}
                        </div>
                      )}
                      <div className="actions">
                        {modal.edit && !isBin ? (
                          <button
                            className="solid"
                            onClick={async () => {
                              if (
                                await run(
                                  "write",
                                  modal,
                                  general ? "文件已保存" : "已保存到草稿分支",
                                )
                              )
                                M(null);
                            }}
                          >
                            保存文件
                          </button>
                        ) : (
                          <>
                            {isImg && (
                              <>
                                <button
                                  type="button"
                                  className="light"
                                  onClick={() =>
                                    setLightbox({
                                      src: fileImgSrc,
                                      title: fileBaseName,
                                      downloadName: fileBaseName,
                                      svgCode:
                                        isSvgFile && modal.text
                                          ? modal.text
                                          : undefined,
                                    })
                                  }
                                >
                                  <Maximize2 />
                                  放大预览
                                </button>
                                <button
                                  type="button"
                                  className="light"
                                  onClick={() =>
                                    isSvgFile && modal.text
                                      ? downloadSvgFile(
                                          modal.text,
                                          fileBaseName,
                                        )
                                      : downloadMediaHref(
                                          fileImgSrc,
                                          fileBaseName,
                                        )
                                  }
                                >
                                  <Download />
                                  下载原图
                                </button>
                                {isSvgFile && modal.text && (
                                  <button
                                    type="button"
                                    className="light"
                                    onClick={() =>
                                      exportSvgAsPng(modal.text, fileBaseName)
                                    }
                                  >
                                    <Download />
                                    导出 PNG
                                  </button>
                                )}
                              </>
                            )}
                            {!isBin &&
                              !modal.readonly &&
                              (general
                                ? !modal.path.startsWith("outputs/")
                                : !modal.path.match(
                                    /^(runs\/|handoffs\/|reviews\/|decisions.md|claims.md)/,
                                  )) && (
                                <button
                                  className="light"
                                  disabled={active}
                                  onClick={() => setModal({ edit: true })}
                                >
                                  <PenLine />
                                  {isImg ? "编辑源码" : "编辑"}
                                </button>
                              )}
                            <button className="solid" onClick={() => M(null)}>
                              关闭
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  );
                })()}
              {modal.type === "settings" && (
                <>
                  <div className="pathbox">{p.root}</div>
                  <div className="fields">
                    {Object.entries({
                      stage_timeout_min: "阶段限时（分钟）",
                      total_timeout_min: "总时长（分钟）",
                      trials: "候选上限（1–20）",
                      max_rounds: "审查轮数（1–4）",
                      pass_score: "通过分数（0–10）",
                      codex: "Codex 模型 ID",
                      antigravity: "Antigravity 模型 ID",
                    }).map(([k, title]) => (
                      <label key={k}>
                        {title}
                        <input
                          type={
                            ["codex", "antigravity"].includes(k)
                              ? "text"
                              : "number"
                          }
                          placeholder="跟随官方客户端"
                          value={modal.settings[k]}
                          onChange={(e) =>
                            setModal({
                              settings: {
                                ...modal.settings,
                                [k]: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                    {[
                      ["codex_effort", "Codex 推理等级", FALLBACK_EFFORTS.codex],
                      [
                        "antigravity_effort",
                        "Antigravity 推理等级",
                        FALLBACK_EFFORTS.antigravity,
                      ],
                    ].map(([k, title, opts]: any) => (
                      <div className="fieldRow" key={k}>
                        <span className="fieldLabel">{title}</span>
                        <AppleSelect
                          ariaLabel={title}
                          className="block"
                          value={modal.settings[k] || ""}
                          onChange={(val) =>
                            setModal({
                              settings: {
                                ...modal.settings,
                                [k]: val,
                              },
                            })
                          }
                          options={[
                            { value: "", label: "默认（跟随模型）" },
                            ...opts.map((opt) => ({
                              value: opt.id,
                              label: effortLabel(opt.id),
                            })),
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                  <p>
                    客户端检测 · Codex {p.backends.codex ? "已找到" : "缺失"}
                    　Antigravity {p.backends.antigravity ? "已找到" : "缺失"}
                    　Claude Code {p.backends.claude ? "已找到" : "缺失"}
                  </p>
                  <div className="actions">
                    <button
                      className="solid"
                      disabled={active}
                      onClick={async () => {
                        if (
                          await run(
                            "settings",
                            { settings: modal.settings },
                            "设置已更新",
                          )
                        )
                          M(null);
                      }}
                    >
                      保存设置
                    </button>
                  </div>
                </>
              )}
              {modal.type === "help" && (
                <>
                  <h4>第一次使用</h4>
                  <p>
                    离线示例使用预置对话和实际运行的 Python
                    评测。点「运行流程」，依次确认选题、实验方案和终审。可随时暂停并从当前阶段重跑。
                  </p>
                  <h4>开始真实研究</h4>
                  <p>
                    点顶部的 +
                    新建真实项目。底部可直接与官方客户端对话，选择「全部窗格」即可并行发送。回形针可导入文本文件。工具和写入请求需单独确认。
                  </p>
                  <h4>实验与验收</h4>
                  <p>
                    实验方案阶段会建议评分脚本和基线，也可以先在产物中自行编辑。确认时请检查两个文件。命令、沙箱限制与例子见
                    README。点击左侧阶段可以重跑。最终由你确认合入本地 main。
                  </p>
                  <p>
                    按 Esc 关闭对话框。服务只监听本机，使用真实模型仍需要联网。
                  </p>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {lightbox && (
        <div
          className="lightboxBackdrop"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLightbox(null);
          }}
        >
          <div className="lightboxCard">
            <div className="lightboxHead">
              <b title={lightbox.title}>{lightbox.title}</b>
              <div className="lightboxActions">
                {lightbox.svgCode && (
                  <button
                    type="button"
                    className="light"
                    onClick={() =>
                      exportSvgAsPng(
                        lightbox.svgCode!,
                        lightbox.downloadName ||
                          lightbox.title ||
                          "diagram.png",
                      )
                    }
                  >
                    <Download />
                    导出 PNG
                  </button>
                )}
                <button
                  type="button"
                  className="light"
                  onClick={() =>
                    lightbox.svgCode
                      ? downloadSvgFile(
                          lightbox.svgCode,
                          lightbox.downloadName ||
                            lightbox.title ||
                            "diagram.svg",
                        )
                      : downloadMediaHref(
                          lightbox.src,
                          lightbox.downloadName ||
                            lightbox.title ||
                            "image.png",
                        )
                  }
                >
                  <Download />
                  下载原图
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label="关闭预览"
                  onClick={() => setLightbox(null)}
                >
                  <X />
                </button>
              </div>
            </div>
            <div className="lightboxBody">
              <img src={lightbox.src} alt={lightbox.title} />
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <App />
  </I18nProvider>,
);
