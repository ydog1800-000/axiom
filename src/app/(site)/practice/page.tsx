import type { Metadata } from "next";
import { EquationTrainer } from "@/components/exercises/EquationTrainer";
import { FractionVisualizer } from "@/components/exercises/FractionVisualizer";
import { PythagorasExplorer } from "@/components/exercises/PythagorasExplorer";
import { PrimeSieve } from "@/components/exercises/PrimeSieve";
import { MentalMath } from "@/components/exercises/MentalMath";

export const metadata: Metadata = { title: "Practice" };

export default function PracticePage() {
  return (
    <div className="graph-paper">
      <div className="mx-auto max-w-6xl px-5 py-16">
        <p className="text-xs font-medium uppercase tracking-wider text-accent">Practice</p>
        <h1 className="mt-2 font-serif text-5xl tracking-tight">Exercises</h1>
        <p className="mt-4 max-w-xl text-ink-soft">Interactive problems with instant feedback. No sign-up, no scores sent anywhere — just you and the numbers.</p>
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <EquationTrainer />
          <MentalMath />
          <FractionVisualizer />
          <PythagorasExplorer />
          <PrimeSieve />
        </div>
      </div>
    </div>
  );
}
