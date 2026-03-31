import { describe, it, expect } from "vitest";
import { countWords, hashContent, cn } from "./utils";

describe("countWords", () => {
  it("returns 0 for empty string", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
  });

  it("counts English words", () => {
    expect(countWords("hello world")).toBe(2);
    expect(countWords("one two three four")).toBe(4);
  });

  it("counts Chinese characters", () => {
    expect(countWords("你好世界")).toBe(4);
    expect(countWords("这是一个测试")).toBe(6);
  });

  it("counts mixed Chinese and English", () => {
    expect(countWords("hello 你好 world 世界")).toBe(6);
  });

  it("handles special characters", () => {
    expect(countWords("hello, world!")).toBe(2);
  });
});

describe("hashContent", () => {
  it("returns consistent hash for same input", () => {
    const h1 = hashContent("hello");
    const h2 = hashContent("hello");
    expect(h1).toBe(h2);
  });

  it("returns different hash for different input", () => {
    const h1 = hashContent("hello");
    const h2 = hashContent("world");
    expect(h1).not.toBe(h2);
  });

  it("returns base-36 string", () => {
    const h = hashContent("test");
    expect(h).toMatch(/^-?[a-z0-9]+$/);
  });
});

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("foo", "bar")).toBe("foo bar");
  });

  it("handles conditional classes", () => {
    expect(cn("base", false && "hidden", "visible")).toBe("base visible");
  });

  it("handles undefined and null", () => {
    expect(cn("base", undefined, null, "end")).toBe("base end");
  });
});
