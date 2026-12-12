import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const schema = readFileSync(join(__dirname, "../prisma/schema.prisma"), "utf8");
const deliveryBlock = schema.slice(schema.indexOf("model Delivery"), schema.indexOf('@@map("deliveries")'));

describe("NFR-010 schema invariants (SPEC-DB)", () => {
  it("deliveries.idempotency_key is unique", () => {
    expect(deliveryBlock).toMatch(/idempotencyKey\s+String\s+@unique/);
  });

  it("deliveries are append-only (no updated_at / deleted_at)", () => {
    expect(deliveryBlock).not.toMatch(/updatedAt|deletedAt/);
  });

  it("no cascade deletes anywhere in schema", () => {
    expect(schema).not.toMatch(/onDelete:\s*Cascade/);
  });

  it("matches pin rules profile (RULE-014)", () => {
    const matchBlock = schema.slice(schema.indexOf("model Match"), schema.indexOf('@@map("matches")'));
    expect(matchBlock).toMatch(/rulesProfileId\s+String/);
  });
});
