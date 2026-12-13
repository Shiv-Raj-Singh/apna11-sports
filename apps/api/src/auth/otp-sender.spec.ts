import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { DeliveryFailed, EmailOtpSender } from "./otp-sender";

describe("EmailOtpSender (AUTH-021.4)", () => {
  beforeEach(() => {
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_SENDER;
    delete process.env.SMTP_URL;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends via Brevo HTTPS API when BREVO_API_KEY is set", async () => {
    process.env.BREVO_API_KEY = "key-x";
    process.env.BREVO_SENDER = "Apna11 Sports <noreply@apna11.test>";
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    await new EmailOtpSender().send("user@x.com", "123456");

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("key-x");
    const body = JSON.parse(init.body as string);
    expect(body.sender).toEqual({ name: "Apna11 Sports", email: "noreply@apna11.test" });
    expect(body.to).toEqual([{ email: "user@x.com" }]);
    expect(body.textContent).toContain("123456");
  });

  it("bare sender address falls back to the default name", async () => {
    process.env.BREVO_API_KEY = "key-x";
    process.env.BREVO_SENDER = "noreply@apna11.test";
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    await new EmailOtpSender().send("u@x.com", "000000");
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.sender.email).toBe("noreply@apna11.test");
    expect(body.sender.name).toBe("Apna11 Sports");
  });

  it("brevo non-2xx throws DeliveryFailed", async () => {
    process.env.BREVO_API_KEY = "bad-key";
    process.env.BREVO_SENDER = "noreply@apna11.test";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    await expect(new EmailOtpSender().send("u@x.com", "000000")).rejects.toThrow(DeliveryFailed);
  });

  it("key set without sender throws DeliveryFailed (config error, not silent fallback)", async () => {
    process.env.BREVO_API_KEY = "key-x";
    await expect(new EmailOtpSender().send("u@x.com", "000000")).rejects.toThrow(DeliveryFailed);
  });

  it("a hung provider rejects instead of stalling the request", async () => {
    vi.useFakeTimers();
    process.env.BREVO_API_KEY = "key-x";
    process.env.BREVO_SENDER = "noreply@apna11.test";
    vi.stubGlobal("fetch", vi.fn().mockImplementation((_u: string, init: RequestInit) =>
      new Promise((_res, rej) => init.signal?.addEventListener("abort", () => rej(new DOMException("Aborted", "AbortError")))),
    ));
    const p = new EmailOtpSender().send("u@x.com", "000000");
    const assertion = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(11_000);
    await assertion;
    vi.useRealTimers();
  });
});
