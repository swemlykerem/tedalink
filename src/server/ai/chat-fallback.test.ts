import { beforeEach, describe, expect, it } from "vitest";
import { snapshot, setupTestDatabase } from "../test-db";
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
    const reply = await buyer("Dikkat isteyen siparişlerim neler?");
    expect(reply).toContain("Marmara Koli");
    expect(reply).toMatch(/\[B planı\]\(\/assistant\?materialId=m-koli/);
  });

  it("runs Plan B for a complete need and excludes the named supplier", async () => {
    const reply = await buyer("23 Aralık'a 2.000 koli lazım, Marmara yetiştiremiyor");
    expect(reply).toContain("Öneri:");
    expect(reply).toContain("excludeSupplierId=s-marmara-koli");
  });

  it("asks for what a Plan B question misses", async () => {
    expect(await buyer("koli lazım, B planı bul")).toContain("miktarı, tarihi");
  });

  it("answers a supplier only about its own panel", async () => {
    const reply = await chatByRules(await snapshot(), { role: "supplier", supplierId: "s-inegol-ambalaj", question: "Puanım neden bu?" });
    expect(reply).toContain("supplierId=s-inegol-ambalaj");
    expect(reply).not.toContain("Marmara");
  });
});
