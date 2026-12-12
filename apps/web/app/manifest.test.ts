import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const pub = join(__dirname, "../public");

describe("NFR-004 PWA manifest", () => {
  const manifest = JSON.parse(readFileSync(join(pub, "manifest.webmanifest"), "utf8"));

  it("NFR-004: declares installable fields", () => {
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
  });

  it("NFR-004: every referenced icon file exists", () => {
    for (const icon of manifest.icons) {
      expect(existsSync(join(pub, icon.src)), icon.src).toBe(true);
    }
  });
});
