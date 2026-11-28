import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  fileURLToPath(new URL("./Tracker.jsx", import.meta.url)),
  "utf8"
);

describe("Tracker save dependencies", () => {
  it("imports every AniList helper the save path calls", () => {
    const imported =
      source.match(/import \{([^}]+)\} from "\.\.\/lib\/anilist";/)?.[1] || "";
    const called = new Set(
      [...source.matchAll(/\b(enrich|needsEnrichment)\s*\(/g)].map((match) => match[1])
    );

    expect(called.has("enrich")).toBe(true);
    for (const name of called) {
      expect(imported).toContain(name);
    }
  });
});
