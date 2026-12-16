"use client";
import { memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy } from "lucide-react";

function CodeBlock({ className, children }: { className?: string; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const lang = /language-(\w+)/.exec(className ?? "")?.[1] ?? "text";
  const text = extractText(children);
  return (
    <div className="not-prose my-4 overflow-hidden rounded-xl border border-edge bg-[#0d1017]">
      <div className="flex items-center justify-between border-b border-edge bg-night-3/60 px-4 py-2 text-xs text-fog">
        <span className="font-mono">{lang}</span>
        <button
          type="button"
          onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 transition hover:bg-white/5 hover:text-white"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="dark-scroll overflow-x-auto p-4 text-[13px] leading-relaxed"><code className={className}>{children}</code></pre>
    </div>
  );
}

function extractText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && "props" in node) return extractText((node as { props: { children?: React.ReactNode } }).props.children);
  return "";
}

/**
 * Model output is rendered as Markdown WITHOUT raw HTML (react-markdown escapes
 * it by default), so a model or user cannot inject script or markup.
 */
export const Markdown = memo(function Markdown({ content }: { content: string }) {
  return (
    <div className="chat-prose prose prose-invert max-w-none prose-p:leading-relaxed prose-pre:my-0 prose-headings:tracking-tight prose-a:text-glow prose-li:my-0.5 prose-table:text-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore", trust: false }], [rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        skipHtml
        components={{
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...props }) => {
            const isBlock = /language-/.test(className ?? "") || String(children).includes("\n");
            return isBlock ? <CodeBlock className={className}>{children}</CodeBlock> : <code className={className} {...props}>{children}</code>;
          },
          a: ({ href, children }) => {
            const safe = href && /^(https?:|mailto:)/i.test(href) ? href : undefined;
            return <a href={safe} target="_blank" rel="noopener noreferrer nofollow">{children}</a>;
          },
          img: () => null,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
