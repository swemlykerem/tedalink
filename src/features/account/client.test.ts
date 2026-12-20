import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { getMembers, inviteMember } from "./team-data";
import { loadSessions } from "./Security";
import { getCompany } from "./organization";

const mockFetch = vi.hoisted(() => {
  const mock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", mock);
  return mock;
});
beforeEach(() => { mockFetch.mockReset(); });
afterAll(() => vi.unstubAllGlobals());

it("sends the custom role unchanged through Better Auth", async () => {
  mockFetch.mockResolvedValueOnce(Response.json({ id: "i1" }));
  await inviteMember("o1", "a@example.test", "manager");
  const [path, options] = mockFetch.mock.calls[0];
  expect(String(path)).toContain("/api/auth/organization/invite-member");
  expect(JSON.parse(String(options?.body))).toEqual({ organizationId: "o1", role: "manager", email: "a@example.test" });
});

it("reads all member pages and uses the explicit organization for company details", async () => {
  mockFetch.mockResolvedValueOnce(Response.json({ members: [{ id: "a" }], total: 2 }))
    .mockResolvedValueOnce(Response.json({ members: [{ id: "b" }], total: 2 }))
    .mockResolvedValueOnce(Response.json({ id: "o1", city: "Bursa" }));
  expect(await getMembers("o1")).toEqual([{ id: "a" }, { id: "b" }]);
  expect(String(mockFetch.mock.calls[1][0])).toContain("offset=1");
  expect((await getCompany("o1")).city).toBe("Bursa");
  expect(String(mockFetch.mock.calls[2][0])).toContain("organizationId=o1");
});

it("marks the current session by id and presents only display data", async () => {
  const session = { id: "a", userAgent: "Android Chrome/1", updatedAt: "2026-12-20T00:00:00Z" };
  mockFetch.mockImplementation(async (path) => Response.json(String(path).includes("get-session")
    ? { session } : [{ ...session, id: "b" }, session]));
  const list = await loadSessions();
  expect(list[0]).toEqual({ current: true, id: "a", last: expect.stringContaining("20 Ara 2026"), device: "Chrome · Android" });
  expect(list[1].current).toBe(false);
});
