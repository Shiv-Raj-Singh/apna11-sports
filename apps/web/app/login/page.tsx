"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ApiError, auth } from "../lib/auth";
import { t } from "../lib/strings";

/** AUTH-001 login: phone → OTP → session. Dev OTP code is 123456. */
function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/score";
  const [phone, setPhone] = useState("+91");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step === "phone") {
        await auth.requestOtp(phone.trim());
        setStep("otp");
      } else {
        await auth.verifyOtp(phone.trim(), code.trim());
        router.replace(next);
        return;
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm pt-10">
      <h1 className="text-2xl font-bold text-slate-100">{t("auth.signIn")}</h1>
      <p className="mt-1 text-sm text-slate-400">{t("auth.sub")}</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        {step === "phone" ? (
          <label className="block">
            <span className="text-sm text-slate-400">{t("auth.phone")}</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919900000098"
              required
              autoFocus
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-lg text-slate-100 focus:border-amber-500 focus:outline-none"
            />
          </label>
        ) : (
          <label className="block">
            <span className="text-sm text-slate-400">{t("auth.code")} · {phone}</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              required
              autoFocus
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-center text-2xl tracking-[0.5em] text-slate-100 focus:border-amber-500 focus:outline-none"
            />
          </label>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-amber-500 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "…" : t(step === "phone" ? "auth.send" : "auth.verify")}
        </button>
        {step === "otp" && (
          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setError("");
            }}
            className="w-full text-sm text-slate-400 hover:text-slate-200"
          >
            {t("auth.changePhone")}
          </button>
        )}
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
