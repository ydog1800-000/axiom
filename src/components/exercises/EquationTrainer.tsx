"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ExerciseCard } from "./Card";

type Eq = { a: number; b: number; c: number; x: number };
const rnd = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

function makeEquation(level: number): Eq {
  const x = rnd(-9, 12);
  const a = rnd(2, 3 + level * 2);
  const b = rnd(-15, 20);
  return { a, b, c: a * x + b, x };
}

export function EquationTrainer() {
  const [level, setLevel] = useState(1);
  const [eq, setEq] = useState<Eq | null>(null);
  const [answer, setAnswer] = useState("");
  const [state, setState] = useState<"idle" | "right" | "wrong">("idle");
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const next = useCallback((lvl = level) => {
    setEq(makeEquation(lvl));
    setAnswer("");
    setState("idle");
    setShowHint(false);
    setTimeout(() => input.current?.focus({ preventScroll: true }), 0);
  }, [level]);

  useEffect(() => setEq(makeEquation(1)), []);

  function check(e: React.FormEvent) {
    e.preventDefault();
    if (!eq || answer.trim() === "") return;
    if (Number(answer) === eq.x) {
      setState("right");
      const s = streak + 1;
      setStreak(s);
      setBest((b) => Math.max(b, s));
      if (s % 5 === 0) setLevel((l) => Math.min(l + 1, 5));
      setTimeout(() => next(s % 5 === 0 ? Math.min(level + 1, 5) : level), 900);
    } else {
      setState("wrong");
      setStreak(0);
    }
  }

  const sign = (n: number) => (n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`);

  return (
    <ExerciseCard id="equations" kicker="Algebra" title="Equation trainer">
      <div className="flex items-center justify-between text-xs text-mute">
        <span>Level {level}</span>
        <span>Streak <b className="text-ink">{streak}</b> · Best <b className="text-ink">{best}</b></span>
      </div>
      <div className="mt-5 rounded-2xl bg-mist px-5 py-8 text-center font-serif text-4xl tracking-tight">
        {eq ? <>{eq.a}<i>x</i> {sign(eq.b)} = {eq.c}</> : <span className="opacity-0">0</span>}
      </div>
      <form onSubmit={check} className="mt-5 flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line px-4 focus-within:border-accent">
          <i className="font-serif text-xl text-mute">x =</i>
          <input
            ref={input}
            inputMode="numeric"
            value={answer}
            onChange={(e) => { setAnswer(e.target.value.replace(/[^\d-]/g, "").slice(0, 6)); setState("idle"); }}
            className="h-12 w-full bg-transparent text-lg outline-none"
            placeholder="?"
            aria-label="Your answer"
          />
        </label>
        <button className="rounded-xl bg-ink px-5 text-sm font-medium text-white transition hover:bg-ink-soft">Check</button>
        <button type="button" onClick={() => next()} className="rounded-xl border border-line px-3 text-mute transition hover:text-ink" aria-label="New equation">
          <RefreshCw className="size-4" />
        </button>
      </form>
      <div className="mt-4 min-h-6 text-sm">
        {state === "right" && <p className="animate-pop text-emerald-600">Correct — nicely done.</p>}
        {state === "wrong" && eq && (
          <p className="animate-shake text-rose-600">
            Not quite.{" "}
            <button type="button" className="underline underline-offset-2" onClick={() => setShowHint(true)}>Show a hint</button>
          </p>
        )}
        {showHint && eq && (
          <p className="mt-2 text-ink-soft">
            Subtract {eq.b} from both sides: {eq.a}<i>x</i> = {eq.c - eq.b}. Then divide by {eq.a}.
          </p>
        )}
      </div>
    </ExerciseCard>
  );
}
