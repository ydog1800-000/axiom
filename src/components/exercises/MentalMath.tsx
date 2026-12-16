"use client";
import { useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import { ExerciseCard } from "./Card";

type Q = { text: string; answer: number };
const rnd = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;

function question(): Q {
  const kind = rnd(0, 3);
  if (kind === 0) { const a = rnd(12, 99), b = rnd(12, 99); return { text: `${a} + ${b}`, answer: a + b }; }
  if (kind === 1) { const a = rnd(40, 150), b = rnd(10, 39); return { text: `${a} − ${b}`, answer: a - b }; }
  if (kind === 2) { const a = rnd(3, 12), b = rnd(3, 12); return { text: `${a} × ${b}`, answer: a * b }; }
  const b = rnd(2, 12), q = rnd(2, 12); return { text: `${b * q} ÷ ${b}`, answer: q };
}

const DURATION = 60;

export function MentalMath() {
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(DURATION);
  const [q, setQ] = useState<Q | null>(null);
  const [score, setScore] = useState(0);
  const [value, setValue] = useState("");
  const [flash, setFlash] = useState<"ok" | "no" | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!running) return;
    if (left <= 0) { setRunning(false); return; }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [running, left]);

  function start() {
    setScore(0); setLeft(DURATION); setQ(question()); setValue(""); setRunning(true);
    setTimeout(() => input.current?.focus({ preventScroll: true }), 0);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q || !running) return;
    if (Number(value) === q.answer) { setScore((s) => s + 1); setFlash("ok"); } else setFlash("no");
    setQ(question()); setValue("");
    setTimeout(() => setFlash(null), 300);
  }

  return (
    <ExerciseCard id="mental" kicker="Arithmetic" title="Sixty-second sprint">
      <div className="flex items-center justify-between text-sm text-mute">
        <span className="inline-flex items-center gap-1.5"><Timer className="size-4" /> {left}s</span>
        <span>Score <b className="text-ink">{score}</b></span>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-mist">
        <div className="h-full bg-accent transition-all duration-1000 ease-linear" style={{ width: `${(left / DURATION) * 100}%` }} />
      </div>
      {running && q ? (
        <form onSubmit={submit} className="mt-6">
          <p className={`text-center font-serif text-5xl transition-colors ${flash === "ok" ? "text-emerald-600" : flash === "no" ? "text-rose-500" : ""}`}>{q.text}</p>
          <input ref={input} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d-]/g, "").slice(0, 5))} className="mt-6 h-12 w-full rounded-xl border border-line px-4 text-center text-xl outline-none focus:border-accent" placeholder="Answer + Enter" aria-label="Answer" />
        </form>
      ) : (
        <div className="mt-6 text-center">
          {left === 0 && <p className="mb-4 font-serif text-2xl">You solved <b>{score}</b> in a minute.</p>}
          <button onClick={start} className="rounded-xl bg-ink px-6 py-3 text-sm font-medium text-white transition hover:bg-ink-soft">{left === 0 ? "Try again" : "Start sprint"}</button>
        </div>
      )}
    </ExerciseCard>
  );
}
