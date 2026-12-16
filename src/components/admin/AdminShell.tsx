"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Activity, LayoutDashboard, LogOut, Menu, MessageSquare, Settings, UserPlus, Users, X } from "lucide-react";
import clsx from "clsx";

const NAV = [
  { href: "/workspace/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/workspace/admin/users", label: "Users & credits", icon: Users },
  { href: "/workspace/admin/users/new", label: "Create user", icon: UserPlus, exact: true },
  { href: "/workspace/admin/activity", label: "Activity", icon: Activity },
  { href: "/workspace/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell({ children, name }: { children: React.ReactNode; name: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path.startsWith(n.href) && !(n.href === "/workspace/admin/users" && path === "/workspace/admin/users/new"));

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    window.location.href = "/";
  }

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 px-5">
        <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-glow to-sky-500 text-sm font-bold text-night">A</span>
        <div>
          <p className="text-sm font-semibold leading-tight">Control center</p>
          <p className="text-[11px] text-fog">Administrator</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-2">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={clsx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition", active(n) ? "bg-night-4 text-white" : "text-fog hover:bg-white/5 hover:text-white")}>
            <n.icon className={clsx("size-4", active(n) && "text-glow")} /> {n.label}
          </Link>
        ))}
        <div className="my-3 border-t border-edge/70" />
        <Link href="/workspace/chat" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-fog transition hover:bg-white/5 hover:text-white">
          <MessageSquare className="size-4" /> Open AI workspace
          <span className="ml-auto rounded-full bg-glow/15 px-1.5 py-0.5 text-[10px] font-semibold text-glow">∞</span>
        </Link>
      </nav>
      <div className="flex items-center justify-between border-t border-edge p-4">
        <span className="truncate text-sm text-fog">{name}</span>
        <button onClick={logout} className="rounded-lg p-2 text-fog hover:bg-white/5 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-edge bg-night-2 lg:block">{nav}</aside>
      <div className={clsx("fixed inset-0 z-40 bg-black/60 transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")} onClick={() => setOpen(false)} />
      <aside className={clsx("fixed inset-y-0 left-0 z-50 w-64 border-r border-edge bg-night-2 transition-transform lg:hidden", open ? "translate-x-0" : "-translate-x-full")}>
        <button onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-lg p-2 text-fog" aria-label="Close menu"><X className="size-5" /></button>
        {nav}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-edge bg-night/80 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-fog" aria-label="Open menu"><Menu className="size-5" /></button>
          <span className="text-sm font-semibold">Control center</span>
        </header>
        <main className="mx-auto max-w-7xl animate-fade-up px-4 py-8 [animation-duration:400ms] sm:px-8">{children}</main>
      </div>
    </div>
  );
}
