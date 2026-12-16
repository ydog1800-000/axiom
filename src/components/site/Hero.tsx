"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const FLOATING = [
  { s: "π", x: "8%", y: "18%", d: "0s", size: "text-5xl" },
  { s: "∑", x: "86%", y: "14%", d: "-3s", size: "text-6xl" },
  { s: "√", x: "78%", y: "72%", d: "-6s", size: "text-5xl" },
  { s: "∞", x: "12%", y: "76%", d: "-9s", size: "text-4xl" },
  { s: "∫", x: "48%", y: "6%", d: "-4s", size: "text-5xl" },
  { s: "θ", x: "94%", y: "44%", d: "-11s", size: "text-4xl" },
  { s: "Δ", x: "3%", y: "47%", d: "-7s", size: "text-4xl" },
];

/** The worked example in the hero. The final "7" is an ordinary-looking span. */
export function Hero() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (step >= 4) return;
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 350 : 700);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    router.prefetch("/workspace");
  }, [router]);

  const line = (n: number) => `transition-all duration-700 ${step >= n ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"}`;

  return (
    <section className="graph-paper relative overflow-hidden">
      {FLOATING.map((f) => (
        <span
          key={f.s}
          aria-hidden
          className={`pointer-events-none absolute select-none font-serif text-ink/[0.06] animate-float ${f.size}`}
          style={{ left: f.x, top: f.y, animationDelay: f.d }}
        >
          {f.s}
        </span>
      ))}
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 md:grid-cols-[1.15fr_1fr] md:py-28">
        <div className="animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink-soft">
            <span className="size-1.5 rounded-full bg-accent" /> Interactive lessons · Free forever
          </p>
          <h1 className="mt-6 font-serif text-5xl leading-[1.05] tracking-tight text-ink sm:text-6xl">
            Mathematics,<br />
            <em className="text-accent">beautifully</em> clear.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-soft">
            From fractions to calculus — short explanations, elegant notation and exercises that respond the moment you think.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/practice" className="group inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-medium text-white transition hover:bg-ink-soft">
              Start practising <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
            <Link href="#topics" className="rounded-full border border-line bg-white px-6 py-3 text-sm font-medium text-ink transition hover:border-ink/30">
              Browse topics
            </Link>
          </div>
          <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-6">
            {[["6", "topics"], ["40+", "lessons"], ["∞", "exercises"]].map(([n, l]) => (
              <div key={l}>
                <dt className="font-serif text-3xl">{n}</dt>
                <dd className="mt-1 text-xs uppercase tracking-wider text-mute">{l}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="animate-fade-up [animation-delay:150ms]">
          <div className="relative rounded-3xl border border-line bg-white p-8 shadow-[0_30px_80px_-30px_rgba(20,22,26,0.25)] sm:p-10">
            <div className="flex items-center justify-between text-xs text-mute">
              <span className="font-medium uppercase tracking-wider">Worked example</span>
              <span>Linear equations</span>
            </div>
            <div className="mt-8 space-y-4 font-serif text-3xl sm:text-4xl">
              <p className={line(1)}>
                <i>2x</i> + 5 = 19
              </p>
              <p className={`${line(2)} text-ink-soft`}>
                <i>2x</i> = 19 − 5 = 14
              </p>
              <p className={`${line(3)} text-ink-soft`}>
                <i>x</i> = <span className="inline-flex flex-col items-center align-middle text-2xl leading-none sm:text-3xl"><span>14</span><span className="my-1 h-px w-full bg-current" /><span>2</span></span>
              </p>
              <p className={`${line(4)} flex items-baseline gap-3`}>
                <span className="rounded-xl bg-accent-soft px-4 py-1.5 text-accent">
                  <i>x</i> = <span onClick={() => router.push("/workspace")}>7</span>
                </span>
              </p>
            </div>
            <div className="mt-8 flex items-center gap-2 border-t border-line pt-5 text-sm text-mute">
              <span className="grid size-5 place-items-center rounded-full bg-emerald-500/10 text-[11px] text-emerald-600">✓</span>
              Check: 2 · 7 + 5 = 19
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
