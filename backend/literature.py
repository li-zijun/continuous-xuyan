"""Explicit public bibliographic lookup. No model or project text is sent."""

import hashlib
import re

import httpx

from .agents import env_for_cli
from .storage import clean


def records(items):
    out = []
    seen = set()
    for item in items:
        doi = str(item.get("DOI", "")).strip()
        if (
            not re.fullmatch(r"10\.\d{4,9}/[-._;()/:A-Z0-9]+", doi, re.I)
            or doi.lower() in seen
        ):
            continue
        title = clean((item.get("title") or [""])[0]).strip()
        if not title:
            continue
        names = ", ".join(
            " ".join(str(author.get(v, "")) for v in ("given", "family")).strip()
            or str(author.get("name", ""))
            for author in (item.get("author") or [])[:6]
        )
        if len(item.get("author", [])) > 6:
            names += ", et al."
        year = str(((item.get("published") or {}).get("date-parts") or [[""]])[0][0])
        venue = clean((item.get("container-title") or [""])[0])
        text = f"# {title}\n\n{clean(names)}\n\n{venue} · {year}\n\nhttps://doi.org/{doi}\n\n来源为 Crossref 书目记录。全文与引用支持程度待核对。\n"
        out.append(
            {
                "title": title,
                "summary": f"{year} · {venue}",
                "text": text,
                "path": "literature/"
                + hashlib.sha256(doi.lower().encode()).hexdigest()[:12]
                + ".md",
                "doi": doi,
            }
        )
        seen.add(doi.lower())
    return out


async def lookup(query):
    query = query.strip()
    if not 2 <= len(query) <= 240 or clean(query) != query:
        raise ValueError("请输入 2 到 240 字的公开检索词")
    proxy = env_for_cli().get("HTTPS_PROXY")
    try:
        async with httpx.AsyncClient(
            trust_env=False, proxy=proxy, timeout=15
        ) as client:
            r = await client.get(
                "https://api.crossref.org/works",
                params={
                    "query.bibliographic": query,
                    "rows": 6,
                    "select": "title,DOI,author,published,container-title",
                },
                headers={"User-Agent": "AutoResearch-Local/1.0 (bibliography)"},
            )
            r.raise_for_status()
            return records(r.json()["message"]["items"])
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as exc:
        raise ValueError("Crossref 暂不可用，请检查网络或稍后手动重试。") from exc
