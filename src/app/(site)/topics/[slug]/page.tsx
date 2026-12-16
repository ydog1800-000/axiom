import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Tex } from "@/components/site/Tex";
import { TOPICS, getTopic } from "@/lib/content/topics";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = getTopic((await params).slug);
  return { title: t?.title ?? "Topic" };
}

export default async function TopicPage({ params }: Props) {
  const topic = getTopic((await params).slug);
  if (!topic) notFound();
  const idx = TOPICS.indexOf(topic);
  const next = TOPICS[(idx + 1) % TOPICS.length];

  return (
    <article>
      <header className="graph-paper border-b border-line">
        <div className="mx-auto max-w-3xl px-5 py-16">
          <Link href="/#topics" className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft className="size-4" /> All topics</Link>
          <div className="mt-8 flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-2xl bg-white font-serif text-3xl shadow-sm">{topic.symbol}</span>
            <div>
              <p className="text-xs uppercase tracking-wider text-mute">{topic.level}</p>
              <h1 className="font-serif text-5xl tracking-tight">{topic.title}</h1>
            </div>
          </div>
          <p className="mt-6 text-lg text-ink-soft">{topic.blurb}</p>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-14 px-5 py-16">
        {topic.lessons.map((l, i) => (
          <section key={l.title} className="animate-fade-up" style={{ animationDelay: `${i * 80}ms` }}>
            <p className="text-xs font-medium uppercase tracking-wider text-accent">Lesson {i + 1}</p>
            <h2 className="mt-2 font-serif text-3xl tracking-tight">{l.title}</h2>
            <p className="mt-4 leading-relaxed text-ink-soft">{l.body}</p>
            {l.formula && <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-mist px-6 py-5 text-lg"><Tex block>{l.formula}</Tex></div>}
            {l.example && (
              <div className="mt-6 rounded-2xl border border-line p-6">
                <p className="text-xs font-medium uppercase tracking-wider text-mute">Example</p>
                <div className="mt-3 text-lg"><Tex>{l.example.problem}</Tex></div>
                <ol className="mt-4 space-y-2 border-l-2 border-accent/30 pl-5">
                  {l.example.steps.map((s) => <li key={s} className="text-ink-soft"><Tex>{s}</Tex></li>)}
                </ol>
              </div>
            )}
          </section>
        ))}
        <div className="flex items-center justify-between border-t border-line pt-8">
          <Link href="/practice" className="text-sm text-ink-soft hover:text-ink">Practise these ideas →</Link>
          <Link href={`/topics/${next.slug}`} className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm text-white hover:bg-ink-soft">Next: {next.title} <ArrowRight className="size-4" /></Link>
        </div>
      </div>
    </article>
  );
}
