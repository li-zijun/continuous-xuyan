import { useCallback, useEffect, useState } from "react";
import type { LangCode } from "./i18n";

export type EffortOption = {
  id: string;
  name?: string;
  description?: string;
};

export type ModelOption = {
  id: string;
  name: string;
  default?: boolean;
  defaultEffort?: string;
  efforts?: EffortOption[];
};

export type QuotaInfo = {
  allowed: boolean;
  plan?: string;
  primaryUsed?: number | null;
  primaryWindowMin?: number | null;
  primaryResetsAt?: number | null;
  secondaryUsed?: number | null;
  secondaryWindowMin?: number | null;
  secondaryResetsAt?: number | null;
};

export type ProviderModels = {
  items: ModelOption[];
  defaultModel: string;
  quota: QuotaInfo | null;
};

type EffortMeta = {
  short: string;
  shortEn: string;
  label: string;
  desc: string;
  descEn: string;
  quotaHint: string;
  quotaHintEn: string;
};

export const EFFORT_META: Record<string, EffortMeta> = {
  "": {
    short: "默认",
    shortEn: "Default",
    label: "默认（跟随模型）",
    desc: "使用当前模型推荐的默认推理深度",
    descEn: "Uses the model's recommended default reasoning depth",
    quotaHint: "默认速率",
    quotaHintEn: "Default rate",
  },
  low: {
    short: "低",
    shortEn: "Low",
    label: "低 · Low",
    desc: "快速直答、轻量思考，适合简单问答、翻译与改写",
    descEn: "Fast responses with light thinking for quick tasks",
    quotaHint: "省额度 · 约 0.5×",
    quotaHintEn: "Light · ~0.5× quota",
  },
  medium: {
    short: "中",
    shortEn: "Medium",
    label: "中 · Medium",
    desc: "速度与深度均衡，适合日常分析、文档写作与常规编程",
    descEn: "Balanced speed and depth for everyday work",
    quotaHint: "标准消耗 · 1×",
    quotaHintEn: "Balanced · 1× quota",
  },
  high: {
    short: "高",
    shortEn: "High",
    label: "高 · High",
    desc: "更深多步推理，适合复杂排错、代码审查与架构设计",
    descEn: "Deeper reasoning for debugging and architecture",
    quotaHint: "较快消耗 · 约 1.5×",
    quotaHintEn: "Moderate · ~1.5× quota",
  },
  xhigh: {
    short: "极高",
    shortEn: "Extra High",
    label: "极高 · Extra High",
    desc: "超长深度思维链，深入排查隐蔽缺陷与复杂算法推演",
    descEn: "Extended deep chain-of-thought for hard technical problems",
    quotaHint: "消耗较快 · 约 2–3×",
    quotaHintEn: "High · ~2–3× quota",
  },
  max: {
    short: "最高",
    shortEn: "Max",
    label: "最高 · Max",
    desc: "单步上限推理深度，用于极难数学、严谨证明与棘手架构瓶颈",
    descEn: "Maximum single-turn reasoning depth for the hardest problems",
    quotaHint: "消耗快 · 约 3–4×",
    quotaHintEn: "Heavy · ~3–4× quota",
  },
  ultra: {
    short: "Ultra",
    shortEn: "Ultra",
    label: "Ultra · 深度协作",
    desc: "上限推理并自动拆解委派多步子任务，适合跨模块大型重构",
    descEn: "Max reasoning with automatic multi-step sub-task delegation",
    quotaHint: "消耗很快 · 约 4–6×",
    quotaHintEn: "Very heavy · ~4–6× quota",
  },
  persistent: {
    short: "持久",
    shortEn: "Persistent",
    label: "持久 · Persistent",
    desc: "长周期持续推进多阶段工程与反复自检，直至目标收敛",
    descEn: "Sustained long-horizon execution until complex goals converge",
    quotaHint: "持续高消耗",
    quotaHintEn: "Sustained high burn",
  },
};

export const FALLBACK_EFFORTS: Record<string, EffortOption[]> = {
  codex: ["low", "medium", "high", "xhigh", "max", "ultra", "persistent"].map(
    (id) => ({ id, name: EFFORT_META[id].label }),
  ),
  antigravity: ["low", "medium", "high", "xhigh"].map((id) => ({
    id,
    name: EFFORT_META[id].label,
  })),
  claude: ["low", "medium", "high", "xhigh", "max"].map((id) => ({
    id,
    name: EFFORT_META[id].label,
  })),
};

const isZh = (lang?: LangCode) => !lang || lang === "zh-CN" || lang === "zh-TW";

const EFFORT_SHORT_I18N: Partial<Record<LangCode, Record<string, string>>> = {
  ja: {
    "": "既定",
    low: "低",
    medium: "中",
    high: "高",
    xhigh: "極高",
    max: "最大",
    ultra: "Ultra",
    persistent: "持続",
  },
  ko: {
    "": "기본",
    low: "낮음",
    medium: "보통",
    high: "높음",
    xhigh: "매우 높음",
    max: "최대",
    ultra: "Ultra",
    persistent: "지속",
  },
  "zh-TW": {
    "": "預設",
    low: "低",
    medium: "中",
    high: "高",
    xhigh: "極高",
    max: "最高",
    ultra: "Ultra",
    persistent: "持久",
  },
};

export function effortShort(id?: string, lang?: LangCode): string {
  const key = (id || "").trim().toLowerCase();
  const localized = lang ? EFFORT_SHORT_I18N[lang]?.[key] : undefined;
  if (localized) return localized;
  const meta = EFFORT_META[key];
  if (!meta) return key.toUpperCase();
  return isZh(lang) ? meta.short : meta.shortEn;
}

export function effortLabel(id?: string, lang?: LangCode): string {
  const key = (id || "").trim().toLowerCase();
  const meta = EFFORT_META[key];
  if (!meta) return key;
  return isZh(lang) ? meta.label : meta.shortEn;
}

export function effortDesc(id?: string, fallback?: string, lang?: LangCode): string {
  const key = (id || "").trim().toLowerCase();
  const meta = EFFORT_META[key];
  if (!meta) return fallback || "按所选推理深度执行";
  return isZh(lang) ? meta.desc : meta.descEn;
}

export function effortQuotaHint(id?: string, lang?: LangCode): string {
  const key = (id || "").trim().toLowerCase();
  const meta = EFFORT_META[key];
  if (!meta) return "";
  return isZh(lang) ? meta.quotaHint : meta.quotaHintEn;
}

export function resolveModelMeta(
  catalog: ProviderModels | null | undefined,
  provider: string,
  modelId?: string,
): {
  model: ModelOption | null;
  efforts: EffortOption[];
  defaultEffort: string;
  known: boolean;
} {
  const fallback = FALLBACK_EFFORTS[provider] || FALLBACK_EFFORTS.codex;
  const fallbackDef =
    provider === "codex" ? "low" : provider === "claude" ? "medium" : "high";
  if (!catalog || !catalog.items.length) {
    return {
      model: null,
      efforts: fallback,
      defaultEffort: fallbackDef,
      known: false,
    };
  }
  const cleanId = (modelId || "").trim();
  if (cleanId) {
    const exact = catalog.items.find((x) => x.id === cleanId);
    if (!exact) {
      return {
        model: null,
        efforts: fallback,
        defaultEffort: fallbackDef,
        known: false,
      };
    }
    return {
      model: exact,
      efforts: Array.isArray(exact.efforts) ? exact.efforts : fallback,
      defaultEffort: exact.defaultEffort || "",
      known: true,
    };
  }
  const def =
    catalog.items.find((x) => x.id === catalog.defaultModel) ||
    catalog.items.find((x) => x.default) ||
    catalog.items[0];
  return {
    model: def || null,
    efforts: Array.isArray(def?.efforts) ? def.efforts : fallback,
    defaultEffort: def?.defaultEffort || fallbackDef,
    known: !!def,
  };
}

export function formatResetClock(epochSec?: number | null): string {
  if (!epochSec || epochSec < 946684800) return "";
  const d = new Date(epochSec * 1000);
  if (!Number.isFinite(d.valueOf())) return "";
  return d.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatResetTime(epochSec?: number | null): string {
  if (!epochSec || epochSec < 946684800) return "";
  const d = new Date(epochSec * 1000);
  if (!Number.isFinite(d.valueOf())) return "";
  const now = new Date();
  const hm = formatResetClock(epochSec);
  if (d.toDateString() === now.toDateString()) return "今天 " + hm;
  return (
    d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" }) +
    " " +
    hm
  );
}

function windowLabel(mins?: number | null): string {
  if (!mins) return "当前窗口";
  if (mins >= 1440 && mins % 1440 === 0) return mins / 1440 + " 天";
  if (mins >= 60 && mins % 60 === 0) return mins / 60 + " 小时";
  return mins + " 分钟";
}

export function formatQuotaSummary(quota?: QuotaInfo | null): {
  blocked: boolean;
  headline: string;
  detail: string;
  resetClock: string;
  resetAt: number | null;
} | null {
  if (!quota) return null;
  const planMap: Record<string, string> = {
    plus: "Plus",
    pro: "Pro",
    team: "Team",
    enterprise: "Enterprise",
    free: "Free",
  };
  const planTag = quota.plan
    ? planMap[quota.plan.toLowerCase()] || quota.plan
    : "";
  const pLabel = windowLabel(quota.primaryWindowMin);
  const sLabel = windowLabel(quota.secondaryWindowMin);
  const reset = formatResetTime(quota.primaryResetsAt);
  const resetClock = formatResetClock(quota.primaryResetsAt);
  const blocked = quota.allowed === false;
  if (blocked) {
    const usedText =
      quota.primaryUsed != null
        ? `${pLabel}额度已用 ${quota.primaryUsed}%`
        : "额度已用尽";
    const headline = `Codex${planTag ? `（${planTag}）` : ""}${usedText}${reset ? `，预计 ${reset} 恢复` : ""}`;
    const detailParts: string[] = [];
    if (quota.secondaryUsed != null) {
      detailParts.push(`${sLabel}已用 ${quota.secondaryUsed}%`);
    }
    detailParts.push("账号自身配额限制，可到点重试或先转给 Antigravity");
    return {
      blocked: true,
      headline,
      detail: detailParts.join(" · "),
      resetClock,
      resetAt: quota.primaryResetsAt || null,
    };
  }
  const parts: string[] = [];
  if (quota.primaryUsed != null) {
    parts.push(`${pLabel}已用 ${quota.primaryUsed}%`);
  }
  if (quota.secondaryUsed != null) {
    parts.push(`${sLabel}已用 ${quota.secondaryUsed}%`);
  }
  const headline = `Codex${planTag ? `（${planTag}）` : ""}额度正常`;
  const detail = [
    parts.join(" · "),
    reset ? `${pLabel}窗口 ${reset} 重置` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    blocked: false,
    headline,
    detail,
    resetClock,
    resetAt: quota.primaryResetsAt || null,
  };
}

const cache = new Map<string, ProviderModels>();
const inflight = new Map<string, Promise<ProviderModels>>();
const listeners = new Set<() => void>();

function notifyAll() {
  listeners.forEach((fn) => fn());
}

function normalizeResponse(raw: any): ProviderModels {
  if (Array.isArray(raw)) {
    return { items: raw, defaultModel: raw[0]?.id || "", quota: null };
  }
  const items: ModelOption[] = Array.isArray(raw?.items) ? raw.items : [];
  return {
    items,
    defaultModel:
      raw?.defaultModel ||
      items.find((x) => x.default)?.id ||
      items[0]?.id ||
      "",
    quota: raw?.quota ?? null,
  };
}

export function getCachedProviderModels(provider: string): ProviderModels | null {
  return cache.get(provider) || null;
}

export function useProviderModels(
  api: (action: string, data?: any) => Promise<any>,
  provider: string,
) {
  const [, bump] = useState(0);
  const [loading, setLoading] = useState(!cache.has(provider));
  const [error, setError] = useState("");

  useEffect(() => {
    const sub = () => bump((n) => n + 1);
    listeners.add(sub);
    return () => {
      listeners.delete(sub);
    };
  }, []);

  const load = useCallback(
    async (force = false): Promise<ProviderModels | null> => {
      if (!force && cache.has(provider)) {
        setLoading(false);
        setError("");
        return cache.get(provider)!;
      }
      setLoading(true);
      setError("");
      const key = provider + (force ? ":refresh" : "");
      let pending = inflight.get(key);
      if (!pending) {
        pending = api("models", { provider, refresh: force })
          .then((r) => {
            const parsed = normalizeResponse(r);
            cache.set(provider, parsed);
            notifyAll();
            return parsed;
          })
          .finally(() => {
            inflight.delete(key);
          });
        inflight.set(key, pending);
      }
      try {
        const res = await pending;
        setLoading(false);
        return res;
      } catch (e: any) {
        setLoading(false);
        setError(e?.message || "读取模型列表失败");
        return null;
      }
    },
    [api, provider],
  );

  useEffect(() => {
    if (!cache.has(provider)) {
      void load(false);
    } else {
      setLoading(false);
      setError("");
    }
  }, [provider, load]);

  const refresh = useCallback(() => load(true), [load]);
  return {
    data: cache.get(provider) || null,
    loading,
    error,
    refresh,
  };
}
