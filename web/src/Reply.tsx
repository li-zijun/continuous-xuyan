import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, Copy } from "lucide-react";
import { lexer, type Token, type Tokens } from "./vendor/marked/marked.js";
import "./reply.css";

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

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [result, setResult] = useState("");
  const snippet = useRef<HTMLElement>(null);
  const timer = useRef<number>();
  useEffect(() => {
    setResult("");
    return () => window.clearTimeout(timer.current);
  }, [code]);

  async function copy() {
    const node = snippet.current;
    if (!node) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch {
      // WKWebView may restrict the clipboard API. Keep a selectable fallback.
      if (!node.isConnected) return;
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
    if (!node.isConnected || node.textContent !== code) return;
    setResult(copied ? "已复制" : "请手动复制");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(""), 2200);
  }
  return (
    <div className="replySnippet">
      <div className="replyToolbar">
        <span>{language?.split(/\s+/)[0] || "代码"}</span>
        <button type="button" onClick={copy} title="复制代码">
          {result === "已复制" ? <Check /> : <Copy />}
          <span aria-live="polite">{result || "复制代码"}</span>
        </button>
      </div>
      <pre tabIndex={0}>
        <code ref={snippet}>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownTable({ table }: { table: Tokens.Table }) {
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
            {render(tokens)}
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

// Only construct known React elements from GFM tokens. In particular there is no
// HTML passthrough, automatic image fetch, or arbitrary component/attribute map.
function element(token: Token, depth: number): ReactNode {
  const inside = (items: Token[] = []): ReactNode => render(items, depth + 1);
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
      return <CodeBlock code={token.text} language={token.lang} />;
    case "table":
      return <MarkdownTable table={token as Tokens.Table} />;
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
    case "image":
      return (
        <span className="replyImage">
          {token.text ? "图片 · " + plain(token.text) : "图片未加载"}
        </span>
      );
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

function render(tokens: Token[], depth = 0): ReactNode {
  if (depth > 60) return tokens.map((t) => t.raw).join("");
  return tokens.map((token, i) => (
    <Fragment key={i}>{element(token, depth)}</Fragment>
  ));
}

export function Reply({ text }: { text: string }) {
  const content = useMemo(() => {
    // Keep the interface responsive even for unusually large pasted files.
    if (text.length <= 120000) {
      try {
        return render(lexer(text, { gfm: true, breaks: true }));
      } catch {
        /* Incomplete or deeply nested input is still readable. */
      }
    }
    return <div className="replyLiteral">{text}</div>;
  }, [text]);
  return <div className="replyMarkdown">{content}</div>;
}
