"use client";
import { useState } from "react";

/** Single-series column chart (one hue → no legend) with a hover tooltip and a table-view toggle. */
export function DailyBars({ data, valueKey, label }: { data: { day: string; [k: string]: number | string }[]; valueKey: string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const values = data.map((d) => Number(d[valueKey]));
  const max = Math.max(1, ...values);
  const nice = niceMax(max);
  const W = 640, H = 200, padL = 36, padB = 24, padT = 8;
  const innerW = W - padL - 8, innerH = H - padB - padT;
  const bw = innerW / data.length;
  const ticks = [0, nice / 2, nice];

  if (table) {
    return (
      <div>
        <button onClick={() => setTable(false)} className="mb-2 text-xs text-fog hover:text-white">Show chart</button>
        <div className="max-h-56 overflow-y-auto text-sm">
          <table className="w-full"><thead><tr className="text-left text-xs text-fog"><th className="py-1">Day</th><th className="py-1 text-right">{label}</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.day} className="border-t border-edge/50"><td className="py-1">{d.day}</td><td className="py-1 text-right tabular-nums">{d[valueKey]}</td></tr>)}</tbody></table>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <button onClick={() => setTable(true)} className="absolute -top-1 right-0 text-xs text-fog hover:text-white">Table view</button>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full" role="img" aria-label={`${label} per day`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => {
          const y = padT + innerH - (t / nice) * innerH;
          return (
            <g key={t}>
              <line x1={padL} x2={W - 8} y1={y} y2={y} stroke="#262c3a" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "2 4"} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#9aa3b5" fontSize={10}>{fmtShort(t)}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const v = values[i];
          const h = (v / nice) * innerH;
          const x = padL + i * bw + 2;
          const w = Math.max(2, bw - 4);
          const y = padT + innerH - h;
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)}>
              <rect x={padL + i * bw} y={padT} width={bw} height={innerH} fill="transparent" />
              {v > 0 && <path d={roundedTop(x, y, w, h, Math.min(4, h, w / 2))} fill={hover === i ? "#a5bbff" : "#7c9cff"} />}
              {(i % 2 === 0 || data.length <= 7) && (
                <text x={x + w / 2} y={H - 6} textAnchor="middle" fill="#9aa3b5" fontSize={10}>{d.day.slice(5).replace("-", "/")}</text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-2 rounded-lg border border-edge bg-night px-3 py-2 text-xs shadow-xl" style={{ left: `clamp(0px, calc(${((padL + hover * bw + bw / 2) / W) * 100}% - 60px), calc(100% - 120px))` }}>
          <p className="text-fog">{new Date(data[hover].day + "T00:00:00Z").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}</p>
          <p className="mt-0.5 font-semibold tabular-nums">{values[hover]} {label.toLowerCase()}</p>
        </div>
      )}
    </div>
  );
}

/** Labelled horizontal magnitude bars (one hue; names are text, never colour-coded). */
export function HBars({ rows }: { rows: { label: string; value: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-6 text-center text-sm text-fog">No usage yet</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.label} className="group" title={`${r.label}: ${r.value}`}>
          <div className="flex justify-between text-sm"><span>{r.label}</span><span className="tabular-nums text-fog">{r.value.toLocaleString()}{r.sub ? <span className="text-fog/60"> · {r.sub}</span> : null}</span></div>
          <div className="mt-1.5 h-2 rounded-full bg-night-4">
            <div className="h-full rounded-full bg-glow transition-all duration-700 group-hover:bg-[#a5bbff]" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function fmtShort(n: number) { return n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(n); }
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}
