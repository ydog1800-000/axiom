import Link from "next/link";

export default function NotFound() {
  return (
    <div className="graph-paper grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <p className="font-serif text-8xl tracking-tight">4<span className="text-accent">0</span>4</p>
        <p className="mt-4 text-ink-soft">This page divided by zero.</p>
        <Link href="/" className="mt-8 inline-block rounded-full bg-ink px-6 py-3 text-sm text-white">Back to Axiom</Link>
      </div>
    </div>
  );
}
