import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Hero } from "@/components/site/Hero";
import { Tex } from "@/components/site/Tex";
import { TOPICS } from "@/lib/content/topics";
import { EquationTrainer } from "@/components/exercises/EquationTrainer";
import { FractionVisualizer } from "@/components/exercises/FractionVisualizer";

const FAMOUS = [
  { name: "Euler's identity", tex: String.raw`e^{i\pi} + 1 = 0`, note: "Five fundamental constants in one line." },
  { name: "Quadratic formula", tex: String.raw`x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}`, note: "Solves every quadratic equation." },
  { name: "Basel problem", tex: String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}`, note: "Solved by Euler in 1734." },
  { name: "Gaussian integral", tex: String.raw`\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}`, note: "The heart of the normal distribution." },
  { name: "Golden ratio", tex: String.raw`\varphi = \frac{1 + \sqrt{5}}{2} \approx 1.618`, note: "The most irrational number." },
  { name: "Binomial theorem", tex: String.raw`(a+b)^n = \sum_{k=0}^{n} \binom{n}{k} a^{n-k} b^k`, note: "Pascal's triangle, generalised." },
];

export default function HomePage() {
  return (
    <>
      <Hero />

      <section id="topics" className="scroll-mt-16 border-t border-line bg-white">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-accent">Topics</p>
              <h2 className="mt-2 font-serif text-4xl tracking-tight">Pick a path</h2>
            </div>
            <p className="max-w-sm text-sm text-mute">Each topic is a short sequence of lessons with worked examples you can follow line by line.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TOPICS.map((t, i) => (
              <Link
                key={t.slug}
                href={`/topics/${t.slug}`}
                className="group animate-fade-up rounded-3xl border border-line bg-white p-6 transition hover:-translate-y-0.5 hover:border-ink/20 hover:shadow-[0_20px_50px_-30px_rgba(20,22,26,0.3)]"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className="flex items-start justify-between">
                  <span className="grid size-12 place-items-center rounded-2xl bg-mist font-serif text-2xl transition group-hover:bg-accent-soft group-hover:text-accent">{t.symbol}</span>
                  <ArrowUpRight className="size-5 text-mute transition group-hover:text-ink" />
                </div>
                <h3 className="mt-6 font-serif text-2xl">{t.title}</h3>
                <p className="mt-1 text-xs uppercase tracking-wider text-mute">{t.level}</p>
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">{t.blurb}</p>
                <div className="mt-5 overflow-x-auto rounded-xl bg-mist px-4 py-3 text-ink"><Tex>{t.formula}</Tex></div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-mist">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <p className="text-xs font-medium uppercase tracking-wider text-accent">Try it now</p>
          <h2 className="mt-2 font-serif text-4xl tracking-tight">Learn by doing</h2>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <EquationTrainer />
            <FractionVisualizer />
          </div>
          <div className="mt-8 text-center">
            <Link href="/practice" className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-6 py-3 text-sm font-medium transition hover:border-ink/30">
              More exercises <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section id="formulas" className="scroll-mt-16 border-t border-line bg-white">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <p className="text-xs font-medium uppercase tracking-wider text-accent">Gallery</p>
          <h2 className="mt-2 font-serif text-4xl tracking-tight">Equations worth knowing</h2>
          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {FAMOUS.map((f) => (
              <figure key={f.name} className="bg-white p-7 transition hover:bg-mist/60">
                <div className="flex min-h-20 items-center overflow-x-auto text-lg"><Tex block>{f.tex}</Tex></div>
                <figcaption className="mt-4">
                  <p className="font-serif text-lg">{f.name}</p>
                  <p className="mt-1 text-sm text-mute">{f.note}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto max-w-4xl px-5 py-24 text-center">
          <p className="font-serif text-3xl leading-snug tracking-tight text-ink sm:text-4xl">
            “Mathematics is not about numbers, equations, computations, or algorithms: it is about <em className="text-accent">understanding</em>.”
          </p>
          <p className="mt-5 text-sm text-mute">— William Paul Thurston</p>
        </div>
      </section>
    </>
  );
}
