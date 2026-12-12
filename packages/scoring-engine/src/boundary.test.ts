import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * NFR-006 / KB-ENG-PRINCIPLES #4: scoring-engine is pure — zero runtime
 * imports (no Prisma, HTTP, sockets, node builtins, node_modules).
 */
describe("scoring-engine dependency boundary", () => {
  const src = join(__dirname);
  const files = readdirSync(src).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));

  it("NFR-006: no runtime imports in any source file", () => {
    for (const file of files) {
      const code = readFileSync(join(src, file), "utf8");
      const lines = code.split("\n");
      const external = lines.filter(
        (l) =>
          (/^\s*import\s+(?!type\b)/.test(l) || /require\(/.test(l)) &&
          !/from\s+["']\./.test(l) && !/require\(["']\./.test(l),
      );
      expect(external, `${file}: ${external.join(",")}`).toEqual([]);
    }
  });
});
