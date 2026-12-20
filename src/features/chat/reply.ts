import { orderLabel } from "@/features/portal/messages";

// Splits an assistant reply into text and in-app links. Only [label](/path) links to the app's
// own pages become links; anything else stays plain text.
export type ReplyPart = { kind: "text"; text: string } | { kind: "link"; label: string; href: string };

const LINK = /\[([^\]\n]{1,80})\]\((\/[^)\s]*)\)/g;

export function parseReply(text: string): ReplyPart[] {
  const parts: ReplyPart[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const href = match[2];
    // "//host" would leave the app.
    if (href.startsWith("//") || href.includes("\\")) continue;
    if (match.index > last) parts.push({ kind: "text", text: text.slice(last, match.index) });
    parts.push({ kind: "link", label: match[1], href });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts.map(part => part.kind === "text"
    ? { ...part, text: part.text.replace(/\bpo-\d+\b/g, orderLabel) }
    : { ...part, label: part.label.replace(/\bpo-\d+\b/g, orderLabel) });
}

export function replyBlocks(text: string) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const bullet = /^\s*[-*•]\s+/.exec(line);
    const last = blocks.at(-1);
    const content = bullet ? line.slice(bullet[0].length) : line;
    if (last && last.list === Boolean(bullet)) last.lines.push(content);
    else blocks.push({ list: Boolean(bullet), lines: [content] });
  }
  return blocks;
}
