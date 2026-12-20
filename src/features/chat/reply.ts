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
    if (href.startsWith("//")) continue;
    if (match.index > last) parts.push({ kind: "text", text: text.slice(last, match.index) });
    parts.push({ kind: "link", label: match[1], href });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}
