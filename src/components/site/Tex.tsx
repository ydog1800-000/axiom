import katex from "katex";

/** Renders a LaTeX string with KaTeX. Only used with static, trusted strings from our own content. */
export function Tex({ children, block = false, className = "" }: { children: string; block?: boolean; className?: string }) {
  const html = katex.renderToString(children, { displayMode: block, throwOnError: false, trust: false, strict: "ignore" });
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
