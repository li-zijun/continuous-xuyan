import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  FileText,
  FolderGit2,
  FolderOpen,
  GitBranch,
  ListChecks,
  Loader2,
  MessageSquare,
  MessageSquareMore,
  MoreHorizontal,
  Paperclip,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { AppleSelect } from "./AppleSelect";
import "./history.css";

const sources = {
  codex: "Codex",
  antigravity: "Antigravity",
  claude: "Claude",
  yanxu: "研序",
};
const targetLabels = {
  codex: "Codex",
  antigravity: "Antigravity",
  claude: "Claude",
  dual: "双栏协作",
};
type Source = keyof typeof sources;
type Provider = keyof typeof targetLabels;
type Message = { role: "user" | "assistant" | "artifact"; text: string };
type Entry = {
  id: string;
  title: string;
  source: Source;
  cwd: string;
  updated: number;
  kind?: "artifact" | "session";
  archived?: boolean;
  native_resumable?: boolean;
  model?: string;
};
type Detail = Entry & { messages: Message[]; truncated?: boolean };
type Page = { items: Entry[]; cursor: string | null; notice?: string };
type Attachment = { name: string; text: string };
type Selection = { indexes: number[]; sharePath: boolean };
type Draft = {
  provider: Provider;
  name: string;
  brief: string;
  files: Attachment[];
  original: string;
  cwd: string;
  sharePath: boolean;
  worktreeMode: "auto" | "always" | "off";
};
type InjectDraft = {
  targetType:
    | "existing_yanxu"
    | "existing_codex"
    | "existing_antigravity"
    | "existing_claude";
  targetPid: string;
  targetSlot: number;
  targetExternalId: string;
  brief: string;
  files: Attachment[];
  cwd: string;
  sharePath: boolean;
};
type Target = { source: Source; id: string };
type Props = {
  api: (action: string, data?: any) => Promise<any>;
  run: (action: string, data?: any, success?: string) => Promise<boolean>;
  notify: (message: string) => void;
  close: () => void;
  p: any;
  initial?: Target | null;
};

const roleLabel = { user: "我", assistant: "助手", artifact: "任务文件" };
const maxBrief = 24000;
const maxTotal = 120000;
const maxFiles = 12;
const emptyPage: Page = { items: [], cursor: null };

function count(text: string) {
  return Array.from(text).length;
}
function explain(error: unknown) {
  return error instanceof Error ? error.message : "读取遇到问题，请重试。";
}
function title(entry: Entry) {
  return entry.title?.trim() || "未命名对话";
}
function when(seconds: number) {
  if (!seconds || seconds < 946684800) return "";
  const d = new Date(seconds * 1000),
    now = new Date();
  if (!Number.isFinite(d.valueOf())) return "";
  if (d.toDateString() === now.toDateString())
    return (
      "今天 " +
      d.toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    );
  return d.toLocaleDateString("zh-CN", {
    year: now.getFullYear() === d.getFullYear() ? undefined : "numeric",
    month: "short",
    day: "numeric",
  });
}
function kind(entry: Entry) {
  return entry.kind === "artifact"
    ? "任务文件"
    : entry.archived
      ? "已归档"
      : entry.source === "yanxu"
        ? "本地对话"
        : "对话";
}
function recent(task: Detail) {
  const indexes: number[] = [];
  let budget = maxBrief - count(title(task)) - count(task.cwd || "") - 160;
  for (let i = task.messages.length - 1; i >= 0 && indexes.length < 4; i--) {
    const size = count(task.messages[i].text) + 20;
    if (size > budget && indexes.length) break;
    indexes.unshift(i);
    budget -= size;
  }
  return indexes;
}
function assemble(task: Detail, chosen: Selection) {
  return [
    "来自 " + sources[task.source] + " 的对话「" + title(task) + "」",
    chosen.sharePath && task.cwd ? "原工作路径\n" + task.cwd : "",
    ...chosen.indexes.map((i) => {
      const item = task.messages[i];
      return "【" + roleLabel[item.role] + "】\n" + item.text;
    }),
  ]
    .filter(Boolean)
    .join("\n\n");
}
function stripPathFromBrief(brief: string, cwd: string): string {
  if (!cwd) return brief;
  const escaped = cwd.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return brief
    .replace(new RegExp(`(^|\\n\\n)原工作路径\\n${escaped}(?=\\n\\n|$)`, "g"), "")
    .replace(new RegExp(`(^|\\n)工作路径：${escaped}(?=\\n|$)`, "g"), "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
function buildHandoffCard(
  source: Source,
  cwd: string,
  sharePath: boolean,
  brief: string,
) {
  const safeBrief = sharePath ? brief.trim() : stripPathFromBrief(brief, cwd);
  return [
    `# 跨助手任务交接单（来自 ${sources[source]}）`,
    sharePath && cwd ? `工作路径：${cwd}` : "",
    sharePath && cwd ? "访问方式：共享原工作目录（改文件前按权限把关）" : "",
    "",
    safeBrief,
  ]
    .filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""))
    .join("\n");
}

async function copyText(text: string, notify: Props["notify"], message: string) {
  try {
    if (!navigator.clipboard) throw new Error();
    await navigator.clipboard.writeText(text);
    notify(message);
  } catch {
    const active = document.activeElement as HTMLElement | null;
    const helper = document.createElement("textarea");
    helper.value = text;
    helper.readOnly = true;
    helper.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(helper);
    try {
      helper.select();
      if (!document.execCommand("copy")) throw new Error();
      notify(message);
    } catch {
      notify("复制未成功，请选中文本后按 ⌘C 复制。");
    } finally {
      helper.remove();
      active?.focus({ preventScroll: true });
    }
  }
}

function useTasks(api: Props["api"], source: Source, term: string) {
  const [page, setPage] = useState<Page>(emptyPage);
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState("");
  const seq = useRef(0);
  const query = term.trim();
  async function fetchPage(cursor: string | null) {
    const request = ++seq.current;
    setBusy(true);
    setFault("");
    try {
      const result: Page = await api("history_list", { source, cursor, query });
      if (request !== seq.current) return;
      setPage((old) => {
        const map = new Map((cursor ? old.items : []).map((item) => [item.id, item]));
        result.items.forEach((item) => map.set(item.id, item));
        return {
          ...result,
          items: Array.from(map.values()),
          cursor: result.cursor === cursor ? null : result.cursor,
        };
      });
    } catch (error) {
      if (request === seq.current) setFault(explain(error));
    } finally {
      if (request === seq.current) setBusy(false);
    }
  }
  useEffect(() => {
    setBusy(true);
    setPage(emptyPage);
    setFault("");
    const timeout = window.setTimeout(() => void fetchPage(null), query ? 230 : 0);
    return () => {
      window.clearTimeout(timeout);
      seq.current++;
    };
  }, [source, query, api]);
  return { page, busy, fault, fetchPage };
}

function TaskList({
  source,
  switchSource,
  api,
  current,
  select,
}: {
  source: Source;
  switchSource: (s: Source) => void;
  api: Props["api"];
  current?: string;
  select: (id: string) => void;
}) {
  const [term, setTerm] = useState("");
  const { page, busy, fault, fetchPage } = useTasks(api, source, term);
  return (
    <div className="hx-left">
      <div className="hx-switch" role="group" aria-label="历史来源">
        {(Object.keys(sources) as Source[]).map((s) => (
          <button
            key={s}
            className="hx-source"
            aria-pressed={s === source}
            onClick={() => switchSource(s)}
          >
            {sources[s]}
          </button>
        ))}
      </div>
      <div className="hx-search">
        <Search />
        <input
          type="search"
          aria-label="搜索历史对话"
          value={term}
          placeholder="搜索历史对话"
          onChange={(e) => setTerm(e.target.value)}
        />
        <button
          className="icon"
          title="刷新列表"
          aria-label="刷新列表"
          disabled={busy}
          onClick={() => fetchPage(null)}
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
      </div>
      <div className="hx-items" key={term.trim()} aria-live="polite" aria-busy={busy}>
        {page.notice && <p className="hx-note">{page.notice}</p>}
        {page.items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="hx-item"
            aria-current={current === item.id ? "true" : undefined}
            onClick={() => select(item.id)}
            title={title(item)}
          >
            {item.kind === "artifact" ? <FileText /> : <MessageSquare />}
            <span>
              <b>{title(item)}</b>
              <small>{[kind(item), when(item.updated)].filter(Boolean).join(" · ")}</small>
            </span>
          </button>
        ))}
        {busy && (
          <p className="hx-listStatus">
            <Loader2 className="spin" />
            正在读取…
          </p>
        )}
        {fault && !busy && (
          <div className="hx-listStatus">
            <span>{fault}</span>
            <button className="light" onClick={() => fetchPage(page.cursor)}>
              重试
            </button>
          </div>
        )}
        {!fault && !busy && page.cursor && (
          <button className="hx-more" onClick={() => fetchPage(page.cursor)}>
            加载更多
            <ChevronDown />
          </button>
        )}
        {!fault && !busy && !page.items.length && !page.cursor && (
          <div className="hx-listStatus">
            <span>{term.trim() ? "没有匹配的对话" : "暂时没有可读取的记录"}</span>
            {term.trim() && (
              <button className="link" onClick={() => setTerm("")}>
                清除搜索
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function NoTask() {
  return (
    <div className="hx-empty">
      <div className="hx-emblem">
        <MessageSquareMore />
        <span>
          <ArrowRight />
        </span>
      </div>
      <h3>统一读取历史对话，点开即继续</h3>
      <p>
        从左侧选择任意 Codex、Antigravity 或 Continuous 研序的历史记录，默认直接在原会话里继续聊，不需要被迫新建任务。
      </p>
      <ol>
        <li>
          <Play />
          默认「直接继续对话」：原生恢复原会话与工作目录，不产生多余副本
        </li>
        <li>
          <Send />
          「发给已有对话」：把 A 的内容直接带入 B 已有对话，保留 B 原有上下文
        </li>
        <li>
          <GitBranch />
          「更多操作」：需要时再主动新建分支、复制交接卡或开启双栏并行
        </li>
      </ol>
      <small>
        <ShieldCheck />
        本机只读预览；原会话恢复失败会明确提示，绝不偷偷新建空白对话
      </small>
    </div>
  );
}

function Row({
  item,
  index,
  checked,
  toggle,
}: {
  item: Message;
  index: number;
  checked: boolean;
  toggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  const long = item.text.length > 240 || item.text.split("\n").length > 4;
  return (
    <div className="hx-record" data-checked={checked}>
      <label>
        <input
          type="checkbox"
          checked={checked}
          onChange={toggle}
          aria-label={"第 " + (index + 1) + " 条" + roleLabel[item.role]}
        />
        <span className="hx-rowBody">
          <b>{roleLabel[item.role]}</b>
          <span className={long && !open ? "hx-clamp" : ""}>{item.text}</span>
        </span>
      </label>
      {long && (
        <button onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? (
            <>
              <ChevronUp />
              收起
            </>
          ) : (
            <>
              <ChevronDown />
              展开全文
            </>
          )}
        </button>
      )}
    </div>
  );
}

function TaskContents({
  task,
  chosen,
  update,
  onContinueDirect,
  onOpenInject,
  onOpenBranch,
  opening,
  notify,
}: {
  task: Detail;
  chosen: Selection;
  update: (v: Selection) => void;
  onContinueDirect: () => Promise<void>;
  onOpenInject: () => void;
  onOpenBranch: () => void;
  opening: boolean;
  notify: Props["notify"];
}) {
  const list = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [task]);
  const n = task.messages.length,
    selected = chosen.indexes;
  const toggle = (i: number) =>
    update({
      ...chosen,
      indexes: selected.includes(i)
        ? selected.filter((x) => x !== i)
        : [...selected, i].sort((a, b) => a - b),
    });
  const canNative =
    task.source === "codex" ||
    task.source === "claude" ||
    task.source === "yanxu" ||
    Boolean(task.native_resumable);
  const hasPayload = Boolean(selected.length || (chosen.sharePath && task.cwd));

  return (
    <div className="hx-reader">
      <div className="hx-readerHead">
        <div className="hx-titleRow">
          <h3 title={title(task)}>{title(task)}</h3>
          {task.source === "yanxu" ? (
            <span className="hx-capTag ok">本地对话</span>
          ) : canNative ? (
            <span
              className="hx-capTag ok"
              title="直接调用官方客户端恢复同一条原会话，发出的消息会写回原历史"
            >
              原生直连 · 保留原会话
            </span>
          ) : (
            <span
              className="hx-capTag ctx"
              title="Antigravity 桌面端使用独立数据目录，打开时会自动载入历史上下文无缝续接"
            >
              零表单上下文续接
            </span>
          )}
        </div>
        {task.cwd ? (
          <div className="hx-path">
            <label>
              <input
                type="checkbox"
                aria-label="共享原工作目录"
                checked={chosen.sharePath}
                onChange={() => update({ ...chosen, sharePath: !chosen.sharePath })}
              />
              关联原工作目录
            </label>
            <span title={task.cwd}>{task.cwd}</span>
            <button
              title="复制路径"
              aria-label="复制路径"
              onClick={() => copyText(task.cwd, notify, "已复制工作路径")}
            >
              <Copy />
              复制路径
            </button>
          </div>
        ) : (
          <small className="hx-none">
            <FolderOpen />
            此对话没有关联本地工作目录
          </small>
        )}
      </div>
      {n > 0 && (
        <div className="hx-tools">
          <span>
            {task.truncated ? "仅显示近期部分记录" : "历史消息预览（勾选用于发给其他对话或新建分支）"} · {n} 条
          </span>
          <button onClick={() => update({ ...chosen, indexes: recent(task) })}>
            最近消息
          </button>
          <button
            onClick={() =>
              update({
                ...chosen,
                indexes:
                  selected.length === n ? [] : task.messages.map((_, i) => i),
              })
            }
          >
            {selected.length === n ? "取消全选" : "全选"}
          </button>
        </div>
      )}
      <div className="hx-messages" ref={list}>
        {task.messages.map((item, i) => (
          <Row
            item={item}
            key={i}
            index={i}
            checked={selected.includes(i)}
            toggle={() => toggle(i)}
          />
        ))}
        {!n && (
          <div className="hx-empty">
            <FileText />
            <p>
              {task.cwd
                ? "暂未载入聊天正文，但仍可直接继续对话或关联工作目录。"
                : "没有可读取的正文或路径，请选择其他历史记录。"}
            </p>
          </div>
        )}
      </div>
      <div className="hx-foot">
        <div className="hx-footMeta">
          <b>
            {canNative
              ? "默认在原会话中直接继续"
              : "直接打开并自动带入历史上下文"}
          </b>
          <small>
            {task.source === "codex"
              ? "回到 Codex 打开同一条历史也能看到你在研序中的后续交流。"
              : task.source === "yanxu"
                ? "直接切换到这条本地对话，不新建重复记录。"
                : "零表单直入工作台；如需带给其他对话请点「发给已有对话」。"}
          </small>
        </div>
        <div className="hx-footActions">
          <div className="hx-moreWrap">
            <button
              type="button"
              className="light"
              disabled={opening}
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
            >
              <MoreHorizontal />
              更多操作
            </button>
            {moreOpen && (
              <div className="hx-moreMenu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasPayload}
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenBranch();
                  }}
                >
                  <GitBranch />
                  <span>
                    <b>新建分支 / 双栏协作</b>
                    <small>另开独立对话，或开启双助手并行</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasPayload}
                  onClick={() => {
                    setMoreOpen(false);
                    const card = buildHandoffCard(
                      task.source,
                      task.cwd || "",
                      chosen.sharePath,
                      assemble(task, chosen),
                    );
                    void copyText(
                      card,
                      notify,
                      chosen.sharePath && task.cwd
                        ? "已复制交接卡（含共享目录路径）"
                        : "已复制交接卡（未包含原目录路径）",
                    );
                  }}
                >
                  <Copy />
                  <span>
                    <b>复制交接卡</b>
                    <small>仅复制勾选内容，尊重共享目录开关</small>
                  </span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            className="light"
            disabled={opening || !hasPayload}
            onClick={onOpenInject}
          >
            <Send />
            发给已有对话
          </button>
          <button
            type="button"
            className="solid hx-next"
            disabled={opening}
            onClick={() => void onContinueDirect()}
          >
            {opening ? <Loader2 className="spin" /> : <Play />}
            {opening ? "正在打开…" : "直接继续对话"}
          </button>
        </div>
      </div>
    </div>
  );
}

function validName(name: string) {
  return (
    name &&
    !name.startsWith(".") &&
    !/[:/\\\u0000-\u001f]/.test(name) &&
    new TextEncoder().encode(name).length <= 160
  );
}
function normalize(name: string) {
  return name.normalize("NFC").toLowerCase();
}
async function textFile(file: File) {
  if (file.size > 300000) throw Error("超过 300 KB");
  const binary = "文件不是 UTF-8 纯文本";
  if (
    /^(image|audio|video|font)\/|^application\/(pdf|zip|x-gzip|vnd\.ms-|vnd\.openxmlformats)/i.test(
      file.type,
    )
  )
    throw Error(binary);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw Error(binary);
  }
  if (/[\u0000-\u0008\u000B\u000E-\u001F]/.test(text)) throw Error(binary);
  if (!text.trim()) throw Error("文件内容为空");
  return text;
}

function InjectPanel({
  task,
  value,
  patch,
  p,
  api,
  back,
  submit,
}: {
  task: Detail;
  value: InjectDraft;
  patch: (next: Partial<InjectDraft>) => void;
  p: any;
  api: Props["api"];
  back: () => void;
  submit: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [extTerm, setExtTerm] = useState("");
  const extSource: Source =
    value.targetType === "existing_codex"
      ? "codex"
      : value.targetType === "existing_claude"
        ? "claude"
        : "antigravity";
  const extTasks = useTasks(
    api,
    extSource,
    value.targetType === "existing_yanxu" ? "__idle__" : extTerm,
  );
  const generalProjects = (p.projects || []).filter(
    (x: any) => x.kind === "general",
  );
  const length = count(value.brief);
  const over =
    length > maxBrief
      ? "引用内容需删减 " + (length - maxBrief).toLocaleString() + " 字"
      : "";
  const canSubmit =
    !saving &&
    !over &&
    !!value.brief.trim() &&
    (value.targetType === "existing_yanxu"
      ? !!value.targetPid
      : !!value.targetExternalId);

  return (
    <div className="hx-review">
      <div className="hx-reviewHead">
        <button disabled={saving} onClick={back}>
          <ArrowLeft />
          返回预览
        </button>
        <span>
          把 {sources[task.source]}「{title(task)}」发给已有对话（不新建对话）
        </span>
        <small>
          <ShieldCheck />
          保留目标对话原有上下文
        </small>
      </div>
      <div className="hx-reviewGrid">
        <div className="hx-options">
          <div className="hx-groupTitle">接收方（选择已有对话来源）</div>
          <div className="hx-switch hx-quad" role="group" aria-label="目标对话来源">
            {(
              [
                ["existing_yanxu", "研序"],
                ["existing_codex", "Codex"],
                ["existing_antigravity", "Antigravity"],
                ["existing_claude", "Claude"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                type="button"
                key={k}
                className="hx-target"
                aria-pressed={value.targetType === k}
                disabled={saving}
                onClick={() => patch({ targetType: k, targetExternalId: "" })}
              >
                {lbl}
              </button>
            ))}
          </div>

          {value.targetType === "existing_yanxu" ? (
            <>
              <div className="fieldRow">
                <span className="fieldLabel">选择目标对话</span>
                <AppleSelect
                  ariaLabel="选择目标对话"
                  className="block"
                  value={value.targetPid}
                  onChange={(v) => patch({ targetPid: v })}
                  options={generalProjects.map((x: any) => ({
                    value: x.id,
                    label: x.name,
                    badge: x.id === p.id ? "当前打开" : undefined,
                  }))}
                />
              </div>
              <div className="fieldRow">
                <span className="fieldLabel">发给目标对话中的哪一栏？</span>
                <AppleSelect
                  ariaLabel="选择目标窗格"
                  className="block"
                  value={String(value.targetSlot)}
                  onChange={(v) => patch({ targetSlot: Number(v) })}
                  options={[0, 1, 2, 3].map((slot) => ({
                    value: String(slot),
                    label: `窗格 ${"ABCD"[slot]}`,
                    desc:
                      value.targetPid === p.id && p.panes?.[slot]
                        ? `${sources[p.panes[slot].provider as Source] || p.panes[slot].provider}${p.panes[slot].model ? " · " + p.panes[slot].model : ""}`
                        : undefined,
                  }))}
                />
              </div>
            </>
          ) : (
            <div className="hx-extPicker">
              <div className="hx-search">
                <Search />
                <input
                  type="search"
                  placeholder={`搜索目标 ${sources[extSource]} 历史对话…`}
                  value={extTerm}
                  onChange={(e) => setExtTerm(e.target.value)}
                />
              </div>
              <div className="hx-extList">
                {extTasks.busy && (
                  <p className="hx-listStatus">
                    <Loader2 className="spin" />
                    正在读取 {sources[extSource]} 对话…
                  </p>
                )}
                {!extTasks.busy &&
                  extTasks.page.items
                    .filter((item) => !(item.source === task.source && item.id === task.id))
                    .map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className="hx-item"
                        aria-current={
                          value.targetExternalId === item.id ? "true" : undefined
                        }
                        onClick={() => patch({ targetExternalId: item.id })}
                      >
                        <MessageSquare />
                        <span>
                          <b>{title(item)}</b>
                          <small>{when(item.updated)}</small>
                        </span>
                        {value.targetExternalId === item.id && <Check />}
                      </button>
                    ))}
                {!extTasks.busy && !extTasks.page.items.length && (
                  <p className="hx-listStatus">没有可选的目标对话</p>
                )}
              </div>
            </div>
          )}

          {value.cwd && (
            <div className={"hx-shareCard " + (value.sharePath ? "on" : "")}>
              <label>
                <input
                  type="checkbox"
                  checked={value.sharePath}
                  disabled={saving}
                  onChange={(e) => {
                    const nextShare = e.target.checked;
                    patch({
                      sharePath: nextShare,
                      brief: nextShare
                        ? value.brief
                        : stripPathFromBrief(value.brief, value.cwd),
                    });
                  }}
                />
                若目标未绑定目录，同时共享此目录
              </label>
              <code title={value.cwd}>{value.cwd}</code>
            </div>
          )}
        </div>
        <div className="hx-editor">
          <div>
            <b>要带入的上下文</b>
            <small>会附加到目标对话下一条消息中，不清空目标原有历史</small>
            <span data-over={!!over}>{length.toLocaleString()} / 24,000 字</span>
          </div>
          <textarea
            className="hx-brief"
            aria-label="引用上下文"
            disabled={saving}
            spellCheck={false}
            value={value.brief}
            onChange={(e) => patch({ brief: e.target.value })}
          />
          {over ? (
            <div className="hx-error" role="alert">
              {over}
            </div>
          ) : (
            <small>注入后立即切到目标对话，由你输入下一步指令后再发送（暂不消耗额度）。</small>
          )}
        </div>
      </div>
      <div className="hx-foot">
        <div className="hx-footMeta">
          <b>注入到目标已有对话</b>
          <small>不会新建多余对话，目标原有会话记忆完整保留。</small>
        </div>
        <button
          type="button"
          className="solid hx-submit"
          disabled={!canSubmit}
          onClick={async () => {
            setSaving(true);
            try {
              await submit();
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "正在带入…" : "带入并前往继续"}
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}

function Review({
  task,
  value,
  patch,
  back,
  notify,
  submit,
}: {
  task: Detail;
  value: Draft;
  patch: (next: Partial<Draft>) => void;
  back: () => void;
  notify: Props["notify"];
  submit: () => Promise<void>;
}) {
  const [reading, read] = useState(false),
    [saving, save] = useState(false),
    [error, E] = useState("");
  const { files, brief, name, provider, cwd, sharePath, worktreeMode } = value;
  const length = count(brief),
    combined = length + files.reduce((n, f) => n + count(f.text), 0);
  const over =
    length > maxBrief
      ? "交接内容还需删减 " + (length - maxBrief).toLocaleString() + " 字"
      : combined > maxTotal
        ? "总内容超过 12 万字，请删减正文或移除附件"
        : "";
  const locked = reading || saving;
  const handoffCard = buildHandoffCard(task.source, cwd, sharePath, brief);

  async function upload(incoming: File[]) {
    read(true);
    E("");
    try {
      const next = [...files],
        issues: string[] = [];
      let size = combined;
      for (const file of incoming) {
        if (next.length >= maxFiles) {
          issues.push("最多添加 12 个文件");
          break;
        }
        const filename = file.name.trim();
        if (!validName(filename)) {
          issues.push("请缩短文件名，去掉开头的点、斜杠或冒号");
          continue;
        }
        if (next.some((f) => normalize(f.name) === normalize(filename))) {
          issues.push(filename + " 已添加，请先移除同名文件");
          continue;
        }
        try {
          const text = await textFile(file);
          if (size + count(text) > maxTotal) throw Error("加入后会超过 12 万字");
          size += count(text);
          next.push({ name: filename, text });
        } catch (e) {
          issues.push(filename + " · " + explain(e));
        }
      }
      patch({ files: next });
      E(
        issues.length
          ? issues[0] + (issues.length > 1 ? " 等 " + issues.length + " 个问题" : "")
          : "",
      );
    } finally {
      read(false);
    }
  }

  return (
    <div className="hx-review">
      <div className="hx-reviewHead">
        <button disabled={locked} onClick={back}>
          <ArrowLeft />
          返回预览
        </button>
        <span>
          从 {sources[task.source]}「{title(task)}」新建分支 / 双栏协作
        </span>
        <small>
          <ShieldCheck />
          原对话保持不动
        </small>
      </div>
      <div className="hx-reviewGrid">
        <div className="hx-options">
          <label>
            新分支名称
            <input
              maxLength={64}
              value={name}
              placeholder="给新分支取个名字"
              disabled={locked}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <div className="hx-groupTitle">使用哪位助手？</div>
          <div className="hx-switch hx-quad" role="group" aria-label="接手的助手">
            {(["codex", "antigravity", "claude", "dual"] as Provider[]).map((x) => (
              <button
                className="hx-target"
                key={x}
                aria-pressed={provider === x}
                disabled={locked}
                onClick={() =>
                  patch({
                    provider: x,
                    worktreeMode: x === "dual" ? "always" : "auto",
                  })
                }
              >
                {provider === x && (x === "dual" ? <Columns2 /> : <Check />)}
                {targetLabels[x]}
              </button>
            ))}
          </div>
          {provider === "dual" && sharePath && cwd && (
            <div className="hx-wtChoice">
              <span className="fieldLabel">两个助手如何处理这个目录？</span>
              <div className="wtModeSeg" role="group">
                <button
                  type="button"
                  aria-pressed={worktreeMode === "always"}
                  onClick={() => patch({ worktreeMode: "always" })}
                >
                  各自独立副本（防覆盖）
                </button>
                <button
                  type="button"
                  aria-pressed={worktreeMode === "off"}
                  onClick={() => patch({ worktreeMode: "off" })}
                >
                  共享同一目录
                </button>
              </div>
            </div>
          )}
          {cwd && (
            <div className={"hx-shareCard " + (sharePath ? "on" : "")}>
              <label>
                <input
                  type="checkbox"
                  checked={sharePath}
                  disabled={locked}
                  onChange={(e) => {
                    const nextShare = e.target.checked;
                    patch({
                      sharePath: nextShare,
                      brief: nextShare
                        ? brief
                        : stripPathFromBrief(brief, cwd),
                    });
                  }}
                />
                共享原工作目录（取消后会同步移除路径信息）
              </label>
              <code title={cwd}>{cwd}</code>
              <small>
                {sharePath
                  ? "可直接读取目录文件；写入前按权限策略确认，并保留回滚快照。"
                  : "已关闭目录共享，交接内容与复制的交接卡均不会包含原路径。"}
              </small>
            </div>
          )}
          <div className="hx-groupTitle">
            额外补充文件 <small>可选</small>
          </div>
          <label
            className="hx-upload"
            data-disabled={locked || files.length === maxFiles}
          >
            <Paperclip />
            {reading ? "正在读取…" : "添加补充文本文件"}
            <input
              type="file"
              multiple
              aria-label="添加补充文本文件"
              disabled={locked || files.length === maxFiles}
              onChange={(e) => {
                const incoming = Array.from(e.target.files || []);
                e.target.value = "";
                if (incoming.length) void upload(incoming);
              }}
            />
          </label>
          {error && (
            <p className="hx-error" role="alert">
              {error}
            </p>
          )}
          {files.map((f, i) => (
            <div className="hx-file" key={f.name}>
              <FileText />
              <span title={f.name}>{f.name}</span>
              <button
                disabled={locked}
                title={"移除 " + f.name}
                aria-label={"移除 " + f.name}
                onClick={() => {
                  patch({ files: files.filter((_, idx) => idx !== i) });
                  E("");
                }}
              >
                <X />
              </button>
            </div>
          ))}
        </div>
        <div className="hx-editor">
          <div>
            <b>起始背景说明</b>
            <small>可精简或补充新方向要求</small>
            <span data-over={!!over}>{length.toLocaleString()} / 24,000 字</span>
          </div>
          <textarea
            className="hx-brief"
            aria-label="交接单"
            disabled={locked}
            spellCheck={false}
            value={brief}
            onChange={(e) => patch({ brief: e.target.value })}
          />
          {over ? (
            <div className="hx-error" role="alert">
              {over}
            </div>
          ) : (
            <small>创建后暂不消耗额度，发出第一条消息时才调用所选助手。</small>
          )}
        </div>
      </div>
      <div className="hx-foot">
        <div className="hx-footMeta">
          <b>
            新建分支 · {targetLabels[provider]}
            {sharePath && cwd ? " · 已共享原目录" : ""}
          </b>
          <small>原对话记录不会被改动。</small>
        </div>
        <button
          className="light hx-copy"
          disabled={!brief.trim() || locked}
          onClick={() =>
            copyText(
              handoffCard,
              notify,
              sharePath && cwd
                ? "已复制交接卡（含目录路径）"
                : "已复制交接卡（未包含目录路径）",
            )
          }
        >
          <Copy />
          复制交接卡
        </button>
        <button
          className="solid hx-submit"
          disabled={!name.trim() || !brief.trim() || !!over || locked}
          onClick={async () => {
            save(true);
            try {
              await submit();
            } finally {
              save(false);
            }
          }}
        >
          {saving ? "正在创建…" : "创建分支对话"}
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}

export function History({ api, run, close, notify, p, initial }: Props) {
  const [source, S] = useState<Source>(initial?.source || "codex");
  const [selected, select] = useState<string | undefined>(initial?.id);
  const [task, setTask] = useState<Detail | null>(null),
    [error, E] = useState("");
  const [chosen, C] = useState<Selection>({ indexes: [], sharePath: false });
  const [mode, setMode] = useState<"browse" | "inject" | "branch">("browse");
  const [draft, D] = useState<Draft | null>(null);
  const [injectDraft, setInjectDraft] = useState<InjectDraft | null>(null);
  const [opening, setOpening] = useState(false);
  const [repeat, retry] = useState(0);

  useEffect(() => {
    if (!selected) return;
    let valid = true;
    api("history_detail", { source, id: selected })
      .then((next: Detail) => {
        if (!valid) return;
        if (
          !next ||
          !Array.isArray(next.messages) ||
          next.id !== selected ||
          next.source !== source
        )
          throw Error("无法匹配此对话，请刷新后重试。");
        C({ indexes: recent(next), sharePath: !!next.cwd });
        setTask(next);
      })
      .catch((err) => {
        if (valid) E(explain(err));
      });
    return () => {
      valid = false;
    };
  }, [source, selected, repeat, api]);

  function choose(next: Source, id?: string) {
    if (next === source && id === selected) return;
    setTask(null);
    E("");
    D(null);
    setInjectDraft(null);
    setMode("browse");
    select(id);
    S(next);
  }

  async function continueDirect() {
    if (!task) return;
    setOpening(true);
    try {
      const ok = await run(
        "history_open",
        {
          source: task.source,
          id: task.id,
          share_path: chosen.sharePath,
        },
        task.source === "codex"
          ? `已直连 Codex 原会话「${title(task)}」`
          : task.source === "yanxu"
            ? `已切换到「${title(task)}」`
            : `已打开「${title(task)}」`,
      );
      if (ok) close();
    } finally {
      setOpening(false);
    }
  }

  function openInject() {
    if (!task) return;
    const text = assemble(task, chosen);
    const defaultPid =
      p.kind === "general"
        ? p.id
        : (p.projects || []).find((x: any) => x.kind === "general")?.id || "";
    setInjectDraft({
      targetType: "existing_yanxu",
      targetPid: defaultPid,
      targetSlot: 0,
      targetExternalId: "",
      brief: text,
      files: [],
      cwd: task.cwd || "",
      sharePath: !!task.cwd && chosen.sharePath,
    });
    setMode("inject");
  }

  function openBranch() {
    if (!task) return;
    const text = assemble(task, chosen);
    D({
      provider: draft?.provider ?? (source === "codex" ? "antigravity" : "codex"),
      name: draft?.name ?? Array.from(title(task)).slice(0, 56).join("") + " · 分支",
      original: text,
      brief: draft && draft.original === text ? draft.brief : text,
      files: draft?.files ?? [],
      cwd: task.cwd || "",
      sharePath: !!task.cwd && chosen.sharePath,
      worktreeMode: "auto",
    });
    setMode("branch");
  }

  async function submitInject() {
    if (!task || !injectDraft) return;
    const ok = await run(
      "history_inject",
      {
        source: task.source,
        sourceId: task.id,
        source_title: title(task),
        target_type: injectDraft.targetType,
        target_pid: injectDraft.targetPid,
        target_slot: injectDraft.targetSlot,
        target_id: injectDraft.targetExternalId,
        brief: injectDraft.brief,
        files: injectDraft.files,
        cwd: injectDraft.cwd,
        share_path: injectDraft.sharePath,
      },
      "已带入目标对话，保留原有上下文",
    );
    if (ok) close();
  }

  async function submitBranch() {
    if (!task || !draft) return;
    const { provider, name, brief, files, cwd, sharePath, worktreeMode } = draft;
    if (
      await run("handoff_create", {
        source,
        sourceId: task.id,
        provider,
        name: name.trim(),
        brief,
        files,
        share_path: sharePath,
        cwd,
        worktree_mode: worktreeMode,
      })
    )
      close();
  }

  return (
    <div className="hx-root">
      <div className="hx-browser" hidden={mode !== "browse"}>
        <TaskList
          api={api}
          source={source}
          switchSource={(s) => {
            if (source !== s) choose(s);
          }}
          current={selected}
          select={(id) => choose(source, id)}
          key={source}
        />
        {task ? (
          <TaskContents
            key={task.id}
            task={task}
            chosen={chosen}
            update={C}
            onContinueDirect={continueDirect}
            onOpenInject={openInject}
            onOpenBranch={openBranch}
            opening={opening}
            notify={notify}
          />
        ) : !selected ? (
          <NoTask />
        ) : error ? (
          <div className="hx-empty">
            <p role="alert">{error}</p>
            <button
              className="light"
              onClick={() => {
                E("");
                retry((v) => v + 1);
              }}
            >
              <RefreshCw />
              重新读取
            </button>
          </div>
        ) : (
          <div className="hx-empty" role="status">
            <Loader2 className="spin" />
            正在读取所选对话…
          </div>
        )}
      </div>
      {mode === "inject" && injectDraft && task && (
        <InjectPanel
          task={task}
          value={injectDraft}
          patch={(v) => setInjectDraft((d) => (d ? { ...d, ...v } : null))}
          p={p}
          api={api}
          back={() => setMode("browse")}
          submit={submitInject}
        />
      )}
      {mode === "branch" && draft && task && (
        <Review
          task={task}
          value={draft}
          patch={(v) => D((d) => (d ? { ...d, ...v } : null))}
          notify={notify}
          back={() => setMode("browse")}
          submit={submitBranch}
        />
      )}
    </div>
  );
}
