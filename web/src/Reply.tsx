import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Maximize2,
} from "lucide-react";
import { lexer, type Token, type Tokens } from "./vendor/marked/marked.js";
import "./reply.css";

export type PreviewImage = {
  src: string;
  title: string;
  downloadName?: string;
  svgCode?: string;
};

export const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg|bmp|avif|ico)$/i;
export const BINARY_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|ico)$/i;

export function isImagePath(path: string): boolean {
  const clean = String(path || "")
    .split("?")[0]
    .split("#")[0]
    .trim();
  return IMAGE_EXT_RE.test(clean);
}

export function isBinaryImagePath(path: string): boolean {
  const clean = String(path || "")
    .split("?")[0]
    .split("#")[0]
    .trim();
  return BINARY_IMAGE_EXT_RE.test(clean);
}

export function mediaUrl(
  pid: string,
  path: string,
  scope: "auto" | "local" | "shared" = "auto",
  rev?: number | string,
): string {
  const q = new URLSearchParams({
    pid: pid || "",
    path: path || "",
    scope,
  });
  if (rev !== undefined && rev !== "") q.set("v", String(rev));
  return "/api/media?" + q.toString();
}

export function isSvgCode(code: string, language?: string): boolean {
  const raw = String(code || "").trim();
  if (!raw || raw.length > 600_000) return false;
  const lang = String(language || "")
    .trim()
    .split(/\s+/)[0]
    .toLowerCase();
  const hasSvgTag = /<svg[\s>]/i.test(raw) && /<\/svg>/i.test(raw);
  if (!hasSvgTag) return false;
  if (
    lang === "svg" ||
    lang === "xml" ||
    /^(?:file|shared):.*\.svg$/i.test(lang)
  ) {
    return true;
  }
  return /^(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>][\s\S]*<\/svg>\s*$/i.test(raw);
}

function normalizeSvgMarkup(rawSvg: string): string {
  const start = rawSvg.search(/<svg[\s>]/i);
  const end = rawSvg.toLowerCase().lastIndexOf("</svg>");
  let svg =
    start >= 0 && end > start ? rawSvg.slice(start, end + 6) : rawSvg.trim();
  const openEnd = svg.indexOf(">");
  if (openEnd > 0) {
    const openTag = svg.slice(0, openEnd + 1);
    if (!/\bxmlns\s*=/i.test(openTag)) {
      svg =
        openTag.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"') +
        svg.slice(openEnd + 1);
    }
  }
  return svg;
}

export function svgToDataUrl(rawSvg: string): string {
  const svg = normalizeSvgMarkup(rawSvg);
  const bytes = new TextEncoder().encode(svg);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return "data:image/svg+xml;base64," + btoa(bin);
}

export function downloadBlobFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function downloadSvgFile(rawSvg: string, filename = "diagram.svg") {
  const name = filename.toLowerCase().endsWith(".svg")
    ? filename
    : filename + ".svg";
  const blob = new Blob([normalizeSvgMarkup(rawSvg)], {
    type: "image/svg+xml;charset=utf-8",
  });
  downloadBlobFile(blob, name);
}

function parseSvgDimensions(rawSvg: string): { width: number; height: number } {
  const vb = rawSvg.match(
    /viewBox\s*=\s*["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i,
  );
  if (vb) {
    const w = Math.round(Number(vb[1]));
    const h = Math.round(Number(vb[2]));
    if (w > 0 && h > 0) return { width: w, height: h };
  }
  const wm = rawSvg.match(/\bwidth\s*=\s*["']\s*([\d.]+)/i);
  const hm = rawSvg.match(/\bheight\s*=\s*["']\s*([\d.]+)/i);
  const w = wm ? Math.round(Number(wm[1])) : 1200;
  const h = hm ? Math.round(Number(hm[1])) : 750;
  return { width: w > 0 ? w : 1200, height: h > 0 ? h : 750 };
}

export async function exportSvgAsPng(
  rawSvg: string,
  filename = "diagram.png",
): Promise<boolean> {
  const outName = filename.replace(/\.svg$/i, "") + (filename.toLowerCase().endsWith(".png") ? "" : ".png");
  const dataUrl = svgToDataUrl(rawSvg);
  const dims = parseSvgDimensions(rawSvg);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const baseW = img.naturalWidth || dims.width;
        const baseH = img.naturalHeight || dims.height;
        const scale = baseW > 1800 ? 1 : 2;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(baseW * scale));
        canvas.height = Math.max(1, Math.round(baseH * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(false);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, baseW, baseH);
        canvas.toBlob((blob) => {
          if (!blob) return resolve(false);
          downloadBlobFile(blob, outName);
          resolve(true);
        }, "image/png");
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

const entities: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: "\u00a0",
};

// Decode as plain text only. Never feed model output into a DOM/HTML parser.
function plain(value: string) {
  return value.replace(
    /&(amp|quot|apos|lt|gt|nbsp|#\d{1,7}|#x[\da-fA-F]{1,6});/g,
    (source, entity: string) => {
      if (entity in entities) return entities[entity];
      const code = entity.startsWith("#x")
        ? parseInt(entity.slice(2), 16)
        : Number(entity.slice(1));
      return code >= 32 &&
        code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : source;
    },
  );
}

function externalUrl(href: string) {
  if (!/^https?:\/\//i.test(href) || /[\s\\\x00-\x1f]/.test(href)) return;
  try {
    const url = new URL(href);
    if (
      !url.username &&
      !url.password &&
      url.hostname &&
      ["http:", "https:"].includes(url.protocol)
    )
      return url.href;
  } catch {
    return;
  }
}

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i;

function CodeBlock({
  code,
  language,
  onPreviewImage,
}: {
  code: string;
  language?: string;
  onPreviewImage?: (img: PreviewImage) => void;
}) {
  const isSvg = useMemo(() => isSvgCode(code, language), [code, language]);
  const svgUrl = useMemo(() => (isSvg ? svgToDataUrl(code) : ""), [isSvg, code]);
  const [view, setView] = useState<"preview" | "code">("preview");
  const [result, setResult] = useState("");
  const [pngBusy, setPngBusy] = useState(false);
  const snippet = useRef<HTMLElement>(null);
  const timer = useRef<number>();
  useEffect(() => {
    setResult("");
    return () => window.clearTimeout(timer.current);
  }, [code]);

  const langTag = language?.split(/\s+/)[0] || "代码";
  const fileBase =
    langTag
      .replace(/^(?:file|shared):/i, "")
      .split("/")
      .at(-1) || "diagram.svg";
  const shouldWrap = /^(?:markdown|md|txt|text|(?:file|shared):.*\.(?:md|txt))$/i.test(
    langTag,
  );

  async function copy() {
    const node = snippet.current;
    let copied = false;
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch {
      // WKWebView may restrict the clipboard API. Keep a selectable fallback.
      if (node && node.isConnected) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        try {
          if (selection && document.execCommand("copy")) {
            selection.removeAllRanges();
            copied = true;
          }
        } catch {
          /* The selected code can still be copied manually. */
        }
      }
    }
    setResult(copied ? "已复制" : "请手动复制");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(""), 2200);
  }

  async function handleExportPng() {
    if (pngBusy) return;
    setPngBusy(true);
    try {
      await exportSvgAsPng(code, fileBase.replace(/\.svg$/i, "") + ".png");
    } finally {
      setPngBusy(false);
    }
  }

  return (
    <div
      className={
        "replySnippet" +
        (isSvg ? " isSvg" : "") +
        (shouldWrap ? " wrap" : "")
      }
    >
      <div className="replyToolbar">
        <span title={langTag}>{langTag}</span>
        <div className="replyToolbarActions">
          {isSvg && (
            <>
              <div className="replySvgToggle" role="group" aria-label="SVG 视图切换">
                <button
                  type="button"
                  aria-pressed={view === "preview"}
                  onClick={() => setView("preview")}
                >
                  <Eye />
                  预览
                </button>
                <button
                  type="button"
                  aria-pressed={view === "code"}
                  onClick={() => setView("code")}
                >
                  <Code2 />
                  源码
                </button>
              </div>
              {onPreviewImage && (
                <button
                  type="button"
                  title="放大查看"
                  onClick={() =>
                    onPreviewImage({
                      src: svgUrl,
                      title: fileBase,
                      downloadName: fileBase.toLowerCase().endsWith(".svg")
                        ? fileBase
                        : fileBase + ".svg",
                      svgCode: code,
                    })
                  }
                >
                  <Maximize2 />
                  <span>放大</span>
                </button>
              )}
              <button
                type="button"
                title="导出为高清 PNG"
                disabled={pngBusy}
                onClick={handleExportPng}
              >
                <Download />
                <span>{pngBusy ? "导出中…" : "PNG"}</span>
              </button>
              <button
                type="button"
                title="下载 SVG 原文件"
                onClick={() => downloadSvgFile(code, fileBase)}
              >
                <Download />
                <span>SVG</span>
              </button>
            </>
          )}
          <button type="button" onClick={copy} title="复制代码">
            {result === "已复制" ? <Check /> : <Copy />}
            <span aria-live="polite">{result || "复制代码"}</span>
          </button>
        </div>
      </div>
      {isSvg && view === "preview" ? (
        <div className="replySvgStage">
          <img
            className="replySvgImg"
            src={svgUrl}
            alt={fileBase}
            onClick={() =>
              onPreviewImage?.({
                src: svgUrl,
                title: fileBase,
                downloadName: fileBase.toLowerCase().endsWith(".svg")
                  ? fileBase
                  : fileBase + ".svg",
                svgCode: code,
              })
            }
          />
        </div>
      ) : (
        <pre tabIndex={0}>
          <code ref={snippet}>{code}</code>
        </pre>
      )}
    </div>
  );
}

function InlineImage({
  src,
  alt,
  rawHref,
  onPreviewImage,
}: {
  src: string;
  alt: string;
  rawHref: string;
  onPreviewImage?: (img: PreviewImage) => void;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <span className="replyImage replyImageMissing">
        <ImageIcon />
        <span>
          图片未找到：{alt || rawHref}
        </span>
      </span>
    );
  }
  const title = alt || rawHref.split("/").at(-1) || "image";
  const downloadName = rawHref.split("?")[0].split("#")[0].split("/").at(-1) || "image.png";
  return (
    <figure className="replyFigure">
      <img
        src={src}
        alt={title}
        loading="lazy"
        onError={() => setFailed(true)}
        onClick={() =>
          onPreviewImage?.({
            src,
            title,
            downloadName,
          })
        }
      />
      {alt && <figcaption>{alt}</figcaption>}
    </figure>
  );
}

type RenderCtx = {
  pid?: string;
  rev?: number | string;
  onPreviewImage?: (img: PreviewImage) => void;
};

function MarkdownTable({
  table,
  ctx,
}: {
  table: Tokens.Table;
  ctx: RenderCtx;
}) {
  const row = (cells: Tokens.TableCell[], index: number) => (
    <tr key={index}>
      {cells.map(({ header, tokens, align }, column) => {
        const Cell = header ? "th" : "td";
        return (
          <Cell
            key={column}
            scope={header ? "col" : undefined}
            style={{ textAlign: align || "left" }}
          >
            {render(tokens, 0, ctx)}
          </Cell>
        );
      })}
    </tr>
  );
  return (
    <div className="replyTable" tabIndex={0}>
      <table>
        <thead>{row(table.header, 0)}</thead>
        <tbody>{table.rows.map(row)}</tbody>
      </table>
    </div>
  );
}

// Only construct known React elements from GFM tokens. Never pass raw model HTML
// into the DOM; SVG and local images are rendered strictly inside <img>.
function element(token: Token, depth: number, ctx: RenderCtx): ReactNode {
  const inside = (items: Token[] = []): ReactNode =>
    render(items, depth + 1, ctx);
  switch (token.type) {
    case "space":
    case "def":
      return null;
    case "heading": {
      const Heading =
        (["h1", "h2", "h3", "h4", "h5", "h6"] as const)[token.depth - 1] ||
        "h6";
      return <Heading>{inside(token.tokens)}</Heading>;
    }
    case "br":
      return <br />;
    case "hr":
      return <hr />;
    case "paragraph":
      return <p>{inside(token.tokens)}</p>;
    case "blockquote":
      return <blockquote>{inside(token.tokens)}</blockquote>;
    case "list": {
      const items = token.items.map((item: Tokens.ListItem, i: number) => (
        <li key={i} className={item.task ? "replyTask" : undefined}>
          {inside(item.tokens)}
        </li>
      ));
      return token.ordered ? (
        <ol start={Number(token.start)}>{items}</ol>
      ) : (
        <ul>{items}</ul>
      );
    }
    case "checkbox":
      return (
        <input
          type="checkbox"
          checked={token.checked}
          disabled
          aria-label={token.checked ? "已完成" : "未完成"}
        />
      );
    case "strong":
      return <strong>{inside(token.tokens)}</strong>;
    case "em":
      return <em>{inside(token.tokens)}</em>;
    case "del":
      return <del>{inside(token.tokens)}</del>;
    case "codespan":
      return <code>{token.text}</code>;
    case "code":
      return (
        <CodeBlock
          code={token.text}
          language={token.lang}
          onPreviewImage={ctx.onPreviewImage}
        />
      );
    case "table":
      return <MarkdownTable table={token as Tokens.Table} ctx={ctx} />;
    case "link": {
      // Bare GFM links can absorb the rest of a Chinese sentence. Explicit
      // [label](URL) links still permit punctuation in their destination.
      const stop =
        token.raw === token.text
          ? token.raw.search(/[，。；！？、）】」》”]/)
          : -1;
      const tail = stop > 0 ? token.raw.slice(stop) : "";
      const href =
        tail && token.href.endsWith(tail)
          ? token.href.slice(0, -tail.length)
          : token.href;
      const url = externalUrl(plain(href));
      if (!url) return inside(token.tokens);
      return (
        <>
          <a
            href={url}
            title={url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            {tail ? plain(token.raw.slice(0, stop)) : inside(token.tokens)}
          </a>
          {plain(tail)}
        </>
      );
    }
    case "image": {
      const href = plain(token.href || "").trim();
      const alt = plain(token.text || "").trim();
      if (SAFE_DATA_IMAGE_RE.test(href)) {
        return (
          <InlineImage
            src={href}
            alt={alt}
            rawHref={alt || "image.png"}
            onPreviewImage={ctx.onPreviewImage}
          />
        );
      }
      const ext = externalUrl(href);
      if (ext) {
        return (
          <a
            className="replyImageLink"
            href={ext}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            title={ext}
          >
            <ImageIcon />
            <span>{alt ? "外部图片 · " + alt : "打开外部图片"}</span>
            <ExternalLink />
          </a>
        );
      }
      if (href && ctx.pid && !/^javascript:/i.test(href)) {
        const src = mediaUrl(ctx.pid, href, "auto", ctx.rev);
        return (
          <InlineImage
            src={src}
            alt={alt}
            rawHref={href}
            onPreviewImage={ctx.onPreviewImage}
          />
        );
      }
      return (
        <span className="replyImage">
          {alt ? "图片 · " + alt : "图片未加载"}
        </span>
      );
    }
    case "html":
      return <span className="replyLiteral">{token.raw}</span>;
    case "text":
      return token.tokens ? inside(token.tokens) : plain(token.text);
    case "escape":
      return token.text;
    default:
      return token.raw;
  }
}

function render(tokens: Token[], depth = 0, ctx: RenderCtx = {}): ReactNode {
  if (depth > 60) return tokens.map((t) => t.raw).join("");
  return tokens.map((token, i) => (
    <Fragment key={i}>{element(token, depth, ctx)}</Fragment>
  ));
}

export function Reply({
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
  const content = useMemo(() => {
    // Keep the interface responsive even for unusually large pasted files.
    if (text.length <= 120000) {
      try {
        return render(lexer(text, { gfm: true, breaks: true }), 0, {
          pid,
          rev,
          onPreviewImage,
        });
      } catch {
        /* Incomplete or deeply nested input is still readable. */
      }
    }
    return <div className="replyLiteral">{text}</div>;
  }, [text, pid, rev, onPreviewImage]);
  return <div className="replyMarkdown">{content}</div>;
}
