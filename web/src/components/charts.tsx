import { useId, useMemo, useState } from 'react';
import { faNum } from '../lib/utils';

/* ============================================================
   Area / line chart with smooth curve + gradient fill
   ============================================================ */
type Series = { key: string; label: string; color: string; values: number[] };

export function AreaChart({
  labels,
  series,
  height = 220,
  showGrid = true,
  formatValue = (v: number) => faNum(v),
}: {
  labels: string[];
  series: Series[];
  height?: number;
  showGrid?: boolean;
  formatValue?: (v: number) => string;
}) {
  const uid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);

  const W = 720;
  const H = height;
  const pad = { top: 16, right: 10, bottom: 26, left: 10 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const count = Math.max(labels.length, 2);
  const max = Math.max(1, ...series.flatMap((s) => s.values));

  const xAt = (i: number) => pad.left + (innerW * i) / (count - 1);
  const yAt = (v: number) => pad.top + innerH - (innerH * v) / max;

  function smoothPath(values: number[]) {
    if (!values.length) return '';
    const pts = values.map((v, i) => [xAt(i), yAt(v)] as const);
    if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0[0] + p1[0]) / 2;
      d += ` C ${cx} ${p0[1]}, ${cx} ${p1[1]}, ${p1[0]} ${p1[1]}`;
    }
    return d;
  }

  const gridLines = 4;
  const visibleLabels = labels.map((l, i) => ({ l, i })).filter(({ i }) =>
    labels.length <= 10 || i % Math.ceil(labels.length / 8) === 0
  );

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} role="img" aria-label="نمودار فعالیت">
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
            </linearGradient>
          ))}
        </defs>

        {showGrid && Array.from({ length: gridLines + 1 }).map((_, i) => {
          const y = pad.top + (innerH * i) / gridLines;
          return <line key={i} x1={pad.left} x2={W - pad.right} y1={y} y2={y} className="stroke-slate-200/70 dark:stroke-white/[.07]" strokeWidth="1" strokeDasharray={i === gridLines ? '0' : '3 5'} />;
        })}

        {series.map((s) => {
          const line = smoothPath(s.values);
          const area = `${line} L ${xAt(s.values.length - 1)} ${pad.top + innerH} L ${xAt(0)} ${pad.top + innerH} Z`;
          return (
            <g key={s.key}>
              <path d={area} fill={`url(#grad-${uid}-${s.key})`} />
              <path d={line} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" />
              {s.values.map((v, i) => (
                <circle
                  key={i}
                  cx={xAt(i)}
                  cy={yAt(v)}
                  r={hover === i ? 5 : 0}
                  fill={s.color}
                  className="transition-all"
                  stroke="#fff"
                  strokeWidth="2"
                />
              ))}
            </g>
          );
        })}

        {hover !== null && (
          <line x1={xAt(hover)} x2={xAt(hover)} y1={pad.top} y2={pad.top + innerH} className="stroke-slate-300 dark:stroke-white/20" strokeDasharray="3 3" />
        )}

        {visibleLabels.map(({ l, i }) => (
          <text key={i} x={xAt(i)} y={H - 7} textAnchor="middle" className="fill-slate-400 text-[10px] dark:fill-slate-500">
            {l}
          </text>
        ))}

        {labels.map((_, i) => (
          <rect
            key={i}
            x={xAt(i) - innerW / (count - 1) / 2}
            y={pad.top}
            width={innerW / (count - 1)}
            height={innerH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>

      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 min-w-[110px] rounded-xl border border-slate-200 bg-white/95 p-2 text-[11px] shadow-lg backdrop-blur dark:border-white/10 dark:bg-ink-700/95"
          style={{
            left: `${Math.min(Math.max((hover / (count - 1)) * 100, 8), 88)}%`,
            top: 4,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="mb-1 font-semibold text-slate-700 dark:text-slate-200">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="num font-semibold text-slate-700 dark:text-slate-200">{formatValue(s.values[hover] ?? 0)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   Donut chart
   ============================================================ */
export function DonutChart({
  data,
  size = 170,
  thickness = 18,
  centerLabel,
  centerValue,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" className="stroke-slate-100 dark:stroke-white/[.06]" strokeWidth={thickness} />
          {total > 0 && data.map((d, i) => {
            const len = (d.value / total) * circumference;
            const dash = `${Math.max(len - 2, 0)} ${circumference - Math.max(len - 2, 0)}`;
            const el = (
              <circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={d.color}
                strokeWidth={thickness}
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                strokeLinecap="round"
                className="transition-all duration-500"
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold text-slate-800 num dark:text-white">{centerValue ?? faNum(total)}</span>
          <span className="text-[10px] text-slate-400">{centerLabel ?? 'مجموع'}</span>
        </div>
      </div>

      <ul className="min-w-[130px] flex-1 space-y-1.5">
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
              {d.label}
            </span>
            <span className="num font-semibold text-slate-700 dark:text-slate-200">
              {faNum(d.value)}
              <span className="mr-1 text-[9px] font-normal text-slate-400">
                {total ? `${Math.round((d.value / total) * 100)}٪` : ''}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ============================================================
   Sparkline (tiny inline trend)
   ============================================================ */
export function Sparkline({ values, color = '#3563ff', height = 34, width = 90 }: { values: number[]; color?: string; height?: number; width?: number }) {
  const path = useMemo(() => {
    if (!values.length) return '';
    const max = Math.max(1, ...values);
    const step = width / Math.max(values.length - 1, 1);
    return values
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${i * step} ${height - (v / max) * (height - 4) - 2}`)
      .join(' ');
  }, [values, width, height]);

  return (
    <svg width={width} height={height} className="sparkline overflow-visible">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}

/* ============================================================
   Horizontal bar list (rankings)
   ============================================================ */
export function BarList({ items, max }: { items: { label: string; value: number; color?: string; hint?: string }[]; max?: number }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <div className="py-6 text-center text-[11px] text-slate-400">داده‌ای موجود نیست</div>;
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate text-slate-600 dark:text-slate-300">{item.label}</span>
            <span className="num shrink-0 font-semibold text-slate-700 dark:text-slate-200">
              {faNum(item.value)}
              {item.hint && <span className="mr-1 text-[9px] font-normal text-slate-400">{item.hint}</span>}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[.07]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max((item.value / top) * 100, 2)}%`, background: item.color || '#3563ff' }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ============================================================
   Hourly heat strip (peak hours)
   ============================================================ */
export function HourStrip({ values }: { values: { hour: number; total: number }[] }) {
  const map = new Map(values.map((v) => [v.hour, v.total]));
  const max = Math.max(1, ...values.map((v) => v.total));
  return (
    <div>
      <div className="flex gap-[3px]" dir="ltr">
        {Array.from({ length: 24 }).map((_, h) => {
          const v = map.get(h) || 0;
          const intensity = v / max;
          return (
            <div key={h} className="group relative flex-1">
              <div
                className="h-8 rounded-[3px] transition-all"
                style={{
                  background: intensity > 0
                    ? `rgba(53,99,255,${0.18 + intensity * 0.82})`
                    : 'rgba(148,163,184,.16)',
                }}
              />
              <div className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 text-[9px] text-white group-hover:block">
                {faNum(h)}:۰۰ · {faNum(v)}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[9px] text-slate-400" dir="ltr">
        <span>00</span><span>06</span><span>12</span><span>18</span><span>23</span>
      </div>
    </div>
  );
}
