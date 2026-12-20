import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { expect, it } from "vitest";

it("keeps the retired name out of feature and app messages", () => {
  const files = ["src/features", "src/app"].flatMap(root =>
    readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter(file => basename(file) === "messages.ts")
      .map(file => join(root, file)),
  );
  expect(files.length).toBeGreaterThan(0);
  expect(files.filter(file => /b plan/i.test(readFileSync(file, "utf8")))).toEqual([]);
});
