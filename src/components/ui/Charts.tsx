import React, { useMemo, useState } from 'react';

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel?: string;
  size?: number;
  emptyText?: string;
  formatValue?: (v: number) => string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  segments,
  centerValue,
  centerLabel,
  size = 152,
  emptyText = 'Chưa có dữ liệu',
  formatValue = (v) => String(v),
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const clean = useMemo(() => segments.filter((s) => s.value > 0), [segments]);
  const total = useMemo(() => clean.reduce((sum, s) => sum + s.value, 0), [clean]);

  if (total <= 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div
          className="flex items-center justify-center rounded-full border-[14px] border-slate-100 text-xs font-semibold text-slate-400"
          style={{ width: size, height: size }}
        >
          0%
        </div>
        <p className="mt-3 text-xs text-slate-400">{emptyText}</p>
      </div>
    );
  }

  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const arcs = clean.map((seg, idx) => {
    const frac = seg.value / total;
    const dash = Math.max(0, frac * circumference);
    const arc = { ...seg, idx, frac, dash, offset };
    offset += dash;
    return arc;
  });

  const active = hoverIdx !== null ? arcs[hoverIdx] : null;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc) => {
            const isHovered = hoverIdx === arc.idx;
            return (
              <circle
                key={`${arc.label}-${arc.idx}`}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${arc.dash} ${circumference}`}
                strokeDashoffset={-arc.offset}
                strokeLinecap="butt"
                className="transition-all duration-200 cursor-pointer"
                style={{ opacity: hoverIdx !== null && !isHovered ? 0.45 : 1 }}
                onMouseEnter={() => setHoverIdx(arc.idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-lg font-extrabold leading-tight text-slate-900 truncate max-w-full">
            {active ? `${Math.round(active.frac * 100)}%` : centerValue}
          </span>
          <span className="mt-0.5 text-[10px] font-semibold text-slate-500 truncate max-w-full">
            {active ? active.label : centerLabel}
          </span>
        </div>
      </div>

      <div className="w-full min-w-0 flex-1 space-y-1.5">
        {segments.map((seg, i) => {
          const arcIdx = arcs.findIndex((a) => a.label === seg.label && a.value === seg.value);
          const isHovered = hoverIdx !== null && arcIdx === hoverIdx;
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <button
              key={`${seg.label}-${i}`}
              type="button"
              onMouseEnter={() => arcIdx >= 0 && setHoverIdx(arcIdx)}
              onMouseLeave={() => setHoverIdx(null)}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition cursor-pointer ${
                isHovered ? 'bg-slate-100' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/5"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate font-medium text-slate-700">{seg.label}</span>
              </span>
              <span className="shrink-0 font-bold text-slate-900 tabular-nums">
                {formatValue(seg.value)}
                <span className="ml-1 text-[10px] font-semibold text-slate-400">({pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface GroupedBarItem {
  label: string;
  values: { series: string; value: number; color: string }[];
}

interface GroupedBarChartProps {
  items: GroupedBarItem[];
  height?: number;
  formatValue?: (v: number) => string;
  emptyText?: string;
}

export const GroupedBarChart: React.FC<GroupedBarChartProps> = ({
  items,
  height = 220,
  formatValue = (v) => String(v),
  emptyText = 'Chưa có dữ liệu biểu đồ',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const seriesLegend = useMemo(() => {
    const map = new Map<string, string>();
    items.forEach((it) => it.values.forEach((v) => map.set(v.series, v.color)));
    return [...map.entries()].map(([series, color]) => ({ series, color }));
  }, [items]);

  const maxVal = useMemo(() => {
    const flat = items.flatMap((i) => i.values.map((v) => v.value));
    const m = Math.max(0, ...flat);
    return m > 0 ? m : 1;
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  const width = Math.max(360, items.length * 64 + 64);
  const padTop = 18;
  const padRight = 16;
  const padBottom = 38;
  const padLeft = 44;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const groupW = plotW / items.length;
  const hovered = hoverIdx !== null ? items[hoverIdx] : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {seriesLegend.map((s) => (
            <span key={s.series} className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
              {s.series}
            </span>
          ))}
        </div>
        {hovered && (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800">
            <span className="text-slate-500">{hovered.label}:</span>
            {hovered.values.map((v) => (
              <span key={v.series} style={{ color: v.color }}>
                {v.series} {formatValue(v.value)}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[340px]"
          style={{ maxHeight: height }}
        >
          {ticks.map((t) => {
            const y = padTop + plotH * (1 - t);
            const labelVal = Math.round(maxVal * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke={t === 0 ? '#CBD5E1' : '#E2E8F0'}
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-medium"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {items.map((item, idx) => {
            const gx = padLeft + idx * groupW;
            const barCount = Math.max(1, item.values.length);
            const innerW = groupW * 0.68;
            const gap = 4;
            const barW = Math.max(6, (innerW - gap * (barCount - 1)) / barCount);
            const startX = gx + (groupW - (barW * barCount + gap * (barCount - 1))) / 2;
            const isHovered = hoverIdx === idx;
            const shortLabel =
              item.label.length > 12 ? `${item.label.slice(0, 11)}…` : item.label;

            return (
              <g
                key={`${item.label}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <rect
                  x={gx + 2}
                  y={padTop}
                  width={Math.max(0, groupW - 4)}
                  height={plotH}
                  rx={8}
                  fill={isHovered ? 'rgba(148,163,184,0.12)' : 'transparent'}
                />
                {item.values.map((v, bi) => {
                  const ratio = Math.min(1, Math.max(0, v.value / maxVal));
                  const bh = ratio * plotH;
                  const bx = startX + bi * (barW + gap);
                  const by = padTop + plotH - bh;
                  return (
                    <rect
                      key={`${v.series}-${bi}`}
                      x={bx}
                      y={by}
                      width={barW}
                      height={Math.max(0, bh)}
                      rx={4}
                      fill={v.color}
                      className="transition-all duration-200"
                      style={{ opacity: hoverIdx !== null && !isHovered ? 0.5 : 1 }}
                    />
                  );
                })}
                <text
                  x={gx + groupW / 2}
                  y={height - 14}
                  textAnchor="middle"
                  className="fill-slate-600 text-[10px] font-semibold"
                >
                  {shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export interface HorizontalBarItem {
  label: string;
  sublabel?: string;
  segments: { label: string; value: number; color: string }[];
  totalLabel?: string;
}

interface HorizontalBarChartProps {
  items: HorizontalBarItem[];
  emptyText?: string;
  formatValue?: (v: number) => string;
}

export const HorizontalBarChart: React.FC<HorizontalBarChartProps> = ({
  items,
  emptyText = 'Chưa có dữ liệu',
  formatValue = (v) => String(v),
}) => {
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const legend = useMemo(() => {
    const map = new Map<string, string>();
    items.forEach((it) => it.segments.forEach((s) => map.set(s.label, s.color)));
    return [...map.entries()].map(([label, color]) => ({ label, color }));
  }, [items]);

  const maxTotal = useMemo(() => {
    const vals = items.map((i) => i.segments.reduce((s, seg) => s + Math.max(0, seg.value), 0));
    const m = Math.max(0, ...vals);
    return m > 0 ? m : 1;
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {legend.length > 1 && (
        <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
          {legend.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}
      <div className="space-y-2.5">
        {items.map((item, idx) => {
          const total = item.segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);
          return (
            <div key={`${item.label}-${idx}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800 truncate">{item.label}</span>
                  {item.sublabel && (
                    <span className="ml-1.5 text-[11px] text-slate-400">{item.sublabel}</span>
                  )}
                </div>
                <span className="shrink-0 font-bold text-slate-700 tabular-nums">
                  {item.totalLabel ?? formatValue(total)}
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                {item.segments.map((seg, si) => {
                  const pct = (Math.max(0, seg.value) / maxTotal) * 100;
                  if (pct <= 0) return null;
                  const key = `${idx}-${si}`;
                  return (
                    <div
                      key={key}
                      title={`${seg.label}: ${formatValue(seg.value)}`}
                      onMouseEnter={() => setHoverKey(key)}
                      onMouseLeave={() => setHoverKey(null)}
                      className="h-full transition-all duration-200 cursor-pointer"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: seg.color,
                        opacity: hoverKey && hoverKey !== key ? 0.6 : 1,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export interface TrendPoint {
  label: string;
  value: number;
  secondary?: number;
}

interface TrendAreaChartProps {
  points: TrendPoint[];
  primaryColor?: string;
  primaryLabel?: string;
  secondaryColor?: string;
  secondaryLabel?: string;
  height?: number;
  emptyText?: string;
}

export const TrendAreaChart: React.FC<TrendAreaChartProps> = ({
  points,
  primaryColor = 'var(--brand-primary)',
  primaryLabel = 'Task',
  secondaryColor = '#0EA5E9',
  secondaryLabel = 'Content',
  height = 172,
  emptyText = 'Chưa đủ dữ liệu theo ngày',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useMemo(
    () => `trend-grad-${Math.random().toString(36).slice(2, 8)}`,
    []
  );

  const hasSecondary = points.some((p) => typeof p.secondary === 'number');
  const maxVal = useMemo(() => {
    const vals = points.flatMap((p) => [p.value, p.secondary ?? 0]);
    const m = Math.max(0, ...vals);
    return m > 0 ? m : 1;
  }, [points]);

  if (points.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  const width = 360;
  const padTop = 14;
  const padRight = 14;
  const padBottom = 26;
  const padLeft = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (i: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (points.length - 1)) * plotW;
  const getY = (v: number) => padTop + plotH * (1 - Math.min(1, Math.max(0, v / maxVal)));

  const linePrimary = points.map((p, i) => `${getX(i)},${getY(p.value)}`).join(' ');
  const areaPrimary =
    points.length > 1
      ? `${padLeft},${padTop + plotH} ${linePrimary} ${getX(points.length - 1)},${padTop + plotH}`
      : '';
  const lineSecondary = hasSecondary
    ? points.map((p, i) => `${getX(i)},${getY(p.secondary ?? 0)}`).join(' ')
    : '';

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3 font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          {hasSecondary && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: secondaryColor }} />
              {secondaryLabel}
            </span>
          )}
        </div>
        {hovered && (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
            {hovered.label}: {hovered.value}
            {hasSecondary ? ` / ${hovered.secondary ?? 0}` : ''}
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" style={{ maxHeight: height }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padTop + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke={t === 0 ? '#CBD5E1' : '#E2E8F0'}
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px]">
                {Math.round(maxVal * t)}
              </text>
            </g>
          );
        })}

        {areaPrimary && <polygon points={areaPrimary} fill={`url(#${gradId})`} />}
        {points.length > 1 && (
          <polyline
            points={linePrimary}
            fill="none"
            stroke={primaryColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {hasSecondary && points.length > 1 && (
          <polyline
            points={lineSecondary}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeDasharray="5 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {hoverIdx !== null && (
          <line
            x1={getX(hoverIdx)}
            x2={getX(hoverIdx)}
            y1={padTop}
            y2={padTop + plotH}
            stroke="#94A3B8"
            strokeDasharray="3 3"
          />
        )}

        {points.map((p, i) => {
          const cx = getX(i);
          const cy = getY(p.value);
          const cy2 = hasSecondary ? getY(p.secondary ?? 0) : null;
          const isHovered = hoverIdx === i;
          const hitW = points.length === 1 ? plotW : plotW / points.length;
          return (
            <g
              key={`${p.label}-${i}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect
                x={Math.max(padLeft, cx - hitW / 2)}
                y={padTop}
                width={hitW}
                height={plotH}
                fill="transparent"
              />
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5 : 3}
                fill="#ffffff"
                stroke={primaryColor}
                strokeWidth="2.2"
              />
              {cy2 !== null && (
                <circle
                  cx={cx}
                  cy={cy2}
                  r={isHovered ? 4.5 : 2.5}
                  fill="#ffffff"
                  stroke={secondaryColor}
                  strokeWidth="2"
                />
              )}
              {(points.length <= 7 || i === 0 || i === points.length - 1 || i % 2 === 0) && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-slate-500 text-[9px] font-semibold"
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
