import { describe, it, expect } from "vitest";
import { SCORING_SYSTEM_PROMPT, RESTRUCTURE_SYSTEM_PROMPT, KNOWLEDGE_SYSTEM_PROMPT, COMPLETION_SYSTEM_PROMPT, buildCompletionPrompt, buildCommandPrompt } from "./prompts";

describe("Prompt templates", () => {
  it("SCORING_SYSTEM_PROMPT contains both layers", () => {
    expect(SCORING_SYSTEM_PROMPT).toContain("Expression Quality");
    expect(SCORING_SYSTEM_PROMPT).toContain("Engineering Challenge");
    expect(SCORING_SYSTEM_PROMPT).toContain("40%");
    expect(SCORING_SYSTEM_PROMPT).toContain("60%");
  });

  it("SCORING_SYSTEM_PROMPT requires JSON output with all dimensions", () => {
    expect(SCORING_SYSTEM_PROMPT).toContain('"clarity"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"completeness"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"structure"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"consistency"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"complexity"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"robustness"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"maintainability"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"feasibility"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"challenges"');
    expect(SCORING_SYSTEM_PROMPT).toContain('"overallScore"');
  });

  it("RESTRUCTURE_SYSTEM_PROMPT covers all issue types", () => {
    expect(RESTRUCTURE_SYSTEM_PROMPT).toContain('"duplication"');
    expect(RESTRUCTURE_SYSTEM_PROMPT).toContain('"crossover"');
    expect(RESTRUCTURE_SYSTEM_PROMPT).toContain('"drift"');
    expect(RESTRUCTURE_SYSTEM_PROMPT).toContain('"missing"');
    expect(RESTRUCTURE_SYSTEM_PROMPT).toContain("suggestedOutline");
  });

  it("KNOWLEDGE_SYSTEM_PROMPT covers all categories", () => {
    expect(KNOWLEDGE_SYSTEM_PROMPT).toContain('"research"');
    expect(KNOWLEDGE_SYSTEM_PROMPT).toContain('"best-practice"');
    expect(KNOWLEDGE_SYSTEM_PROMPT).toContain('"pattern"');
    expect(KNOWLEDGE_SYSTEM_PROMPT).toContain('"open-source"');
    expect(KNOWLEDGE_SYSTEM_PROMPT).toContain('"pitfall"');
    expect(KNOWLEDGE_SYSTEM_PROMPT).toContain("topicSummary");
  });

  it("COMPLETION_SYSTEM_PROMPT is concise and has correct rules", () => {
    expect(COMPLETION_SYSTEM_PROMPT).toContain("ClearMark");
    expect(COMPLETION_SYSTEM_PROMPT).toContain("continuation");
    expect(COMPLETION_SYSTEM_PROMPT.length).toBeLessThan(800);
  });
});

describe("buildCompletionPrompt", () => {
  it("includes context before cursor", () => {
    const result = buildCompletionPrompt("Some text", "");
    expect(result).toContain("Some text");
    expect(result).toContain("Text before cursor");
  });

  it("includes context after cursor when present", () => {
    const result = buildCompletionPrompt("before", "after");
    expect(result).toContain("Text after cursor");
    expect(result).toContain("after");
  });

  it("omits after-cursor section when empty", () => {
    const result = buildCompletionPrompt("before", "");
    expect(result).not.toContain("Text after cursor");
  });
});

describe("buildCommandPrompt", () => {
  it("includes selected text when provided", () => {
    const result = buildCommandPrompt("expand", "selected text", "full content");
    expect(result).toContain("Selected text");
    expect(result).toContain("selected text");
  });

  it("includes full document context", () => {
    const result = buildCommandPrompt("simplify", "", "full doc content");
    expect(result).toContain("Full document context");
    expect(result).toContain("full doc content");
  });

  it("truncates long content", () => {
    const longContent = "x".repeat(5000);
    const result = buildCommandPrompt("expand", "", longContent);
    expect(result).toContain("(truncated)");
  });

  it("uses correct prompt for each command", () => {
    const expand = buildCommandPrompt("expand", "text", "");
    expect(expand).toContain("Expand");

    const simplify = buildCommandPrompt("simplify", "text", "");
    expect(simplify).toContain("Simplify");
  });
});
