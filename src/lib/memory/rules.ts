/**
 * Deterministic memory extraction. Runs on every user message, costs nothing
 * and works without any AI provider. It only fires on clear first-person
 * statements; everything else is left to the model-based extractor.
 */
export type MemoryCategoryName = "IDENTITY" | "PREFERENCE" | "PROJECT" | "FACT" | "GOAL";

export type ExtractedMemory = {
  category: MemoryCategoryName;
  content: string;
  importance: number; // 1–5
  slot?: string; // single-valued facts (name, age, …) replace older values
};

const SENSITIVE = /\b(password|passcode|pin|ssn|social security|credit card|card number|cvv|iban|api key|secret key|token)\b/i;

const clean = (s: string) =>
  s.trim().replace(/^[\s"'“”]+|[\s"'“”.,;:!]+$/g, "").replace(/\s+/g, " ").slice(0, 160);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Words that signal a clause boundary — we stop captures there.
const STOP = String.raw`(?=\s*(?:[.,;!?]|\band\s+(?:i|i'm|im|my|we)\b|\bbut\b|\bbecause\b|\bso\b|$))`;
const STOP_AND = String.raw`(?=\s*(?:[.,;!?]|\band\b|\bbut\b|\bbecause\b|\bso\b|$))`;

type Rule = { re: RegExp; build: (m: RegExpMatchArray) => ExtractedMemory | null };

const NOT_NAMES = /^(not|so|very|really|just|here|back|sorry|fine|good|ok|okay|tired|learning|working|trying|a|an|the|going|looking)$/i;

const rules: Rule[] = [
  {
    re: new RegExp(String.raw`\b(?:my name is|my name's|call me|i go by)\s+([A-Za-zÀ-ÿ'’-]+(?:\s+[A-Z][A-Za-zÀ-ÿ'’-]+)?)` + STOP_AND, "i"),
    build: (m) => (NOT_NAMES.test(m[1]) ? null : { category: "IDENTITY", content: `The user's name is ${cap(clean(m[1]))}.`, importance: 5, slot: "name" }),
  },
  {
    re: /\b(?:[Ii] am|[Ii]'m|[Ii]m)\s+([A-Z][a-zÀ-ÿ'-]+)(?=\s*(?:[.,;!]|\band\b|$))/,
    build: (m) => (NOT_NAMES.test(m[1]) ? null : { category: "IDENTITY", content: `The user's name is ${clean(m[1])}.`, importance: 5, slot: "name" }),
  },
  {
    re: /\b(?:i am|i'm|im)\s+(\d{1,3})\s*(?:years?\s*old|yo|y\/o)\b/i,
    build: (m) => (Number(m[1]) > 2 && Number(m[1]) < 120 ? { category: "IDENTITY", content: `The user is ${m[1]} years old.`, importance: 3, slot: "age" } : null),
  },
  {
    re: new RegExp(String.raw`\b(?:i am|i'm|im)\s+(?:currently\s+)?(?:learning|studying|taking a course (?:in|on))\s+(.+?)` + STOP, "i"),
    build: (m) => ({ category: "GOAL", content: `The user is learning ${clean(m[1])}.`, importance: 4 }),
  },
  {
    re: new RegExp(String.raw`\b(?:i want to|i'd like to|i would like to|my goal is to|i'm trying to|i am trying to)\s+(learn|become|get better at|master|pass|build|start)\s+(.+?)` + STOP, "i"),
    build: (m) => ({ category: "GOAL", content: `The user wants to ${m[1].toLowerCase()} ${clean(m[2])}.`, importance: 3 }),
  },
  {
    re: new RegExp(String.raw`\b(?:i am|i'm|im)\s+(?:currently\s+)?(?:working on|building|developing|writing|making)\s+(.+?)` + STOP, "i"),
    build: (m) => ({ category: "PROJECT", content: `The user is working on ${clean(m[1])}.`, importance: 4 }),
  },
  {
    re: new RegExp(String.raw`\bmy (?:current |side |main )?project is\s+(.+?)` + STOP, "i"),
    build: (m) => ({ category: "PROJECT", content: `The user's project is ${clean(m[1])}.`, importance: 4 }),
  },
  {
    re: new RegExp(String.raw`\b(?:i work as|i am working as|i'm working as)\s+(?:an?\s+)?(.+?)` + STOP, "i"),
    build: (m) => ({ category: "IDENTITY", content: `The user works as ${aOrAn(clean(m[1]))}.`, importance: 4, slot: "occupation" }),
  },
  {
    re: new RegExp(String.raw`\bi work (?:at|for)\s+(.+?)` + STOP, "i"),
    build: (m) => ({ category: "IDENTITY", content: `The user works at ${clean(m[1])}.`, importance: 3, slot: "employer" }),
  },
  {
    re: /\b(?:i am|i'm|im)\s+an?\s+((?:[a-z-]+\s){0,2}(?:student|teacher|developer|engineer|programmer|designer|doctor|nurse|lawyer|writer|artist|scientist|researcher|manager|founder|freelancer|accountant|analyst|architect|musician|parent|professor|tutor|consultant|beginner))\b/i,
    build: (m) => ({ category: "IDENTITY", content: `The user is ${aOrAn(clean(m[1]))}.`, importance: 4, slot: "occupation" }),
  },
  {
    re: new RegExp(String.raw`\b(?:i live in|i'm from|i am from|i'm based in|i am based in)\s+([A-Za-zÀ-ÿ][\wÀ-ÿ' -]+?)` + STOP, "i"),
    build: (m) => ({ category: "FACT", content: `The user lives in / is from ${cap(clean(m[1]))}.`, importance: 3, slot: "location" }),
  },
  {
    re: new RegExp(String.raw`\b(?:my (?:native|first|mother) (?:language|tongue) is|i speak)\s+([A-Za-zÀ-ÿ ,]+?)` + STOP_AND, "i"),
    build: (m) => ({ category: "IDENTITY", content: `The user speaks ${clean(m[1])}.`, importance: 3, slot: "language" }),
  },
  {
    re: new RegExp(String.raw`\bmy favou?rite\s+([a-z ]{2,30}?)\s+(?:is|are)\s+(.+?)` + STOP, "i"),
    build: (m) => ({ category: "PREFERENCE", content: `The user's favourite ${clean(m[1]).toLowerCase()} is ${clean(m[2])}.`, importance: 3, slot: `favourite:${clean(m[1]).toLowerCase()}` }),
  },
  {
    re: new RegExp(String.raw`\bi (?:really )?(prefer|like|love|enjoy)\s+(?!to know|it when you\b|that\b|this\b|it\b|you\b)(.+?)` + STOP, "i"),
    build: (m) => ({ category: "PREFERENCE", content: `The user ${m[1].toLowerCase() === "prefer" ? "prefers" : m[1].toLowerCase() + "s"} ${clean(m[2])}.`, importance: 3 }),
  },
  {
    re: new RegExp(String.raw`\bi (?:really )?(?:don't|do not|dont) (?:like|enjoy|want)\s+(?!to know|that\b|this\b|it\b|you\b)(.+?)` + STOP, "i"),
    build: (m) => ({ category: "PREFERENCE", content: `The user does not like ${clean(m[1])}.`, importance: 3 }),
  },
  {
    re: new RegExp(String.raw`\b(?:please\s+)?(?:always|from now on)\s+(answer|reply|respond|explain|write|use|keep)\s+(.+?)` + STOP_AND, "i"),
    build: (m) => ({ category: "PREFERENCE", content: `The user wants you to always ${m[1].toLowerCase()} ${clean(m[2])}.`, importance: 4 }),
  },
  {
    re: /\b(?:please\s+)?(?:remember|don't forget|do not forget|keep in mind|note)\s+(?:that\s+)?(.{4,200}?)(?:[.!]|$)/i,
    build: (m) => ({ category: "FACT", content: `The user asked you to remember: ${clean(m[1])}.`, importance: 4 }),
  },
];

function aOrAn(phrase: string) {
  if (/^(a|an|the)\s/i.test(phrase)) return phrase;
  return (/^[aeiou]/i.test(phrase) ? "an " : "a ") + phrase;
}

export function extractRuleMemories(message: string): ExtractedMemory[] {
  const out: ExtractedMemory[] = [];
  const sentences = message.replace(/\r/g, "").replace(/[’‘]/g, "'").split(/(?<=[.!?\n])\s+/).map((s) => s.trim()).filter(Boolean);
  for (const sentence of sentences) {
    if (sentence.endsWith("?") || SENSITIVE.test(sentence) || sentence.length > 600) continue;
    // Hypotheticals and reported speech are not facts about the user.
    if (/\b(if|imagine|pretend|suppose|what if|let's say|he said|she said|they said)\b/i.test(sentence)) continue;
    for (const rule of rules) {
      const m = sentence.match(rule.re);
      if (!m) continue;
      const mem = rule.build(m);
      if (mem && mem.content.length > 18 && !out.some((o) => o.content === mem.content || (o.slot && o.slot === mem.slot))) out.push(mem);
    }
  }
  return out.slice(0, 6);
}

/** Normalised key used for de-duplication (slot facts share one key per slot). */
export function normalizeMemory(m: { content: string; slot?: string }): string {
  if (m.slot) return `slot:${m.slot}`.slice(0, 500);
  return m.content.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim().slice(0, 500);
}

/** Cheap gate: is the message worth sending to the model-based extractor? */
export function looksPersonal(message: string): boolean {
  if (message.length < 12) return false;
  return /\b(i|i'm|im|i've|i'd|my|mine|me|we|our|remember|prefer|always)\b/i.test(message);
}
