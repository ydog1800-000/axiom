"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Menu, ImagePlus, Sparkles, AlertCircle, X } from "lucide-react";
import { api, ApiError, postSse } from "@/lib/client/api";
import { Sidebar } from "./Sidebar";
import { ModelSelector } from "./ModelSelector";
import { Composer } from "./Composer";
import { MessageView } from "./MessageView";
import { MemoryPanel } from "./MemoryPanel";
import { CreditsPanel } from "./CreditsPanel";
import type { Attachment, Balance, ChatMessage, ConversationSummary, Provider, ProviderId } from "./types";

type Me = { firstName: string; lastName: string; isAdmin: boolean };

const SUGGESTIONS = [
  { title: "Solve a problem from a photo", prompt: "I'll upload a photo of a maths problem — explain how to solve it step by step." },
  { title: "Explain a concept", prompt: "Explain the intuition behind derivatives with a simple example." },
  { title: "Review my code", prompt: "Review this function for bugs and suggest improvements:\n\n```js\nfunction avg(a){let s=0;for(let i=0;i<=a.length;i++)s+=a[i];return s/a.length}\n```" },
  { title: "Plan a study week", prompt: "Make me a 5-day study plan to learn the basics of Python, one hour per day." },
];

const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/gif"];
let localCounter = 0;

export function ChatApp({ me, maxUploadMb }: { me: Me; maxUploadMb: number }) {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [provider, setProvider] = useState<ProviderId | null>(null);
  const [limits, setLimits] = useState({ maxImagesPerMessage: 4, maxMessageChars: 20000 });
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingConv, setLoadingConv] = useState(false);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const dragDepth = useRef(0);

  const current = providers.find((p) => p.id === provider);

  // ── Initial load ──
  useEffect(() => {
    api<{ providers: Provider[]; limits: typeof limits }>("/api/providers").then((d) => {
      setProviders(d.providers);
      setLimits(d.limits);
      const saved = localStorage.getItem("ws.provider") as ProviderId | null;
      const pick = d.providers.find((p) => p.id === saved && p.available) ?? d.providers.find((p) => p.available);
      setProvider(pick?.id ?? null);
    });
    refreshConversations();
    api<{ balance: Balance | null }>("/api/me").then((d) => setBalance(d.balance));
    const c = new URLSearchParams(window.location.search).get("c");
    if (c) openConversation(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshConversations = useCallback(() => {
    api<{ conversations: ConversationSummary[] }>("/api/conversations").then((d) => setConversations(d.conversations)).catch(() => {});
  }, []);

  function selectProvider(id: ProviderId) {
    setProvider(id);
    localStorage.setItem("ws.provider", id);
  }

  function setUrl(id: string | null) {
    const url = id ? `/workspace/chat?c=${id}` : "/workspace/chat";
    window.history.replaceState(null, "", url);
  }

  async function openConversation(id: string) {
    if (streaming) abortRef.current?.abort();
    setSidebarOpen(false);
    setActiveId(id);
    setUrl(id);
    setLoadingConv(true);
    setNotice(null);
    try {
      const d = await api<{ messages: ChatMessage[]; conversation: { provider: ProviderId | null } }>(`/api/conversations/${id}`);
      setMessages(d.messages);
      stickToBottom.current = true;
    } catch {
      setActiveId(null);
      setUrl(null);
      setMessages([]);
    } finally {
      setLoadingConv(false);
    }
  }

  function newConversation() {
    if (streaming) abortRef.current?.abort();
    setActiveId(null);
    setMessages([]);
    setUrl(null);
    setNotice(null);
    setSidebarOpen(false);
  }

  async function deleteConversation(id: string) {
    if (!confirm("Delete this conversation? This cannot be undone.")) return;
    await api(`/api/conversations/${id}`, { method: "DELETE" });
    setConversations((cs) => cs.filter((c) => c.id !== id));
    if (id === activeId) newConversation();
  }

  async function renameConversation(id: string, title: string) {
    setConversations((cs) => cs.map((c) => (c.id === id ? { ...c, title } : c)));
    await api(`/api/conversations/${id}`, { method: "PATCH", json: { title } }).catch(refreshConversations);
  }

  // ── Uploads ──
  const addFiles = useCallback(
    (files: File[]) => {
      if (!current?.vision) return;
      const room = limits.maxImagesPerMessage - attachments.length;
      const list = files.slice(0, Math.max(0, room));
      if (files.length > room) setNotice(`You can attach up to ${limits.maxImagesPerMessage} images per message.`);
      for (const file of list) {
        const localId = `l${++localCounter}`;
        const previewUrl = URL.createObjectURL(file);
        const base: Attachment = { id: "", localId, originalName: file.name, previewUrl, uploading: true };
        if (!ALLOWED.includes(file.type)) {
          setAttachments((a) => [...a, { ...base, uploading: false, error: "Unsupported file type" }]);
          continue;
        }
        if (file.size > maxUploadMb * 1024 * 1024) {
          setAttachments((a) => [...a, { ...base, uploading: false, error: `Larger than ${maxUploadMb} MB` }]);
          continue;
        }
        setAttachments((a) => [...a, base]);
        const form = new FormData();
        form.append("file", file);
        api<{ file: { id: string; width: number; height: number } }>("/api/uploads", { method: "POST", body: form })
          .then((d) => setAttachments((a) => a.map((x) => (x.localId === localId ? { ...x, id: d.file.id, width: d.file.width, height: d.file.height, uploading: false } : x))))
          .catch((e: ApiError) => setAttachments((a) => a.map((x) => (x.localId === localId ? { ...x, uploading: false, error: e.message } : x))));
      }
    },
    [attachments.length, current?.vision, limits.maxImagesPerMessage, maxUploadMb],
  );

  function removeAttachment(localId: string) {
    setAttachments((a) => {
      const item = a.find((x) => x.localId === localId);
      if (item?.id) api(`/api/uploads/${item.id}`, { method: "DELETE" }).catch(() => {});
      return a.filter((x) => x.localId !== localId);
    });
  }

  // ── Sending ──
  async function send(regenerate = false) {
    if (!current?.available || streaming) return;
    const text = input.trim();
    const ready = attachments.filter((a) => a.id && !a.error);
    if (!regenerate && !text && ready.length === 0) return;

    setNotice(null);
    const tmpUser: ChatMessage = { id: `tmp-u-${Date.now()}`, role: "USER", content: text, attachments: ready };
    const tmpAssistant: ChatMessage = { id: `tmp-a-${Date.now()}`, role: "ASSISTANT", content: "", provider: current.id, model: current.model, streaming: true };
    const prevMessages = messages;
    const prevInput = input;
    const prevAttachments = attachments;

    if (regenerate) {
      setMessages((ms) => {
        const copy = [...ms];
        if (copy[copy.length - 1]?.role === "ASSISTANT") copy.pop();
        return [...copy, tmpAssistant];
      });
    } else {
      setMessages((ms) => [...ms, tmpUser, tmpAssistant]);
      setInput("");
      setAttachments([]);
    }
    stickToBottom.current = true;
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let started = false;

    const patchAssistant = (fn: (m: ChatMessage) => ChatMessage) =>
      setMessages((ms) => ms.map((m) => (m.id === tmpAssistant.id ? fn(m) : m)));

    try {
      await postSse(
        "/api/chat",
        { conversationId: activeId ?? undefined, provider: current.id, message: regenerate ? "" : text, attachmentIds: regenerate ? [] : ready.map((a) => a.id), regenerate },
        {
          meta: (d) => {
            started = true;
            if (d.balance) setBalance(d.balance);
            setMessages((ms) => ms.map((m) => (m.id === tmpUser.id ? { ...m, id: d.userMessageId } : m)));
            if (!activeId || d.isNew) {
              setActiveId(d.conversationId);
              setUrl(d.conversationId);
              setConversations((cs) => [{ id: d.conversationId, title: d.title, provider: current.id, updatedAt: new Date().toISOString() }, ...cs.filter((c) => c.id !== d.conversationId)]);
            }
          },
          delta: (d) => patchAssistant((m) => ({ ...m, content: m.content + d.text })),
          done: (d) => {
            if (d.balance) setBalance(d.balance);
            patchAssistant((m) => ({ ...m, id: d.messageId ?? m.id, creditCost: d.cost, streaming: false }));
          },
          error: (d) => {
            if (d.balance) setBalance(d.balance);
            patchAssistant((m) => ({ ...m, streaming: false, error: d.message }));
          },
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        patchAssistant((m) => ({ ...m, streaming: false }));
      } else if (!started) {
        // Rejected before processing (no credits, rate limit, model unavailable…): undo optimistic UI.
        setMessages(prevMessages);
        if (!regenerate) { setInput(prevInput); setAttachments(prevAttachments); }
        const e = err as ApiError;
        setNotice(e.message || "Request failed");
        if (e.data?.balance) setBalance(e.data.balance as Balance);
      } else {
        patchAssistant((m) => ({ ...m, streaming: false, error: "The connection was interrupted." }));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setConversations((cs) => {
        const id = activeId;
        if (!id) return cs;
        const c = cs.find((x) => x.id === id);
        return c ? [{ ...c, updatedAt: new Date().toISOString() }, ...cs.filter((x) => x.id !== id)] : cs;
      });
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    window.location.href = "/";
  }

  // ── Auto-scroll ──
  useEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // ── Drag & drop ──
  function onDragEnter(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes("Files")) return;
    dragDepth.current++;
    setDragging(true);
  }
  function onDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  }
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  }

  const lastAssistantIdx = messages.map((m) => m.role).lastIndexOf("ASSISTANT");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex h-dvh overflow-hidden" onDragEnter={onDragEnter} onDragLeave={onDragLeave} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      {/* Sidebar: static on desktop, drawer on mobile */}
      <div className={`fixed inset-0 z-40 bg-black/60 transition-opacity md:hidden ${sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setSidebarOpen(false)} />
      <div className={`fixed inset-y-0 left-0 z-50 w-[290px] border-r border-edge transition-transform duration-300 md:static md:z-auto md:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Sidebar
          conversations={conversations}
          activeId={activeId}
          onSelect={openConversation}
          onNew={newConversation}
          onDelete={deleteConversation}
          onRename={renameConversation}
          onOpenMemory={() => setMemoryOpen(true)}
          onOpenCredits={() => setCreditsOpen(true)}
          onLogout={logout}
          onClose={() => setSidebarOpen(false)}
          user={me}
          balance={balance}
        />
      </div>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-edge/60 px-3 sm:px-4">
          <button onClick={() => setSidebarOpen(true)} className="rounded-lg p-2 text-fog hover:bg-white/5 md:hidden" aria-label="Open sidebar"><Menu className="size-5" /></button>
          <ModelSelector providers={providers} value={provider} onChange={selectProvider} />
          <div className="ml-auto flex items-center gap-2">
            {me.isAdmin ? (
              <span className="rounded-full bg-glow/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-glow">Unlimited</span>
            ) : balance ? (
              <button onClick={() => setCreditsOpen(true)} className={`rounded-full border px-3 py-1 text-xs tabular-nums transition hover:bg-white/5 ${balance.available === 0 ? "border-rose-500/40 text-rose-300" : "border-edge text-fog"}`}>
                {balance.available} credits
              </button>
            ) : null}
          </div>
        </header>

        <div
          ref={scroller}
          className="dark-scroll flex-1 overflow-y-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          {messages.length === 0 && !loadingConv ? (
            <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-5 py-10 text-center">
              <div className="grid size-14 animate-pop place-items-center rounded-2xl bg-gradient-to-br from-glow/30 to-sky-500/10 ring-1 ring-glow/20">
                <Sparkles className="size-6 text-glow" />
              </div>
              <h1 className="mt-6 animate-fade-up text-2xl font-semibold tracking-tight sm:text-3xl">{greeting}, {me.firstName}</h1>
              <p className="mt-2 animate-fade-up text-fog [animation-delay:80ms]">
                {current?.available ? <>Chatting with <span className="text-white">{current.label}</span>. How can I help?</> : "No AI model is configured on the server yet."}
              </p>
              {providers.length > 0 && !providers.some((p) => p.available) && (
                <p className="mt-4 max-w-md rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
                  Add OPENAI_API_KEY, GEMINI_API_KEY or ANTHROPIC_API_KEY to the server environment to enable models.
                </p>
              )}
              <div className="mt-10 grid w-full gap-3 sm:grid-cols-2">
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={s.title}
                    onClick={() => setInput(s.prompt)}
                    className="animate-fade-up rounded-2xl border border-edge bg-night-2/60 p-4 text-left text-sm transition hover:border-glow/30 hover:bg-night-3"
                    style={{ animationDelay: `${120 + i * 60}ms` }}
                  >
                    <p className="font-medium">{s.title}</p>
                    <p className="mt-1 line-clamp-2 text-fog">{s.prompt.split("\n")[0]}</p>
                  </button>
                ))}
              </div>
              {current?.vision && (
                <p className="mt-8 inline-flex items-center gap-2 text-xs text-fog/60"><ImagePlus className="size-3.5" /> Drop, paste or attach images — photos, screenshots, diagrams.</p>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
              {loadingConv && <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-3xl bg-night-2" />)}</div>}
              {!loadingConv &&
                messages.map((m, i) => (
                  <MessageView key={m.id} m={m} isLast={i === lastAssistantIdx && i === messages.length - 1} providers={providers} canRegenerate={!streaming && !!current?.available} onRegenerate={() => send(true)} />
                ))}
            </div>
          )}
        </div>

        {notice && (
          <div className="mx-auto mb-2 flex w-full max-w-3xl animate-fade-up items-start gap-2 px-4 [animation-duration:200ms]">
            <div className="flex flex-1 items-start gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span className="flex-1">{notice}</span>
              <button onClick={() => setNotice(null)} aria-label="Dismiss"><X className="size-4" /></button>
            </div>
          </div>
        )}

        <Composer
          value={input}
          onChange={setInput}
          onSend={() => send(false)}
          onStop={stop}
          onFiles={addFiles}
          onRemoveAttachment={removeAttachment}
          attachments={attachments}
          streaming={streaming}
          provider={current}
          maxChars={limits.maxMessageChars}
        />

        {dragging && (
          <div className="pointer-events-none absolute inset-3 z-30 grid animate-pop place-items-center rounded-3xl border-2 border-dashed border-glow/60 bg-night/85 backdrop-blur-sm [animation-duration:150ms]">
            <div className="text-center">
              <ImagePlus className="mx-auto size-10 text-glow" />
              <p className="mt-3 font-medium">{current?.vision ? "Drop images to attach" : "This model can't read images"}</p>
              <p className="mt-1 text-sm text-fog">PNG, JPEG, WebP or GIF · up to {maxUploadMb} MB</p>
            </div>
          </div>
        )}
      </main>

      <MemoryPanel open={memoryOpen} onClose={() => setMemoryOpen(false)} />
      <CreditsPanel open={creditsOpen} onClose={() => setCreditsOpen(false)} unlimited={me.isAdmin} />
    </div>
  );
}
