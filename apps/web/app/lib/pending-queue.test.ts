import { beforeEach, describe, expect, it, vi } from "vitest";
import { drain, enqueue, queueSize, withRetry } from "./pending-queue";
import type { DeliveryPayload } from "./auth";

const storage = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, v),
  removeItem: (k: string) => void storage.delete(k),
});

const ball = (id: string): DeliveryPayload => ({
  idempotencyKey: id, expectedVersion: 1, innings: 1, over: 0, ball: 1,
  strikerId: "s", nonStrikerId: "n", bowlerId: "b", runsOffBat: 1,
});

describe("withRetry (RES-002)", () => {
  it("succeeds first try without retrying", async () => {
    const fn = vi.fn(async () => 42);
    expect(await withRetry(fn)).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries transient failures with a cap", async () => {
    const fn = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(withRetry(fn)).rejects.toThrow("fetch failed");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("never retries non-transient 4xx", async () => {
    class E extends Error {
      status = 400;
    }
    const fn = vi.fn(async () => {
      throw new E("bad");
    });
    await expect(withRetry(fn)).rejects.toThrow("bad");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("pending queue (RES-007)", () => {
  beforeEach(() => storage.clear());

  it("enqueue dedupes by idempotency key", () => {
    enqueue("m1", ball("k1"));
    enqueue("m1", ball("k1"));
    enqueue("m1", ball("k2"));
    expect(queueSize("m1")).toBe(2);
  });

  it("drain sends oldest-first and empties the queue", async () => {
    enqueue("m1", ball("k1"));
    enqueue("m1", ball("k2"));
    const sent: string[] = [];
    const left = await drain("m1", async (p) => {
      sent.push(p.idempotencyKey);
    });
    expect(sent).toEqual(["k1", "k2"]);
    expect(left).toBe(0);
    expect(queueSize("m1")).toBe(0);
  });

  it("drain stops on transient failure, drops on 4xx", async () => {
    enqueue("m1", ball("k1"));
    enqueue("m1", ball("k2"));
    enqueue("m1", ball("k3"));
    class Bad extends Error {
      status = 422;
    }
    const left = await drain("m1", async (p) => {
      if (p.idempotencyKey === "k1") throw new Bad("stale");
      if (p.idempotencyKey === "k2") throw new TypeError("offline");
    });
    // k1 dropped as stale, k2 + k3 remain queued
    expect(left).toBe(2);
    expect(queueSize("m1")).toBe(2);
  });
});
