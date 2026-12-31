import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  RefreshCw,
  Server,
  SquareTerminal,
  XCircle,
} from "lucide-react";
import { formatQuotaSummary } from "./effort";

export type ClientDiag = {
  provider: string;
  installed: boolean;
  path: string;
  version: string;
  compatible: boolean;
  loggedIn: boolean;
  plan: string;
  modelCount: number;
  quota: any;
  status: "ok" | "quota" | "auth" | "missing" | "timeout" | "error";
  detail: string;
};

export type DoctorReport = {
  server: {
    status: string;
    host: string;
    home: string;
    gitVersion: string;
  };
  clients: {
    codex: ClientDiag;
    antigravity: ClientDiag;
    claude?: ClientDiag;
  };
};

function StatusBadge({ status }: { status: ClientDiag["status"] }) {
  if (status === "ok") {
    return (
      <span className="docStatus ok">
        <CheckCircle2 />
        已就绪
      </span>
    );
  }
  if (status === "quota") {
    return (
      <span className="docStatus warn">
        <AlertTriangle />
        额度已用尽
      </span>
    );
  }
  if (status === "auth" || status === "timeout") {
    return (
      <span className="docStatus warn">
        <AlertTriangle />
        {status === "auth" ? "未登录" : "自检超时"}
      </span>
    );
  }
  return (
    <span className="docStatus bad">
      <XCircle />
      {status === "missing" ? "未安装" : "连接异常"}
    </span>
  );
}

export function DoctorModal({
  report,
  loading,
  refresh,
  notify,
  close,
}: {
  report: DoctorReport | null;
  loading: boolean;
  refresh: () => void;
  notify: (msg: string) => void;
  close: () => void;
}) {
  const copySummary = async () => {
    if (!report) return;
    const text = [
      `Continuous 研序 系统自检摘要`,
      `本地服务：${report.server.host} (${report.server.gitVersion || "git"})`,
      `Codex：${report.clients.codex.status} · ${report.clients.codex.version || "未安装"} · ${report.clients.codex.detail}`,
      `Antigravity：${report.clients.antigravity.status} · ${report.clients.antigravity.version || "未安装"} · ${report.clients.antigravity.detail}`,
      report.clients.claude
        ? `Claude Code：${report.clients.claude.status} · ${report.clients.claude.version || "未安装"} · ${report.clients.claude.detail}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      notify("已复制系统自检摘要");
    } catch {
      notify("复制失败，请手动选中复制");
    }
  };

  if (!report && loading) {
    return (
      <div className="doctorLoading">
        <RefreshCw className="spin" />
        <p>正在检测 Codex 与 Antigravity 的安装、登录与协议兼容性…</p>
      </div>
    );
  }

  const codex = report?.clients?.codex;
  const agy = report?.clients?.antigravity;
  const claude = report?.clients?.claude;
  const codexQuota = formatQuotaSummary(codex?.quota);

  return (
    <div className="doctorModal">
      {report && (
        <div className="doctorServer">
          <Server />
          <div>
            <b>本地工作台服务 · 正常运行</b>
            <small>
              监听 {report.server.host}（仅本机）· {report.server.gitVersion || "Git 已就绪"}
            </small>
          </div>
          <span className="docStatus ok">
            <CheckCircle2 />
            在线
          </span>
        </div>
      )}

      <div className="doctorCards">
        {[
          {
            title: "Codex 客户端",
            data: codex,
            usageUrl: "https://chatgpt.com/settings/usage",
          },
          {
            title: "Antigravity 客户端",
            data: agy,
            usageUrl: "",
          },
          ...(claude
            ? [
                {
                  title: "Claude Code 客户端",
                  data: claude,
                  usageUrl: "https://claude.ai/settings/usage",
                },
              ]
            : []),
        ].map(({ title, data, usageUrl }) => (
          <div className="doctorCard" key={title}>
            <div className="doctorCardHead">
              <SquareTerminal />
              <b>{title}</b>
              <div className="grow" />
              {data && <StatusBadge status={data.status} />}
            </div>
            {data ? (
              <dl className="doctorMeta">
                <div>
                  <dt>安装状态</dt>
                  <dd>{data.installed ? "已安装" : "未找到可执行文件"}</dd>
                </div>
                <div>
                  <dt>客户端版本</dt>
                  <dd>{data.version || "—"}</dd>
                </div>
                <div>
                  <dt>登录与套餐</dt>
                  <dd>
                    {data.loggedIn
                      ? `已登录${data.plan ? `（${data.plan.toUpperCase()}）` : ""}`
                      : "未登录"}
                  </dd>
                </div>
                <div>
                  <dt>协议与模型</dt>
                  <dd>
                    {data.compatible
                      ? `协议兼容 · 已发现 ${data.modelCount} 个模型`
                      : "协议握手未通过"}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="muted">等待自检结果…</p>
            )}
            {data?.provider === "codex" && codexQuota && (
              <div
                className={
                  "doctorQuota " + (codexQuota.blocked ? "blocked" : "ok")
                }
              >
                <b>{codexQuota.headline}</b>
                {codexQuota.detail && <small>{codexQuota.detail}</small>}
              </div>
            )}
            {data?.detail && <p className="doctorNote">{data.detail}</p>}
            {data?.path && (
              <code className="doctorPath" title={data.path}>
                {data.path}
              </code>
            )}
            {usageUrl && (
              <a
                className="doctorLink"
                href={usageUrl}
                target="_blank"
                rel="noreferrer"
              >
                查看账号用量与配额
                <ExternalLink />
              </a>
            )}
          </div>
        ))}
      </div>

      <div className="actions">
        <button type="button" className="light" onClick={copySummary} disabled={!report}>
          <Copy />
          复制诊断摘要
        </button>
        <div className="grow" />
        <button
          type="button"
          className="light"
          disabled={loading}
          onClick={refresh}
        >
          <RefreshCw className={loading ? "spin" : ""} />
          {loading ? "正在体检…" : "重新自检"}
        </button>
        <button type="button" className="solid" onClick={close}>
          完成
        </button>
      </div>
    </div>
  );
}
