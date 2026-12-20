import { beforeEach, describe, expect, it } from "vitest";
import { snapshot, setupTestDatabase } from "../test-db";
import { getOverview } from "../queries";
import { lookupOverview } from "./chat-tools";
import { chatByRules } from "./chat-fallback";

setupTestDatabase();

describe("chatByRules", () => {
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.EACHLABS_API_KEY;
  });

  const buyer = async (question: string) =>
    chatByRules(await snapshot(), { role: "buyer", supplierId: "s-inegol-ambalaj", question });

  it("lists the orders that need attention with Plan B links", async () => {
    const data = await snapshot();
    const { risks } = getOverview(data);
    const tool = lookupOverview(data);
    expect(tool.attentionCount).toBe(risks.length);
    expect(tool.ordersNeedingAttention.map(row => row.orderId)).toEqual(risks.map(row => row.orderId));
    const reply = await buyer("Dikkat isteyen siparişlerim neler?");
    expect(reply).toContain("Bugün " + risks.length + " sipariş seni bekliyor");
    expect(reply.match(/\[Alternatif bul\]/g)).toHaveLength(risks.length);
    expect(reply).toContain("Marmara Koli");
    expect(reply).toMatch(/\[Alternatif bul\]\(\/assistant\?materialId=m-koli/);
  });

  it("runs Plan B for a complete need and excludes the named supplier", async () => {
    const reply = await buyer("23 Aralık'a 2.000 koli lazım, Marmara yetiştiremiyor");
    expect(reply).toContain("Öneri:");
    expect(reply).toContain("excludeSupplierId=s-marmara-koli");
  });

  it.each(["alternatif bul", "B planı bul"])("asks for missing details without echoing the question: %s", async question => {
    const reply = await buyer(`koli için ${question}`);
    expect(reply).not.toMatch(/b plan/i);
    expect(reply).toContain("miktarı, tarihi");
    expect(reply).toContain("[Tedarik Asistanı](/assistant)");
  });

  it("answers a supplier only about its own panel", async () => {
    const reply = await chatByRules(await snapshot(), { role: "supplier", supplierId: "s-inegol-ambalaj", question: "Puanım neden bu?" });
    expect(reply).toContain("supplierId=s-inegol-ambalaj");
    expect(reply).not.toContain("Marmara");
  });
});
