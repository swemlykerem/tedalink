import { describe, expect, it } from "vitest";
import { parseReply } from "./reply";

describe("parseReply", () => {
  it("turns in-app links into link parts", () => {
    expect(parseReply("Bak: [B planı](/assistant?qty=2000) hemen.")).toEqual([
      { kind: "text", text: "Bak: " },
      { kind: "link", label: "B planı", href: "/assistant?qty=2000" },
      { kind: "text", text: " hemen." },
    ]);
  });

  it("keeps outside links as text", () => {
    expect(parseReply("[x](https://example.com) ve [y](//evil.test)")).toEqual([
      { kind: "text", text: "[x](https://example.com) ve [y](//evil.test)" },
    ]);
  });
});
