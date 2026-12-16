"use client";
import { useState } from "react";
import { ExerciseCard } from "./Card";

export function PythagorasExplorer() {
  const [a, setA] = useState(3);
  const [b, setB] = useState(4);
  const c = Math.sqrt(a * a + b * b);
  const scale = 150 / Math.max(a, b, 1);
  const W = a * scale, H = b * scale;
  const ox = 30, oy = 190;
  const integer = Number.isInteger(Math.round(c * 1e9) / 1e9);

  return (
    <ExerciseCard id="geometry" kicker="Geometry" title="Pythagoras explorer">
      <div className="grid gap-6 sm:grid-cols-[1fr_1fr]">
        <svg viewBox="0 0 220 220" className="w-full rounded-2xl bg-mist" role="img" aria-label="Right triangle">
          <polygon points={`${ox},${oy} ${ox + W},${oy} ${ox},${oy - H}`} fill="#edf1ff" stroke="#3b5bdb" strokeWidth={2} className="transition-all duration-300" />
          <rect x={ox} y={oy - 12} width={12} height={12} fill="none" stroke="#3b5bdb" strokeWidth={1.5} />
          <text x={ox + W / 2} y={oy + 18} textAnchor="middle" className="fill-ink font-serif text-[13px] italic">a = {a}</text>
          <text x={ox - 8} y={oy - H / 2} textAnchor="end" className="fill-ink font-serif text-[13px] italic">b = {b}</text>
          <text x={ox + W / 2 + 10} y={oy - H / 2 - 6} className="fill-accent font-serif text-[13px] italic">c ≈ {c.toFixed(2)}</text>
        </svg>
        <div className="flex flex-col justify-between">
          <div className="font-serif text-2xl">
            <p><i>c</i> = √(<i>a</i>² + <i>b</i>²)</p>
            <p className="mt-2 text-ink-soft">= √({a * a} + {b * b}) = √{a * a + b * b}</p>
            <p className="mt-2">= <b className="text-accent">{integer ? c.toFixed(0) : c.toFixed(3)}</b></p>
            {integer && <p className="mt-3 inline-block rounded-full bg-emerald-50 px-3 py-1 font-sans text-xs text-emerald-700">Pythagorean triple!</p>}
          </div>
          <div className="mt-6 space-y-4 text-sm">
            {([["a", a, setA], ["b", b, setB]] as const).map(([label, v, set]) => (
              <label key={label} className="block">
                <span className="flex justify-between text-mute"><span>Side {label}</span><span>{v}</span></span>
                <input type="range" min={1} max={24} value={v} onChange={(e) => set(Number(e.target.value))} className="mt-2 w-full accent-[#3b5bdb]" />
              </label>
            ))}
          </div>
        </div>
      </div>
    </ExerciseCard>
  );
}
