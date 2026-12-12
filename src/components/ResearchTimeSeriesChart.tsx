"use client";
import { englishUnit } from "@/i18n/presentation";
import { englishText } from "@/i18n/reviewedText";
import { LocalizedContent } from "@/i18n/LocalizedContent";
import { useLocale } from "@/i18n/LocaleProvider";
import { localeNumber } from "@/i18n/config";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
// Shared research time-series chart: explicit axes, round ticks, gridlines, unit titles, optional zero line,
// confidence bands, point markers, multiple series and an accessible title. Optional point interaction
// uses local presentation state only and remains compatible with SSR-based validators.

// --- Pure axis helpers: "nice" numeric ticks and collision-free calendar ticks -----------------------------

/** Round a raw step to 1, 2, 2.5 or 5 × 10^k. */
function niceStep(rawStep: number): number {
  const exponent = Math.floor(Math.log10(rawStep));
  const fraction = rawStep / 10 ** exponent;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * 10 ** exponent;
}

/** 4–6 evenly spaced round ticks covering [min, max]; the returned domain is the outer tick range. */
export function niceTicks(min: number, max: number, target = 5): { ticks: number[]; domain: [number, number]; step: number } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { ticks: [0, 1], domain: [0, 1], step: 1 };
  if (min === max) {
    const pad = Math.abs(min) > 0 ? Math.abs(min) * 0.1 : 1;
    min -= pad;
    max += pad;
  }
  const step = niceStep((max - min) / Math.max(1, target - 1));
  const lower = Math.floor(min / step) * step;
  const upper = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = lower; value <= upper + step / 2; value += step) ticks.push(Number(value.toFixed(10)));
  return { ticks, domain: [lower, upper], step };
}

/** Fixed decimals for a tick step so labels are consistent (0.25 → 2, 0.5 → 1, 2.5 → 1, 5 → 0). */
export function tickDecimals(step: number): number {
  const exponent = Math.floor(Math.log10(step));
  const mantissa = Math.round((step / 10 ** exponent) * 10) / 10;
  return Math.max(0, -exponent + (mantissa === 2.5 ? 1 : 0));
}

export const monthIndex = (period: string) => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1;
export const indexToPeriod = (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;

/**
 * Calendar ticks for a monthly axis: January of every n-th year (n from 1, 2, 5, 10) or, for spans under
 * about two years, every 3 or 6 months, choosing the densest interval that keeps at most `maxLabels` labels.
 */
export function monthTicks(first: number, last: number, maxLabels = 8): { value: number; label: string }[] {
  const span = last - first;
  if (span < 24) {
    for (const step of [1, 3, 6, 12]) {
      const ticks: number[] = [];
      for (let value = Math.ceil(first / step) * step; value <= last; value += step) ticks.push(value);
      if (ticks.length <= maxLabels) return ticks.map((value) => ({ value, label: indexToPeriod(value) }));
    }
  }
  for (const years of [1, 2, 5, 10, 20]) {
    const ticks: number[] = [];
    const firstYear = Math.ceil(first / 12);
    for (let year = Math.ceil(firstYear / years) * years; year * 12 <= last; year += years) ticks.push(year * 12);
    if (ticks.length <= maxLabels && ticks.length > 0) return ticks.map((value) => ({ value, label: String(value / 12) }));
  }
  return [{ value: first, label: indexToPeriod(first) }, { value: last, label: indexToPeriod(last) }];
}

export interface ChartPoint { x: number | string; y: number | null; detail?: string; unit?: string; source?: string; sourceUrl?: string; status?: string; breakBefore?: boolean }
export interface ChartBandPoint { x: number | string; lower: number; upper: number }
export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  points: ChartPoint[];
  /** SVG dash pattern; use line style (not only colour) to separate series. */
  dash?: string;
  width?: number; // 0 = points only (no connecting line), e.g. values that must not form a trend
  markers?: boolean;
  band?: ChartBandPoint[];
  bandOpacity?: number;
}

interface Props {
  interactive?: boolean;
  /** One series per country with a shared unit. Inspection never changes the reference period. */
  compareCountries?: boolean;
  comparisonPeriod?: string;
  /** A workbench can share its existing selection with this chart. */
  pointSelection?: { id: string; select: (id: string) => void };
  periodControls?: boolean;
  detailTable?: boolean;
  title: string;
  description?: string;
  series: ChartSeries[];
  xKind: "month" | "quarter" | "number";
  xLabel?: string;
  yLabel: string;
  /** Draw a y = 0 reference line (auto: when 0 lies inside the data range). */
  zeroLine?: boolean | "auto";
  zeroDash?: string;
  includeZero?: boolean;
  xTickValues?: number[];
  latestMarker?: boolean;
  height?: number;
  legend?: boolean;
  formatX?: (value: number) => string;
  formatY?: (value: number) => string;
  className?: string;
  /** "group" when the interactive points must be reachable without nesting controls inside an image (axe nested-interactive). */
  containerRole?: "img" | "group";
}

const WIDTH = 760;
const MARGIN = { top: 34, right: 22, bottom: 50, left: 66 };

export function ResearchTimeSeriesChart(props: Props) {
  const scope = props.compareCountries ? `${props.title}:${props.comparisonPeriod}:${props.series.map(s => s.id).join(",")}` : undefined;
  return props.interactive ? <InteractiveResearchTimeSeriesChart key={scope} {...props} /> : <RenderedResearchTimeSeriesChart {...props} />;
}

function InteractiveResearchTimeSeriesChart(props: Props) {
  const locale = useLocale(), en = locale === "en";
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(WIDTH);
  useEffect(() => {
    if (!props.compareCountries || !container.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.floor(entry.contentRect.width))));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [props.compareCountries]);
  const [inspectedPoint, inspectPoint] = useState<string | null>(null);
  const activePoint = props.pointSelection?.id ?? inspectedPoint;
  const setActivePoint = props.pointSelection?.select ?? inspectPoint;
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const periods = [...new Set(props.series.flatMap(s => s.points.map(p => p.x)))].sort((a,b) => String(a).localeCompare(String(b), undefined, {numeric:true}));
  const ordinal = (x: number | string) => props.xKind === "month" ? monthIndex(String(x)) : props.xKind === "quarter" ? Number(String(x).slice(0,4))*4+Number(String(x).slice(-1))-1 : Number(x);
  const within = (x: number | string) => (!from || ordinal(x) >= ordinal(from)) && (!to || ordinal(x) <= ordinal(to));
  const series = props.series.map(s => ({ ...s, markers: true, points: s.points.filter(p => within(p.x)), band: s.band?.filter(p => within(p.x)) }));
  // Visibility belongs to the figure only. Keep the full set for scales, export and sample selection.
  const [hidden, setHidden] = useState<string[]>([]);
  const [split, setSplit] = useState(false);
  const visible = series.filter(s => !hidden.includes(s.id));
  const separate = split && visible.length > 1;
  const columns = separate ? Math.min(visible.length, width >= 980 ? 3 : width >= 620 ? 2 : 1) : 1;
  const panelWidth = Math.floor((width - (columns - 1) * 16) / columns);
  const selection = visible.some(s => s.points.some(p => `${s.id}:${p.x}` === activePoint && p.y !== null)) ? activePoint : null;
  return <LocalizedContent>{<div ref={container} data-interactive-series className="min-w-0 max-w-full">
    {props.periodControls!==false && periods.length > 12 ? <fieldset className="mb-3 flex flex-wrap gap-3 text-xs"><legend className="font-semibold">{en ? "Chart period" : "图表时期"}</legend>{[[from,setFrom,en ? "From" : "起始"],[to,setTo,en ? "To" : "结束"]].map(([value,set,label]) => <label key={label as string}>{label as string}<select className="field-control ml-2" value={value as string} onChange={e => (set as (v:string)=>void)(e.target.value)}><option value="">{en ? "All" : "全部"}</option>{periods.map(p => <option key={p} value={p}>{p}</option>)}</select></label>)}</fieldset> : null}
    {!props.pointSelection && !props.compareCountries && <label className="mb-3 block text-xs font-semibold">{en ? "Inspect a value" : "查看数值点"}<select className="field-control mt-2 min-w-0 max-w-full" value={selection ?? ""} onChange={e => setActivePoint(e.target.value)}><option value="">{en ? "Choose a period and series" : "选择时期与序列"}</option>{series.map(s => <optgroup key={s.id} label={s.label}>{s.points.filter(p=>p.y !== null).map(p=><option key={p.x} value={`${s.id}:${p.x}`}>{s.label} · {p.x}</option>)}</optgroup>)}</select></label>}
    {props.compareCountries && series.length > 1 && <div className="mb-3 flex flex-wrap items-start gap-x-5 text-sm" data-chart-options>
      <button type="button" className="min-h-10 font-semibold text-[var(--accent)]" aria-pressed={split}
        onClick={() => setSplit(!split)}>{split ? (en ? "Overlay countries" : "合并曲线") : (en ? "Separate charts · same scale" : "分国小图 · 统一刻度")}</button>
      <details className="min-w-0 flex-1 basis-44">
        <summary className="cursor-pointer py-2">{en ? "Visible countries" : "显示国家"} · {visible.length}/{series.length}</summary>
        <p className="text-[var(--muted)]">{en ? "Keep at least one visible. The sample and downloads stay unchanged." : "至少显示一国。隐藏曲线不改变计算样本和下载。"}</p>
        <div className="flex flex-wrap gap-x-4">{series.map(s => <label key={s.id} className="inline-flex min-h-10 items-center gap-2">
          <input type="checkbox" aria-label={(en ? "Show on chart · " : "图上显示 · ") + s.label} checked={!hidden.includes(s.id)} disabled={visible.length === 1 && visible[0].id === s.id}
            onChange={event => setHidden(event.target.checked ? hidden.filter(id => id !== s.id) : [...hidden, s.id])} />
          {s.label}
        </label>)}</div>
        {!!hidden.length && <button className="min-h-10 underline" type="button" onClick={() => setHidden([])}>{en ? "Show all" : "全部显示"}</button>}
      </details>
    </div>}
    <RenderedResearchTimeSeriesChart {...props} series={visible} domainSeries={series} separate={separate} columns={columns}
      width={props.compareCountries ? panelWidth : WIDTH} containerRole="group" activePoint={selection} setActivePoint={setActivePoint} />
    <p className="sr-only">{en ? "Tab and arrow keys move between points; gaps and breaks are not joined." : "可用 Tab 与方向键逐点查看；缺失与断点不连线。"}</p>
    {props.detailTable!==false?<details className="mt-3 min-w-0 max-w-full text-xs" data-chart-table><summary className="cursor-pointer font-semibold">{en ? "Exact values and sources" : "精确数值与来源"}</summary><div className="data-table-viewport mt-2" tabIndex={0} role="region" aria-label={en ? "Chart values (scrollable)" : "图表数值（可滚动）"}><table data-chart-observations className="research-data-table w-full min-w-[480px] text-left"><caption className="text-left">{props.title}</caption><thead><tr>{(en ? ["Series","Period","Value","Unit","Status / definition","Source"] : ["序列","时期","数值","单位","状态／定义","来源"]).map(h => <th scope="col" className="p-2" key={h}>{h}</th>)}</tr></thead><tbody>{series.flatMap(s => s.points.map((p,i) => <tr key={`${s.id}:${i}`}><th scope="row" className="p-2 font-normal">{s.label}</th><td className="p-2">{p.x}</td><td className="p-2 metric-number">{p.y === null ? "—" : p.y.toLocaleString(locale,{maximumFractionDigits:20})}</td><td className="p-2">{en ? englishUnit(p.unit ?? props.yLabel) : p.unit ?? props.yLabel}</td><td className="p-2">{en ? englishText(p.status ?? p.detail ?? (p.y === null ? "Missing value" : "Status not recorded")) : p.status ?? p.detail ?? (p.y === null ? "缺失值" : "未记录状态")}</td><td className="p-2">{p.sourceUrl ? <a className="underline text-[var(--accent)]" href={p.sourceUrl}><span lang={en && /[㐀-鿿]/u.test(p.source ?? "") ? "zh-CN" : undefined} data-original-language={en && /[㐀-鿿]/u.test(p.source ?? "") ? "zh-CN" : undefined}>{p.source ?? p.sourceUrl}</span></a> : <span lang={en && /[㐀-鿿]/u.test(p.source ?? "") ? "zh-CN" : undefined} data-original-language={en && /[㐀-鿿]/u.test(p.source ?? "") ? "zh-CN" : undefined}>{p.source ?? "—"}</span>}</td></tr>))}</tbody></table></div></details>:null}
  </div>}</LocalizedContent>;
}

function calendarLabel(value: number, kind: Props["xKind"]) {
  if (kind === "month") return indexToPeriod(value);
  if (kind === "quarter") return `${Math.floor(value / 4)}-Q${value % 4 + 1}`;
  return String(value);
}

// Always show both ends. Calendar steps stay integral, even in a two-year window.
function comparisonTicks(first: number, last: number, plotWidth: number, kind: Props["xKind"]) {
  const spacing = kind === "number" ? 52 : 80;
  const span = last - first;
  let intervals = Math.min(span, 8, Math.max(1, Math.floor(plotWidth / spacing)));
  // Rounding can leave a pair just one month apart in a long, narrow plot.
  while (intervals > 1 && Math.floor(span / intervals) * plotWidth / span < spacing - 14) intervals--;
  return Array.from({ length: intervals + 1 }, (_, index) => {
    const value = first + Math.round(index * (last - first) / Math.max(1, intervals));
    return { value, label: calendarLabel(value, kind) };
  });
}

interface ComparisonPlotProps {
  separate: boolean;
  columns: number;
  series: ChartSeries[];
  axes: ReactNode;
  lines: ReactNode[];
  markers: ReactNode[];
  width: number;
  height: number;
  margin: typeof MARGIN;
  titleId: string;
  yLabel: string;
  xKind: Props["xKind"];
  xMin: number;
  xMax: number;
  sx: (value: number) => number;
  sy: (value: number) => number;
  toX: (value: ChartPoint["x"]) => number;
  selected: string | null;
  reference?: string;
  fmtValue: (value: number) => string;
  showZero: boolean;
}

// Reuse the static SVG layers while the user moves across the plot. A single
// calendar coordinate drives every readout, including explicit gaps.
function ComparisonPlot({ series, separate, columns, axes, lines, markers, width, height, margin, titleId,
  yLabel, xKind, xMin, xMax, sx, sy, toX, selected, reference, fmtValue, showZero }: ComparisonPlotProps) {
  const en = useLocale() === "en";
  const [pinned, pin] = useState<string[]>([]);
  const [preview, highlight] = useState<string | null>(null);
  const [cursor, inspect] = useState<number | null>(null);
  const focused = pinned.filter(id => series.some(s => s.id === id));
  const active = (id: string) => focused.includes(id) || preview === id;
  const dimmed = (id: string) => !separate && (focused.length > 0 || !!preview) && !active(id);
  // Only label observed endpoints. Stack close labels and use a dotted guide, never a data segment.
  const ends = series.flatMap(s => {
    if (separate || !focused.includes(s.id)) return [];
    const last = [...s.points].reverse().find(p => p.y !== null && Number.isFinite(p.y));
    return last?.y == null ? [] : [{ s, x: sx(toX(last.x)), y: sy(last.y) }];
  }).sort((a,b) => a.y - b.y);
  const labels = ends.map(({s,x,y}, i) => {
    const minY = Math.max(margin.top + i * 19, ...ends.slice(0, i).map((prior, j) => prior.y + (i - j) * 19));
    const top = Math.min(Math.max(y, minY), height - margin.bottom - (ends.length - 1 - i) * 19);
    const left = width - margin.right + 7;
    return <g key={s.id} aria-hidden="true" pointerEvents="none" data-end-label={s.id}>
      <line x1={x} y1={y} x2={left - 2} y2={top} stroke={s.color} strokeDasharray="1 3" />
      <text x={left} y={top + 4} fontSize={12} fontWeight={600} fill="var(--foreground)">{s.label}</text>
    </g>;
  });
  const [selectedId, selectedDate] = selected?.split(":") ?? [];
  const initial = reference ? toX(reference) : NaN;
  const date = cursor ?? (selectedDate ? toX(selectedDate) : initial >= xMin && initial <= xMax ? initial : xMax);
  const period = calendarLabel(date, xKind);
  const rows = series.map(s => ({ series: s, point: s.points.find(p => toX(p.x) === date) }));
  const sources = [...new Set(rows.map(({ point }) => point?.source).filter(Boolean))];
  const selectedRow = rows.find(row => row.series.id === selectedId && String(row.point?.x) === selectedDate);
  const readPointer = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * width / bounds.width;
    const relative = (x - margin.left) / (width - margin.left - margin.right);
    inspect(Math.round(xMin + Math.max(0, Math.min(1, relative)) * (xMax - xMin)));
  };
  return <>
    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
      <span className="break-words font-semibold" data-axis-title="y">{yLabel}</span>
      {showZero && <span className="inline-flex items-center gap-1">
        <svg width="24" height="8" aria-hidden="true"><line x1="0" x2="24" y1="4" y2="4" stroke="currentColor" strokeDasharray="5 4" /></svg>
        {en ? "Zero line" : "零值参考线"}
      </span>}
    </div>
    <div className="grid gap-4" style={{gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`}}>
      {(separate ? series : [null]).map(country => <div key={country?.id ?? "overlay"} className="min-w-0">
        {country && <p id={`${titleId}-${country.id}`} className="text-sm font-semibold">{country.label} · {period}</p>}
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full cursor-crosshair touch-pan-y"
          role="group" aria-labelledby={country ? `${titleId}-${country.id}` : `${titleId}-title`} data-chart="research-time-series"
          onPointerMove={readPointer} onPointerDown={readPointer} onFocusCapture={() => inspect(null)}
          onClickCapture={e => { if (e.target instanceof SVGCircleElement) inspect(null); }}>
          {axes}
          {series.map((s, index) => (!country || s === country) && (
            <g key={s.id} data-chart-series={s.id} opacity={dimmed(s.id) ? 0.18 : 1}
              strokeWidth={active(s.id) ? 3.5 : s.width ?? 2}>
              {lines[index]}
              {markers[index]}
            </g>
          ))}
          <g data-chart-cursor={period} pointerEvents="none" aria-hidden="true">
            <line x1={sx(date)} x2={sx(date)} y1={margin.top} y2={height - margin.bottom} stroke="var(--muted)" strokeDasharray="3 3" />
            {rows.map(({ series: s, point }) => (!country || country === s) && point && point.y !== null && Number.isFinite(point.y) &&
              <circle key={s.id} cx={sx(date)} cy={sy(point.y)} r={active(s.id) ? 5 : 4} fill={s.color}
                stroke="var(--paper)" strokeWidth="1.5" opacity={dimmed(s.id) ? 0.25 : 1} />)}
          </g>
          {labels}
        </svg>
      </div>)}
    </div>
    <figcaption className="mt-1 min-w-0 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label className="inline-flex items-center gap-2 font-semibold">{en ? "Inspect date" : "查看时期"}
          <select className="min-h-9 rounded border border-[var(--line)] bg-[var(--paper)] px-2 tabular-nums"
            value={period} onChange={event => inspect(toX(event.target.value))}>
            {Array.from({ length: xMax - xMin + 1 }, (_, i) => <option key={i}>{calendarLabel(xMin + i, xKind)}</option>)}
          </select>
        </label>
        <span className="text-[var(--muted)]">
          {en ? "Hover or tap the chart for values." : "悬停或轻触图表查看数值。"}
          {series.length > 1 && !separate && (en ? " Highlight up to three countries. Select again to clear." : "最多突出显示三国，再次选择可取消。")}
        </span>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <span className="sr-only" data-chart-period>{period} · {yLabel}</span>
        <div data-chart-legend className="mt-2 grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5rem),1fr))]">
          {rows.map(({ series: s, point }) => {
            const value = point?.y;
            const missing = value == null || !Number.isFinite(value);
            const content = <>
              <span className="flex min-w-0 items-center gap-1.5">
                <svg width="18" height="10" aria-hidden="true" className="shrink-0">
                  <line x1="0" x2="18" y1="5" y2="5" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} />
                  <circle cx="9" cy="5" r="3" fill={s.color} />
                </svg>
                {s.label}
              </span>
              <span id={`${titleId}-value-${s.id}`} className="text-sm font-semibold tabular-nums [overflow-wrap:anywhere]" data-chart-value={s.id}>
                {missing ? <>{'—'}<span className="sr-only">{en ? "Missing" : "缺失"}</span></> : fmtValue(value)}
              </span>
            </>;
            if (series.length === 1 || separate) return <div key={s.id} className="flex items-center gap-3">{content}</div>;
            return <button key={s.id} type="button" aria-label={s.label} aria-describedby={`${titleId}-value-${s.id}`} aria-pressed={focused.includes(s.id)} disabled={focused.length >= 3 && !focused.includes(s.id)}
              className={`flex min-h-11 min-w-0 cursor-pointer flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded border px-2 py-1 text-left ${active(s.id) ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)]"}`}
              onPointerEnter={e => { if (e.pointerType === "mouse" && !e.currentTarget.disabled) highlight(s.id); }}
              onPointerLeave={() => highlight(null)} onFocus={() => highlight(s.id)} onBlur={() => highlight(null)}
              onClick={() => { highlight(null); pin(focused.includes(s.id) ? focused.filter(id => id !== s.id) : [...focused, s.id]); }}
              onKeyDown={e => { if (e.key === "Escape") { pin([]); highlight(null); } }}>
              {content}
            </button>;
          })}
        </div>
        {sources.length > 0 && <p className="mt-2 break-words leading-5 text-[var(--muted)]">
          {en ? "Source" : "来源"} · {sources.join(" · ")}
        </p>}
        {selectedRow?.point?.status && <p className="break-words leading-5 text-[var(--muted)]">
          {selectedRow.series.label} · {en ? englishText(selectedRow.point.status) : selectedRow.point.status}
        </p>}
      </div>
    </figcaption>
  </>;
}

// Non-interactive research charts remain stateless, including frozen-output SSR validation.
function RenderedResearchTimeSeriesChart({ title, description, series, domainSeries = series, separate = false, columns = 1, xKind, xLabel, yLabel, zeroLine = "auto", zeroDash = "5 4", includeZero = false, xTickValues, latestMarker = false, height = 300, legend = true, formatX, formatY, className, containerRole = "img", interactive = false, pointSelection, activePoint = null, setActivePoint = () => {}, compareCountries = false, comparisonPeriod, width = WIDTH }: Props & { domainSeries?: ChartSeries[]; separate?: boolean; columns?: number; width?: number; activePoint?: string | null; setActivePoint?: (value: string) => void }) {
  const locale = useLocale();
  const toX = (value: number | string) => xKind === "month" ? monthIndex(String(value)) : xKind === "quarter" ? Number(String(value).slice(0,4))*4+Number(String(value).slice(-1))-1 : Number(value);
  const allX = domainSeries.flatMap((s) => s.points.map((p) => toX(p.x)));
  const allY = domainSeries.flatMap((s) => [...s.points.flatMap((p) => (p.y === null || !Number.isFinite(p.y) ? [] : [p.y])), ...(s.band ?? []).flatMap((b) => [b.lower, b.upper])]);
  if (!allX.length || !allY.length) return <LocalizedContent>{<p className="text-sm text-[var(--muted)]">没有可绘制的观测值（缺失值不会显示为 0）。</p>}</LocalizedContent>;
  const xMin = Math.min(...allX), xMax = Math.max(...allX);
  const yMinRaw = Math.min(...allY, ...(includeZero ? [0] : [])), yMaxRaw = Math.max(...allY, ...(includeZero ? [0] : []));
  const { ticks: yTicks, domain: [yLow, yHigh], step } = niceTicks(yMinRaw, yMaxRaw, 5);
  const decimals = tickDecimals(step);
  // Locale affects display only, never chart coordinates or numerical inference.
  const signed = (value: number, options: Intl.NumberFormatOptions) => localeNumber(value, locale, options);
  const fmtY = formatY ?? ((value: number) => signed(value, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  // Observed values keep their own precision (tick rounding would show 5.75 as "6").
  const fmtValue = interactive ? (value: number) => signed(value, { maximumFractionDigits: 20 }) : formatY ?? ((value: number) => signed(value, { maximumFractionDigits: Math.max(3, decimals) }));
  const dateMargin = xKind === "number" ? 22 : 34;
  const margin = compareCountries ? {
    top: 12, bottom: xLabel ? 44 : 28,
    left: Math.max(dateMargin, ...yTicks.map(tick => fmtY(tick).length * 8 + 14)),
    right: separate || domainSeries.length === 1 ? dateMargin : Math.max(dateMargin, locale === "en" ? 74 : 62),
  } : MARGIN;
  const plotW = width - margin.left - margin.right, plotH = height - margin.top - margin.bottom;
  const sx = (value: number) => margin.left + (xMax === xMin ? plotW / 2 : ((value - xMin) / (xMax - xMin)) * plotW);
  const sy = (value: number) => margin.top + (1 - (value - yLow) / (yHigh - yLow)) * plotH;
  const xTicks = compareCountries ? comparisonTicks(xMin, xMax, plotW, xKind) : xKind === "month"
    ? monthTicks(xMin, xMax, 8)
    : (xTickValues ?? niceTicks(xMin, xMax, 6).ticks.filter((v) => v >= xMin && v <= xMax)).map((value) => ({ value, label: formatX ? formatX(value) : String(value) }));
  const showZero = zeroLine === true || (zeroLine === "auto" && yLow < 0 && yHigh > 0);
  const titleId = `chart-${domainSeries.map((s) => s.id).join("-")}-${title.length}`.replace(/[^A-Za-z0-9-]/g, "");
  const segments = (points: ChartPoint[]) => {
    let previous: number | null = null;
    const out: ChartPoint[][] = [];
    let current: ChartPoint[] = [];
    for (const point of points) {
      const x = toX(point.x);
      if (interactive && (point.breakBefore || (previous !== null && x - previous > 1))) { if (current.length) out.push(current); current = []; }
      previous = x;
      if (point.y === null || !Number.isFinite(point.y)) { if (current.length) out.push(current); current = []; } else current.push(point);
    }
    if (current.length) out.push(current);
    return out;
  };
  const latest = latestMarker && series[0] ? [...series[0].points].reverse().find((p) => p.y !== null) : undefined;
  const axes = <>
    {!compareCountries && <title id={`${titleId}-title`}>{title}</title>}
    {description ? <desc>{description}</desc> : null}
    {!compareCountries && <text x={margin.left} y={16} fontSize="12" fontWeight="600" fill="var(--muted)" data-axis-title="y">{yLabel}</text>}
    {yTicks.map((tick) => (
      <g key={`y${tick}`} data-tick="y">
        <line x1={margin.left} x2={width - margin.right} y1={sy(tick)} y2={sy(tick)} stroke="var(--line)" strokeWidth="1" />
        <line x1={margin.left - 5} x2={margin.left} y1={sy(tick)} y2={sy(tick)} stroke="var(--muted)" strokeWidth="1" />
        <text x={margin.left - 8} y={sy(tick) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">{fmtY(tick)}</text>
      </g>
    ))}
    <line x1={margin.left} x2={margin.left} y1={margin.top} y2={margin.top + plotH} stroke="var(--muted)" strokeWidth="1" data-axis="y" />
    <line x1={margin.left} x2={width - margin.right} y1={margin.top + plotH} y2={margin.top + plotH} stroke="var(--muted)" strokeWidth="1" data-axis="x" />
    {xTicks.map((tick) => (
      <g key={`x${tick.value}`} data-tick="x">
        <line x1={sx(tick.value)} x2={sx(tick.value)} y1={margin.top + plotH} y2={margin.top + plotH + 5} stroke="var(--muted)" strokeWidth="1" />
        <text x={sx(tick.value)} y={margin.top + plotH + 19} textAnchor="middle" fontSize="12" fill="var(--muted)">{tick.label}</text>
      </g>
    ))}
    {xLabel ? <text x={margin.left + plotW / 2} y={height - 8} textAnchor="middle" fontSize="12" fill="var(--muted)" data-axis-title="x">{xLabel}</text> : null}
    {showZero ? <line x1={margin.left} x2={width - margin.right} y1={sy(0)} y2={sy(0)} stroke="var(--foreground)" strokeWidth="1.2" strokeDasharray={zeroDash} data-zero-line="true" /> : null}
    {series.map((s) => s.band?.length ? (
      <polygon key={`band-${s.id}`} fill={s.color} opacity={s.bandOpacity ?? 0.14} points={[...s.band.map((b) => `${sx(toX(b.x))},${sy(b.upper)}`), ...[...s.band].reverse().map((b) => `${sx(toX(b.x))},${sy(b.lower)}`)].join(" ")} />
    ) : null)}
  </>;
  const markerRadius = Math.max(1.6, Math.min(3.5, plotW / Math.max(1, xMax - xMin) / 3));
  const lines = series.map(s => s.width === 0 ? null : segments(s.points).map((segment, index) => (
      <polyline key={`line-${s.id}-${index}`} fill="none" stroke={s.color} strokeWidth={compareCountries ? undefined : s.width ?? 2.2} strokeDasharray={s.dash} strokeLinejoin="round" points={segment.map((p) => `${sx(toX(p.x))},${sy(p.y as number)}`).join(" ")} />
  )));
  const markers = series.map(s => !s.markers && !interactive ? null : s.points.filter(p => p.y !== null && Number.isFinite(p.y)).map(p => (
      <circle key={`m-${s.id}-${p.x}`} cx={sx(toX(p.x))} cy={sy(p.y as number)} r={pointSelection?.id === `${s.id}:${p.x}` ? 7 : compareCountries ? markerRadius : interactive ? 5 : 2.6} fill={s.color} stroke={pointSelection?.id === `${s.id}:${p.x}` ? "var(--foreground)" : undefined} strokeWidth={pointSelection?.id === `${s.id}:${p.x}` ? 2 : undefined} tabIndex={interactive ? (activePoint === `${s.id}:${p.x}` || ((separate ? !activePoint?.startsWith(s.id + ":") : !activePoint && s === series.find(s => s.points.some(p => p.y !== null))) && p === s.points.find(p => p.y !== null)) ? 0 : -1) : undefined} role={interactive ? "button" : undefined} aria-label={`${s.label} · ${p.x}: ${fmtValue(p.y as number)} ${p.unit ?? yLabel} · ${p.status ?? ""} · ${p.detail ?? ""} · ${p.source ?? ""}`} onMouseEnter={interactive && !compareCountries && !pointSelection ? () => setActivePoint(`${s.id}:${p.x}`) : undefined} onFocus={interactive ? () => setActivePoint(`${s.id}:${p.x}`) : undefined} onClick={interactive ? () => setActivePoint(`${s.id}:${p.x}`) : undefined} onKeyDown={interactive ? e => { if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) { e.preventDefault(); const points = [...e.currentTarget.ownerSVGElement!.querySelectorAll<SVGCircleElement>('circle[role="button"]')]; const index = points.indexOf(e.currentTarget); points[(index + (["ArrowLeft","ArrowUp"].includes(e.key) ? -1 : 1) + points.length) % points.length]?.focus(); } if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActivePoint(`${s.id}:${p.x}`); } } : undefined}><title>{`${s.label} · ${typeof p.x === "string" ? p.x : formatX ? formatX(p.x) : p.x}：${fmtValue(p.y as number)} ${p.detail ?? ""}`}</title></circle>
  )));
  return (
    <LocalizedContent>{<figure className={`research-chart min-w-0 ${className ?? ""}`}>
      <p id={compareCountries ? `${titleId}-title` : undefined} className="mb-2 text-sm font-semibold">{title}</p>
      {description ? <p className="mb-3 text-xs leading-6 text-[var(--muted)]">{description}</p> : null}
      {compareCountries ? <ComparisonPlot
        key={`${titleId}:${comparisonPeriod}:${xMin}:${xMax}`}
        series={series} separate={separate} columns={columns} axes={axes} lines={lines} markers={markers}
        width={width} height={height} margin={margin} titleId={titleId}
        yLabel={yLabel} xKind={xKind} xMin={xMin} xMax={xMax} sx={sx} sy={sy} toX={toX}
        selected={activePoint} reference={comparisonPeriod} fmtValue={fmtValue} showZero={showZero}
      /> : <>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${title}（图表，可横向滚动）`}>
        <svg viewBox={`0 0 ${WIDTH} ${height}`} className="h-auto w-full min-w-[520px]" role={containerRole} aria-labelledby={`${titleId}-title`} data-chart="research-time-series">
          {axes}
          {lines}
          {markers}
          {latest && series[0] ? (
            <g data-latest-marker="true">
              <circle cx={sx(toX(latest.x))} cy={sy(latest.y as number)} r="4.5" fill="var(--surface)" stroke={series[0].color} strokeWidth="2" />
              <text x={sx(toX(latest.x)) - 8} y={sy(latest.y as number) - 10} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--foreground)" stroke="var(--surface)" strokeWidth="4" paintOrder="stroke">{`${typeof latest.x === "string" ? latest.x : formatX ? formatX(latest.x) : latest.x}：${fmtValue(latest.y as number)}`}</text>
            </g>
          ) : null}
        </svg>
      </div>
      {interactive ? <div className="mt-2 min-h-10 break-words text-sm" aria-live="polite">{series.flatMap(s => s.points.filter(p => `${s.id}:${p.x}` === activePoint && p.y !== null).map(p => <p key={`${s.id}:${p.x}`}>{s.label} · {String(p.x)}: {fmtValue(p.y as number)} · {p.unit ?? yLabel} · {p.status ?? ""} · {p.detail ?? ""} · {p.source ?? ""}</p>))}</div> : null}
      {legend ? (
        <figcaption className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--muted)]">
          {series.map((s) => (
            <span key={`legend-${s.id}`} className="inline-flex items-center gap-2">
              <svg width="28" height="10" aria-hidden="true">{s.width === 0 ? <circle cx="14" cy="5" r="3" fill={s.color} /> : <line x1="1" x2="27" y1="5" y2="5" stroke={s.color} style={{ strokeWidth: s.width ?? 2.2, strokeDasharray: s.dash }} />}</svg>
              <span className="text-[var(--foreground)]">{s.label}</span>
              {s.band?.length ? <span>（阴影为区间）</span> : null}
            </span>
          ))}
          {showZero ? <span className="inline-flex items-center gap-2"><svg width="28" height="10" aria-hidden="true"><line x1="1" x2="27" y1="5" y2="5" stroke="var(--foreground)" style={{ strokeWidth: 1.2, strokeDasharray: zeroDash }} /></svg>零值参考线</span> : null}
        </figcaption>
      ) : null}
      </>}
    </figure>}</LocalizedContent>
  );
}
