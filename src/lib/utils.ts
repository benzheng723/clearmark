import { type ClassValue, clsx } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function countWords(text: string): number {
  if (!text.trim()) return 0;
  // Count Chinese characters individually, English words by spaces
  const chinese = text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  const chineseCount = chinese ? chinese.length : 0;
  // Remove Chinese chars, then count remaining words
  const withoutChinese = text.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ");
  const englishWords = withoutChinese
    .split(/\s+/)
    .filter((w) => w.length > 0);
  return chineseCount + englishWords.length;
}

export function hashContent(content: string): string {
  // Simple hash for browser - will use SHA-256 on server
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash.toString(36);
}
