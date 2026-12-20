import { expect, it } from "vitest";
import { compareWithWaiting } from "./plan-b";
import type { Baseline, Candidate } from "./types";

const baseline: Baseline = {
  supplierId: "s0", supplierName: "A", expectedDelayDays: 1, expectedDowntimeCostTry: 1000,
};
const candidate = (costTry: number) => ({ expectedDowntimeCostTry: 800, freight: { costTry } } as Candidate);

it("keeps the highest ranked alternative that beats waiting, even if it is not first", () => {
  const candidates = [candidate(250), candidate(150), candidate(100)];
  expect(compareWithWaiting({ baseline, candidates })).toEqual({
    wait: false, alternative: candidates[1], costTry: 950,
  });
});

it("compares the cheapest switch with waiting and waits on a tie", () => {
  const candidates = [candidate(300), candidate(200)];
  expect(compareWithWaiting({ baseline, candidates })).toEqual({
    wait: true, alternative: candidates[1], costTry: 1000,
  });
  expect(compareWithWaiting({ baseline: null, candidates })).toBeNull();
  expect(compareWithWaiting({ baseline, candidates: [] })).toBeNull();
});
