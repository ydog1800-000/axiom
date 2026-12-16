"use client";
import { useMemo, useState } from "react";
import { ExerciseCard } from "./Card";

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function slicePath(i: number, n: number, r = 90, cx = 100, cy = 100) {
  if (n === 1) return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
  const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
  const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)} Z`;
}

export function FractionVisualizer() {
  const [num, setNum] = useState(3);
  const [den, setDen] = useState(8);
  const n = Math.min(num, den);
  const g = gcd(n, den);
  const slices = useMemo(() => Array.from({ length: den }, (_, i) => i), [den]);

  return (
    <ExerciseCard id="fractions" kicker="Fractions" title="Fraction visualiser">
      <div className="grid items-center gap-6 sm:grid-cols-[200px_1fr]">
        <svg viewBox="0 0 200 200" className="mx-auto w-44 sm:w-full" role="img" aria-label={`${n} out of ${den} slices filled`}>
          {slices.map((i) => (
            <path key={`${den}-${i}`} d={slicePath(i, den)} className="transition-all duration-300" fill={i < n ? "#3b5bdb" : "#f1f3f7"} stroke="#fff" strokeWidth={2} />
          ))}
        </svg>
        <div>
          <div className="flex items-center gap-6">
            <div className="flex flex-col items-center font-serif text-5xl leading-none">
              <span>{n}</span>
              <span className="my-2 h-0.5 w-14 bg-ink" />
              <span>{den}</span>
            </div>
            <div className="space-y-1 text-sm text-ink-soft">
              {g > 1 && <p>Simplified: <b className="font-serif text-lg text-ink">{n / g}/{den / g}</b></p>}
              <p>Decimal: <b className="text-ink">{(n / den).toFixed(3).replace(/\.?0+$/, "")}</b></p>
              <p>Percent: <b className="text-ink">{((n / den) * 100).toFixed(1).replace(/\.0$/, "")}%</b></p>
            </div>
          </div>
          <div className="mt-6 space-y-4 text-sm">
            <label className="block">
              <span className="flex justify-between text-mute"><span>Numerator</span><span>{n}</span></span>
              <input type="range" min={0} max={den} value={n} onChange={(e) => setNum(Number(e.target.value))} className="mt-2 w-full accent-[#3b5bdb]" />
            </label>
            <label className="block">
              <span className="flex justify-between text-mute"><span>Denominator</span><span>{den}</span></span>
              <input type="range" min={1} max={16} value={den} onChange={(e) => { const d = Number(e.target.value); setDen(d); setNum((x) => Math.min(x, d)); }} className="mt-2 w-full accent-[#3b5bdb]" />
            </label>
          </div>
        </div>
      </div>
    </ExerciseCard>
  );
}
