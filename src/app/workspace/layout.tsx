import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Workspace", template: "%s" },
  robots: { index: false, follow: false, nocache: true },
};
export const viewport: Viewport = { themeColor: "#0b0d12" };

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-night text-white [color-scheme:dark]">{children}</div>;
}
