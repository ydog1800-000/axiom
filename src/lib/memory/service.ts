import "server-only";
import { z } from "zod";
import type { MemoryCategory, MemorySource } from "@prisma/client";
import { prisma } from "@/lib/db";
import { complete } from "@/lib/ai/types";
import { memoryAdapter } from "@/lib/ai/registry";
import { extractRuleMemories, looksPersonal, normalizeMemory, type ExtractedMemory } from "@/lib/memory/rules";

const MAX_MEMORIES_PER_USER = 300;

export type MemoryItem = { id: string; category: MemoryCategory; content: string; importance: number };

// ── Storage ────────────────────────────────────────────────────────────────

export async function saveMemories(userId: string, items: ExtractedMemory[], source: MemorySource, conversationId?: string) {
  let saved = 0;
  for (const item of items) {
    const content = item.content.trim().slice(0, 500);
    if (content.length < 8) continue;
    const normalized = normalizeMemory({ content, slot: item.slot });
    if (!normalized) continue;
    const importance = Math.min(5, Math.max(1, Math.round(item.importance)));
    await prisma.memory.upsert({
      where: { userId_normalized: { userId, normalized } },
      create: { userId, category: item.category, content, normalized, importance, source, sourceConversationId: conversationId },
      update: { content, category: item.category, importance, source, sourceConversationId: conversationId },
    });
    saved++;
  }
  if (saved) await enforceLimit(userId);
  return saved;
}

async function enforceLimit(userId: string) {
  const count = await prisma.memory.count({ where: { userId } });
  if (count <= MAX_MEMORIES_PER_USER) return;
  const victims = await prisma.memory.findMany({
    where: { userId },
    orderBy: [{ importance: "asc" }, { lastAccessedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: count - MAX_MEMORIES_PER_USER,
    select: { id: true },
  });
  await prisma.memory.deleteMany({ where: { userId, id: { in: victims.map((v) => v.id) } } });
}

// ── Retrieval ──────────────────────────────────────────────────────────────

const STOPWORDS = new Set("the a an and or but if then of to in on at for with about from by is are was were be been am do does did can could should would will what when where which who how why this that these those it its you your yours me my mine our we they them their i im ive id please tell know".split(" "));

export function queryTerms(text: string): string[] {
  const words = text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ").split(/\s+/);
  return [...new Set(words.filter((w) => w.length >= 3 && !STOPWORDS.has(w)))].slice(0, 24);
}

/**
 * Pick the memories most useful for the current message:
 *  - high-importance identity/preference facts are always included,
 *  - plus memories that match the message (PostgreSQL full-text rank),
 *  - topped up with the most recently updated ones.
 */
export async function retrieveMemories(userId: string, message: string, max: number): Promise<MemoryItem[]> {
  const terms = queryTerms(message);
  const tsquery = terms.join(" | "); // terms contain only [a-z0-9], so this is a safe tsquery
  const rows = await prisma.$queryRaw<(MemoryItem & { rank: number; updatedAt: Date })[]>`
    SELECT "id", "category", "content", "importance", "updatedAt",
      CASE WHEN ${tsquery} = '' THEN 0
           ELSE ts_rank(to_tsvector('english', "content"), to_tsquery('english', ${tsquery})) END AS "rank"
    FROM "memories"
    WHERE "userId" = ${userId}
    ORDER BY "updatedAt" DESC
    LIMIT 300`;

  const now = Date.now();
  const scored = rows.map((r) => {
    const ageDays = (now - r.updatedAt.getTime()) / 86_400_000;
    const core = (r.category === "IDENTITY" || r.category === "PREFERENCE") && r.importance >= 4 ? 3 : 0;
    const rank = Number(r.rank);
    const relevance = rank > 0 ? 6 + rank * 40 : 0; // a full-text match outweighs importance alone
    const score = relevance + r.importance + core + Math.max(0, 2 - ageDays / 15);
    return { ...r, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, max);

  if (picked.length) {
    await prisma.memory.updateMany({
      where: { userId, id: { in: picked.map((p) => p.id) } },
      data: { accessCount: { increment: 1 }, lastAccessedAt: new Date() },
    });
  }
  return picked.map(({ id, category, content, importance }) => ({ id, category, content, importance }));
}

export function memoryPromptBlock(memories: MemoryItem[]): string {
  if (!memories.length) return "";
  const lines = memories.map((m) => `- [${m.category.toLowerCase()}] ${m.content}`);
  return [
    "## Long-term memory",
    "Facts you remember about this user from earlier conversations. Use them naturally when relevant (e.g. address the user by name, adapt to their level and preferences). Don't list them back unless asked. If the user now says something different, trust the new information.",
    ...lines,
  ].join("\n");
}

// ── Extraction ─────────────────────────────────────────────────────────────

const modelOutput = z.object({
  memories: z
    .array(
      z.object({
        category: z.enum(["IDENTITY", "PREFERENCE", "PROJECT", "FACT", "GOAL"]),
        content: z.string().min(8).max(300),
        importance: z.number().min(1).max(5),
        slot: z.string().max(40).optional().nullable(),
      }),
    )
    .max(8),
  forget: z.array(z.string().max(40)).max(8).optional(),
});

const EXTRACTION_SYSTEM = `MEMORY_EXTRACTION_V1
You maintain a long-term memory about a user of an AI assistant. Read the latest exchange and decide what, if anything, is worth remembering for FUTURE conversations.

Save only durable, useful information stated by the user about themselves:
- IDENTITY: name, age, occupation, where they live, languages
- PREFERENCE: how they like answers (style, language, format), likes/dislikes
- PROJECT: things they are building, writing or working on (with key details)
- GOAL: what they are learning or trying to achieve
- FACT: other stable facts they explicitly want remembered

Do NOT save: one-off questions, small talk, things the assistant said, temporary states, guesses, or sensitive data (passwords, financial/health details, IDs, secrets).
Write each memory as one short third-person sentence starting with "The user". Use "slot" for single-valued facts (name, age, occupation, location, language) so they replace older values. Importance: 5 = core identity, 4 = strong preference/active project, 3 = useful, 1-2 = minor.
If an existing memory is now wrong, put its id in "forget".
Answer with JSON only: {"memories":[{"category":"...","content":"...","importance":3,"slot":null}],"forget":[]}. Return {"memories":[]} when nothing is worth saving.`;

/** Run rule-based extraction (always) and model-based extraction (if enabled and a provider is configured). */
export async function extractAndStore(opts: {
  userId: string;
  conversationId: string;
  userMessage: string;
  assistantMessage: string;
  useModel: boolean;
}) {
  const { userId, conversationId, userMessage } = opts;
  const ruleItems = extractRuleMemories(userMessage);
  let saved = await saveMemories(userId, ruleItems, "RULES", conversationId);

  if (!opts.useModel || !looksPersonal(userMessage)) return saved;
  const adapter = memoryAdapter();
  if (!adapter) return saved;

  const existing = await prisma.memory.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 40,
    select: { id: true, category: true, content: true },
  });
  const prompt = [
    "Existing memories:",
    existing.length ? existing.map((m) => `${m.id} [${m.category}] ${m.content}`).join("\n") : "(none)",
    "",
    "Latest exchange:",
    `USER: ${userMessage.slice(0, 4000)}`,
    `ASSISTANT: ${opts.assistantMessage.slice(0, 1500)}`,
  ].join("\n");

  try {
    const { text } = await complete(adapter, {
      model: adapter.model(),
      system: EXTRACTION_SYSTEM,
      turns: [{ role: "user", parts: [{ type: "text", text: prompt }] }],
      maxOutputTokens: 600,
      temperature: 0,
      signal: AbortSignal.timeout(30_000),
    });
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    const parsed = modelOutput.safeParse(JSON.parse(json || "{}"));
    if (!parsed.success) return saved;
    const items: ExtractedMemory[] = parsed.data.memories
      .filter((m) => !/\b(password|passcode|credit card|ssn|api key)\b/i.test(m.content))
      .map((m) => ({ category: m.category, content: m.content, importance: m.importance, slot: m.slot ?? undefined }));
    saved += await saveMemories(userId, items, "MODEL", conversationId);
    const forget = (parsed.data.forget ?? []).filter((id) => existing.some((e) => e.id === id));
    if (forget.length) await prisma.memory.deleteMany({ where: { userId, id: { in: forget } } });
  } catch (err) {
    console.warn("[memory] model extraction failed:", err instanceof Error ? err.message : err);
  }
  return saved;
}
