"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { localizedRoute, type Locale } from "@/i18n/config";
import { loadFigaro, type FigaroSeries, type FigaroStore } from "@/lib/figaroResearch";

export { figaroSeriesLabel } from "@/lib/figaroResearch";

export function useFigaro(enabled = true) {
  const [store, setStore] = useState<FigaroStore | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadFigaro().then(result => {
      if (active) setStore(result);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [enabled, attempt]);
  function retry() {
    setError(false);
    setAttempt(previous => previous + 1);
  }
  return { store, error, retry };
}

export function FigaroDisclosure({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const element = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const reveal = () => {
      if (location.hash === "#" + id && element.current) element.current.open = true;
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [id]);
  return <details id={id} ref={element} onToggle={event => setOpen(event.currentTarget.open)}
    className="editorial-panel mt-5 min-w-0 scroll-mt-28 p-4">
    <summary className="cursor-pointer text-lg font-semibold">{title}</summary>
    {open && <div className="mt-4 min-w-0 space-y-3">{children}</div>}
  </details>;
}

interface FigaroLinkSelection {
  geo: string;
  series: FigaroSeries;
  industry: string;
  counterpart: string;
  year: number;
}

export function figaroHref(locale: Locale, selection: FigaroLinkSelection) {
  const { geo, series, industry, counterpart, year } = selection;
  const query = new URLSearchParams({ tab: "figaro", geo, series, industry, counterpart, year: String(year) });
  return localizedRoute("/data/", locale) + "?" + query;
}

const industryZh: Record<string, string> = {
  TOTAL: "全部行业", A: "农林渔业", "B-E": "工业（不含建筑业）", B: "采矿和采石业", C: "制造业",
  "C10-C12": "食品、饮料和烟草制品", "C13-C15": "纺织、服装、皮革及相关制品",
  C16: "木材、软木及编织制品（不含家具）", C17: "纸及纸制品", C18: "印刷及记录媒介复制",
  C19: "焦炭和精炼石油产品", C20: "化学品及化学制品", C21: "医药原料及制剂",
  C22: "橡胶与塑料制品", C23: "其他非金属矿物制品", C24: "基本金属", C25: "金属制品（不含机器设备）",
  C26: "计算机、电子和光学产品", C27: "电气设备", C28: "其他未分类机械设备",
  C29: "汽车、挂车和半挂车", C30: "其他运输设备", C31_C32: "家具及其他制造业",
  C33: "机械设备维修与安装", D35: "电力、燃气、蒸汽和空调供应", F: "建筑业", "G-U": "服务业",
  "G-I": "批发零售、运输、住宿和餐饮", J: "信息和通信", K: "金融和保险",
  M_N: "专业、科学、技术及行政支持服务",
};

export function figaroIndustryLabel(store: FigaroStore, code: string, locale: Locale) {
  const label = (locale === "zh-CN" ? industryZh[code] : undefined) ?? store.labels.nace_r2[code];
  return label ? (code === "TOTAL" ? label : code + " · " + label) : code;
}

const groups: Record<string, [string, string]> = {
  EU_EX_DE: ["其他欧盟国家（不含德国）", "Other EU countries (excluding Germany)"],
  REST_ORIGINS: ["其余非欧盟来源", "Remaining non-EU origins"],
  EU27_2020: ["欧盟27国（2020年成员口径）", "EU27 (2020 membership)"],
  NEU27_2020: ["欧盟27国以外经济体", "Non-EU27 economies"], WRL_REST: ["世界其他地区", "Rest of the world"],
  TOTAL: ["合计", "Total"], "-": ["不适用", "Not applicable"],
};

export function figaroPartnerLabel(store: FigaroStore, code: string, locale: Locale) {
  if (groups[code]) return groups[code][locale === "en" ? 1 : 0];
  if (locale === "zh-CN" && /^[A-Z]{2}$/.test(code))
    return new Intl.DisplayNames(["zh-CN"], { type: "region" }).of(code === "UK" ? "GB" : code) ?? code;
  return store.labels.counterpart[code] ?? code;
}

export function FigaroSource({ store, geo, tables, locale }: {
  store: FigaroStore; geo: string; tables: readonly string[]; locale: Locale;
}) {
  const en = locale === "en";
  const source = store.attribution;
  const ids = new Set(tables.map(table => table + ":" + geo));
  const extracts = source.extracts.filter(extract => ids.has(extract.extract));
  return <div className="mt-3 space-y-1 text-sm" data-figaro-source>
    <p>{source.disclosure[locale]}</p>
    <details><summary className="cursor-pointer">{en ? "Source queries, dates and definitions" : "来源查询、日期与定义"}</summary>
      <ul className="mt-2 space-y-1">{extracts.map(extract => <li key={extract.extract}>
        <a className="underline" href={extract.url}>{extract.extract}</a> · {en ? "Retrieved" : "提取时间"} {extract.retrieved_at}
      </li>)}</ul>
      {Array.from(new Set(tables)).map(table => store.tables[table] && <p key={table} className="my-2">
        <strong>{table}</strong> · <span lang="en">{store.tables[table].definition}</span>
      </p>)}
      <a className="underline" href="/research-data/gvc_figaro_attribution.json">{en ? "Complete source register (JSON)" : "完整来源登记（JSON）"}</a>
    </details>
  </div>;
}
