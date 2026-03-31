import { htmlToMarkdown } from "./html-to-markdown";

/**
 * Export editor content as a Markdown file download.
 */
export function exportMarkdown(html: string, title: string): void {
  const markdown = htmlToMarkdown(html);
  const filename = `${sanitizeFilename(title || "untitled")}.md`;

  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();

  // Cleanup
  setTimeout(() => {
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 100);
}

/**
 * Export current page as PDF via browser print dialog.
 */
export function exportPDF(): void {
  window.print();
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/<[^>]*>/g, "")
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 100) || "untitled";
}
