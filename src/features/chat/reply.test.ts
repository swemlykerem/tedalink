import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Reply } from "./ChatPanel";
import { parseReply } from "./reply";

describe("parseReply", () => {
  it("labels demo order numbers without rewriting link destinations", () => {
    expect(parseReply("po-41 [po-41](/deliveries?order=po-41)")).toEqual([
      { kind: "text", text: "Sipariş 41 " },
      { kind: "link", label: "Sipariş 41", href: "/deliveries?order=po-41" },
    ]);
  });

  it("renders emphasis, line breaks, bullets and local links as safe React nodes", () => {
    const text = "Bugün\n**İki sipariş**\n- **Koli** [Alternatif bul](/assistant)\n* <img src=x> *a*\n[**Aç**](/\\outside.test)";
    const html = renderToStaticMarkup(createElement(Reply, { text, onNavigate: () => {} }));
    expect(html).toContain("Bugün\n<strong>İki sipariş</strong>");
    expect(html).toContain("<strong>Koli</strong>");
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html).toContain('href="/assistant"');
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toMatch(/\*|<img|href="\/\\/);
  });

  it("turns in-app links into link parts", () => {
    expect(parseReply("Bak: [Alternatif bul](/assistant?qty=2000) hemen.")).toEqual([
      { kind: "text", text: "Bak: " },
      { kind: "link", label: "Alternatif bul", href: "/assistant?qty=2000" },
      { kind: "text", text: " hemen." },
    ]);
  });

  it("keeps outside links as text", () => {
    expect(parseReply("[x](https://example.com) ve [y](//evil.test)")).toEqual([
      { kind: "text", text: "[x](https://example.com) ve [y](//evil.test)" },
    ]);
  });
});
