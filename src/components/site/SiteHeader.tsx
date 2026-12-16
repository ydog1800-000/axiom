"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";

const links = [
  { href: "/#topics", label: "Topics" },
  { href: "/practice", label: "Practice" },
  { href: "/#formulas", label: "Formulas" },
  { href: "/#about", label: "About" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5" onClick={() => setOpen(false)}>
          <span className="grid size-8 place-items-center rounded-lg bg-ink font-serif text-lg text-white">∑</span>
          <span className="font-serif text-xl tracking-tight">Axiom</span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-ink-soft md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="transition-colors hover:text-ink">
              {l.label}
            </Link>
          ))}
          <Link href="/practice" className="rounded-full bg-ink px-4 py-2 text-white transition hover:bg-ink-soft">
            Start practising
          </Link>
        </nav>
        <button className="rounded-lg p-2 md:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <nav className="animate-fade-up border-t border-line bg-white px-5 py-4 md:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="block py-2.5 text-ink-soft" onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer id="about" className="border-t border-line bg-mist">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-ink font-serif text-lg text-white">∑</span>
            <span className="font-serif text-xl">Axiom</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-mute">
            Axiom is a calm place to learn mathematics: short explanations, beautiful notation and exercises that give instant feedback.
          </p>
        </div>
        <div className="text-sm">
          <p className="font-medium">Learn</p>
          <ul className="mt-3 space-y-2 text-mute">
            <li><Link href="/topics/algebra" className="hover:text-ink">Algebra</Link></li>
            <li><Link href="/topics/geometry" className="hover:text-ink">Geometry</Link></li>
            <li><Link href="/topics/fractions" className="hover:text-ink">Fractions</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-medium">Practice</p>
          <ul className="mt-3 space-y-2 text-mute">
            <li><Link href="/practice#equations" className="hover:text-ink">Equation trainer</Link></li>
            <li><Link href="/practice#fractions" className="hover:text-ink">Fraction visualiser</Link></li>
            <li><Link href="/practice#primes" className="hover:text-ink">Prime sieve</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-xs text-mute">© {new Date().getFullYear()} Axiom Mathematics. Made with care for curious minds.</div>
    </footer>
  );
}
