"use client";
import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { ExerciseCard } from "./Card";

const N = 100;

export function PrimeSieve() {
  const [crossed, setCrossed] = useState<Set<number>>(new Set([1]));
  const [current, setCurrent] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [guessMode, setGuessMode] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function run() {
    reset();
    setRunning(true);
    const steps: { p: number; multiples: number[] }[] = [];
    for (let p = 2; p * p <= N; p++) {
      const isComposite = steps.some((s) => s.multiples.includes(p));
      if (isComposite) continue;
      const multiples: number[] = [];
      for (let m = p * p; m <= N; m += p) multiples.push(m);
      steps.push({ p, multiples });
    }
    let i = 0;
    const tick = () => {
      if (i >= steps.length) { setCurrent(null); setRunning(false); return; }
      const { p, multiples } = steps[i++];
      setCurrent(p);
      setCrossed((prev) => new Set([...prev, ...multiples]));
      timer.current = setTimeout(tick, 900);
    };
    timer.current = setTimeout(tick, 200);
  }

  function reset() {
    if (timer.current) clearTimeout(timer.current);
    setCrossed(new Set([1]));
    setCurrent(null);
    setRunning(false);
    setGuessMode(null);
  }

  const done = !running && crossed.size > 1;
  const primes = Array.from({ length: N }, (_, i) => i + 1).filter((n) => !crossed.has(n));

  return (
    <ExerciseCard id="primes" kicker="Number theory" title="Sieve of Eratosthenes">
      <p className="text-sm text-ink-soft">Cross out the multiples of each prime. Whatever survives is prime.</p>
      <div className="mt-5 grid grid-cols-10 gap-1 sm:gap-1.5">
        {Array.from({ length: N }, (_, i) => i + 1).map((n) => {
          const isX = crossed.has(n);
          const isCur = current !== null && n === current;
          const isMultiple = current !== null && n % current === 0 && n !== current;
          return (
            <button
              key={n}
              type="button"
              onClick={() => setGuessMode(n)}
              className={`aspect-square rounded-md text-[11px] tabular-nums transition-all duration-300 sm:text-xs ${
                isCur ? "bg-accent text-white scale-110" : isX ? (isMultiple ? "bg-rose-50 text-rose-300 line-through" : "bg-mist text-mute/50 line-through") : done ? "bg-accent-soft font-semibold text-accent" : "bg-mist text-ink hover:bg-line"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button onClick={run} disabled={running} className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white transition hover:bg-ink-soft disabled:opacity-50">
          <Play className="size-4" /> {running ? `Crossing multiples of ${current ?? "…"}` : "Run the sieve"}
        </button>
        <button onClick={reset} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm text-ink-soft hover:text-ink">
          <RotateCcw className="size-4" /> Reset
        </button>
        {done && <span className="text-sm text-mute">{primes.length} primes below 100</span>}
      </div>
      {guessMode !== null && (
        <p className="mt-3 animate-fade-up text-sm text-ink-soft">
          <b className="text-ink">{guessMode}</b> {factorText(guessMode)}
        </p>
      )}
    </ExerciseCard>
  );
}

function factorText(n: number) {
  if (n === 1) return "is neither prime nor composite.";
  const f: number[] = [];
  let m = n;
  for (let p = 2; p * p <= m; p++) while (m % p === 0) { f.push(p); m /= p; }
  if (m > 1) f.push(m);
  return f.length === 1 ? "is prime." : `= ${f.join(" × ")}`;
}
