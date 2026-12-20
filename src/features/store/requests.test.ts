import { expect, it, vi } from "vitest";
import { apiJson, ApiRequestError } from "@/lib/client";
import { item } from "./fixtures";
import { sendBasket, sendRequest } from "./requests";

vi.mock("@/lib/client", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/client")>(), apiJson: vi.fn(),
}));

it("finishes one line before starting another and continues after a failure", async () => {
  const events: string[] = [];
  const lines = [item, { ...item, supplierId: "s2" }, { ...item, supplierId: "s3" }];
  vi.mocked(apiJson).mockResolvedValueOnce({}).mockRejectedValueOnce(new ApiRequestError("Hata", 400))
    .mockResolvedValueOnce({});
  await sendBasket(lines,
    (line) => events.push(`start ${line.supplierId}`),
    (line, error) => events.push(`${error ?? "ok"} ${line.supplierId}`),
  );
  expect(events).toEqual(["start s1", "ok s1", "start s2", "Hata s2", "start s3", "ok s3"]);
  expect(apiJson).toHaveBeenCalledTimes(3);
  expect(apiJson).toHaveBeenCalledWith("/api/availability-requests", {
    body: { supplierId: "s2", materialId: "m1", qty: item.qty, neededBy: item.neededBy },
  });
});

it("shows a Turkish message for a connection failure", async () => {
  vi.mocked(apiJson).mockRejectedValueOnce(new Error("Failed to fetch"));
  expect(await sendRequest(item)).toBe("Talep gönderilemedi.");
});
