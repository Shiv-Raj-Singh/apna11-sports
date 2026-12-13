"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, auth } from "../lib/auth";
import { t } from "../lib/strings";

const input =
  "mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-base text-slate-100 focus:border-amber-500 focus:outline-none";
const btn =
  "w-full rounded-lg bg-amber-500 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50";

/** AUTH-020: forgot password — OTP to mobile or email, then new password. */
export default function ForgotPage() {
  const [identifier, setIdentifier] = useState("");
  const [channel, setChannel] = useState<"mobile" | "email">("mobile");
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [delivery, setDelivery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await auth.forgotPassword(identifier.trim(), channel);
      setDelivery(r.delivery ?? "");
      setStep("reset");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await auth.resetPassword(identifier.trim(), code.trim(), password);
      setStep("done");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm pt-10">
      <h1 className="text-2xl font-bold text-slate-100">{t("forgot.title")}</h1>
      <p className="mt-1 text-sm text-slate-400">{t("forgot.sub")}</p>

      {step === "request" && (
        <form onSubmit={request} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm text-slate-400">{t("auth.identifier")}</span>
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoFocus placeholder={t("auth.identifierHint")} className={input} />
          </label>
          <fieldset>
            <legend className="text-sm text-slate-400">{t("forgot.channel")}</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["mobile", "email"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  className={`rounded-lg border py-2 text-sm font-semibold ${
                    channel === c ? "border-amber-500 bg-amber-950/30 text-amber-300" : "border-slate-800 text-slate-400"
                  }`}
                >
                  {t(`forgot.channel.${c}`)}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className={btn}>
            {busy ? "…" : t("forgot.send")}
          </button>
        </form>
      )}

      {step === "reset" && (
        <form onSubmit={reset} className="mt-6 space-y-4">
          <p className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-300">
            {delivery === "email" ? t("auth.sentEmail") : delivery === "sms" ? t("auth.sentSms") : t("auth.sentOrganizer")}
          </p>
          <label className="block">
            <span className="text-sm text-slate-400">{t("auth.code")}</span>
            <input type="text" inputMode="numeric" pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value)} required autoFocus className={`${input} text-center text-2xl tracking-[0.5em]`} />
          </label>
          <label className="block">
            <span className="text-sm text-slate-400">{t("forgot.newPassword")}</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} className={input} />
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className={btn}>
            {busy ? "…" : t("forgot.reset")}
          </button>
        </form>
      )}

      {step === "done" && (
        <div className="mt-6 space-y-4">
          <p className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-300">
            {t("forgot.done")}
          </p>
          <Link href="/login" className="block text-center text-sm font-semibold text-amber-400 hover:text-amber-300">
            {t("register.backToLogin")}
          </Link>
        </div>
      )}
    </div>
  );
}
