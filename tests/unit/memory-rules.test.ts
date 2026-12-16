import { describe, expect, it } from "vitest";
import { extractRuleMemories, normalizeMemory } from "@/lib/memory/rules";
import { queryTerms } from "@/lib/memory/service";

const contents = (s: string) => extractRuleMemories(s).map((m) => m.content);

describe("rule-based memory extraction", () => {
  it("handles the canonical example", () => {
    const m = extractRuleMemories("My name is Alex and I am learning programming.");
    expect(m.map((x) => x.content)).toEqual(["The user's name is Alex.", "The user is learning programming."]);
    expect(m[0].slot).toBe("name");
    expect(m[0].category).toBe("IDENTITY");
    expect(m[1].category).toBe("GOAL");
  });
  it("captures projects, preferences, occupation and location", () => {
    expect(contents("I'm working on a budgeting app in React.")).toContain("The user is working on a budgeting app in React.");
    expect(contents("I prefer short answers with examples.")).toContain("The user prefers short answers with examples.");
    expect(contents("I'm a high school teacher.")).toContain("The user is a high school teacher.");
    expect(contents("I live in Lisbon.")).toContain("The user lives in / is from Lisbon.");
    expect(contents("Please remember that my exam is on June 3rd.")).toContain("The user asked you to remember: my exam is on June 3rd.");
  });
  it("ignores questions, hypotheticals and secrets", () => {
    expect(extractRuleMemories("What if my name is Bob?")).toEqual([]);
    expect(extractRuleMemories("Imagine I live in Paris.")).toEqual([]);
    expect(extractRuleMemories("Remember that my password is hunter2.")).toEqual([]);
    expect(extractRuleMemories("Can you help me with this equation?")).toEqual([]);
    expect(extractRuleMemories("Solve 2x + 5 = 19")).toEqual([]);
  });
  it("normalises slot facts to a single key", () => {
    expect(normalizeMemory({ content: "The user's name is Alex.", slot: "name" })).toBe("slot:name");
    expect(normalizeMemory({ content: "The user likes Tea!" })).toBe("the user likes tea");
  });
  it("builds safe full-text query terms", () => {
    expect(queryTerms("What's my project's name? DROP TABLE users; -- 'x'")).toEqual(["project", "name", "drop", "table", "users"]);
  });
});
