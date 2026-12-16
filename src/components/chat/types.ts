export type ProviderId = "OPENAI" | "GEMINI" | "ANTHROPIC" | "MOCK";
export type Provider = { id: ProviderId; label: string; vendor: string; model: string; available: boolean; vision: boolean; reason?: string };
export type Balance = { weekly: number; bonus: number; available: number; weeklyAllowance: number; totalUsed: number; nextResetAt: string };
export type Attachment = { id: string; originalName: string; width?: number; height?: number; previewUrl?: string; uploading?: boolean; error?: string; localId?: string };
export type ChatMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  provider?: ProviderId | null;
  model?: string | null;
  creditCost?: number | null;
  attachments?: Attachment[];
  streaming?: boolean;
  error?: string;
};
export type ConversationSummary = { id: string; title: string; provider: ProviderId | null; updatedAt: string };
export type MemoryEntry = { id: string; category: "IDENTITY" | "PREFERENCE" | "PROJECT" | "FACT" | "GOAL"; content: string; importance: number; source: string; updatedAt: string };
