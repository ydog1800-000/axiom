export function ExerciseCard({ id, title, kicker, children, className = "" }: { id?: string; title: string; kicker: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`scroll-mt-24 rounded-3xl border border-line bg-white p-6 shadow-[0_1px_0_rgba(20,22,26,0.04)] transition hover:shadow-[0_20px_50px_-30px_rgba(20,22,26,0.25)] sm:p-8 ${className}`}>
      <p className="text-xs font-medium uppercase tracking-wider text-accent">{kicker}</p>
      <h3 className="mt-2 font-serif text-2xl tracking-tight">{title}</h3>
      <div className="mt-6">{children}</div>
    </section>
  );
}
