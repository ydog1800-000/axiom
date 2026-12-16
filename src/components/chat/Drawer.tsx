"use client";
import { useEffect } from "react";
import { X } from "lucide-react";

export function Drawer({ open, onClose, title, icon, children }: { open: boolean; onClose: () => void; title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`} />
      <section role="dialog" aria-label={title} className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-edge bg-night-2 shadow-2xl transition-transform duration-300 ease-out ${open ? "translate-x-0" : "translate-x-full"}`}>
        <header className="flex items-center justify-between border-b border-edge px-5 py-4">
          <h2 className="flex items-center gap-2.5 font-semibold">{icon}{title}</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-fog hover:bg-white/5 hover:text-white" aria-label="Close"><X className="size-5" /></button>
        </header>
        <div className="dark-scroll flex-1 overflow-y-auto">{children}</div>
      </section>
    </div>
  );
}
