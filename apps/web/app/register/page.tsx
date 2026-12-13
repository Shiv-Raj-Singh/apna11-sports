"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ApiError, auth } from "../lib/auth";
import { t } from "../lib/strings";

const input =
  "mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-base text-slate-100 focus:border-amber-500 focus:outline-none";
const btn =
  "w-full rounded-lg bg-amber-500 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50";

type Step = "form" | "otp" | "payment" | "done";

/**
 * AUTH-018: register first — name, mobile, email, role, password ->
 * phone OTP verify -> viewer activates, paid roles go to payment step
 * (FEE-002/007/008: player ₹2, organizer ₹5).
 */
function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<Step>("form");
  const [form, setForm] = useState({
    name: "",
    phone: params.get("phone") ?? "+91",
    email: "",
    role: "player" as "viewer" | "player" | "organizer",
    password: "",
  });
  const [code, setCode] = useState("");
  const [delivery, setDelivery] = useState("");
  const [payment, setPayment] = useState<{ id: string; amountPaise: number } | null>(null);
  const [method, setMethod] = useState<"cash" | "upi_qr">("cash");
  const [refNote, setRefNote] = useState("");
  const [doneMsg, setDoneMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await auth.register({ ...form, phone: form.phone.trim(), email: form.email.trim() });
      setDelivery(r.delivery ?? "");
      setStep("otp");
    });
  };

  const submitOtp = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await auth.registerVerify(form.phone.trim(), code.trim());
      if (r.status === "active") {
        router.replace("/score");
        return;
      }
      if (r.paymentRequestId) {
        setPayment({ id: r.paymentRequestId, amountPaise: r.amountPaise ?? 0 });
        setStep("payment");
      }
    });
  };

  const submitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (!payment) return;
      const r = await auth.registerPayment({
        paymentRequestId: payment.id,
        method,
        ...(refNote.trim() ? { refNote: refNote.trim() } : {}),
      });
      setDoneMsg(r.message);
      setStep("done");
    });
  };

  const feeLabel = form.role === "player" ? "₹2" : form.role === "organizer" ? "₹5" : t("common.free");

  return (
    <div className="mx-auto max-w-sm pt-10">
      <h1 className="text-2xl font-bold text-slate-100">{t("register.title")}</h1>
      <p className="mt-1 text-sm text-slate-400">{t("register.sub")}</p>

      {step === "form" && (
        <form onSubmit={submitForm} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm text-slate-400">{t("register.name")}</span>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} className={input} />
          </label>
          <label className="block">
            <span className="text-sm text-slate-400">{t("register.phone")}</span>
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91…" required className={input} />
          </label>
          <label className="block">
            <span className="text-sm text-slate-400">{t("register.email")}</span>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className={input} />
          </label>
          <fieldset>
            <legend className="text-sm text-slate-400">{t("register.role")}</legend>
            <div className="mt-2 space-y-2">
              {(["viewer", "player", "organizer"] as const).map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition ${
                    form.role === r ? "border-amber-500 bg-amber-950/30" : "border-slate-800 bg-slate-900/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    checked={form.role === r}
                    onChange={() => setForm({ ...form, role: r })}
                    className="mt-1"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-100">
                      {t(`register.role.${r}`)} · {r === "viewer" ? t("common.free") : r === "player" ? "₹2" : "₹5"}
                    </span>
                    <span className="block text-xs text-slate-400">{t(`register.role.${r}.desc`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="text-sm text-slate-400">{t("register.password")}</span>
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} className={input} />
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className={btn}>
            {busy ? "…" : t("register.submit")}
          </button>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={submitOtp} className="mt-6 space-y-4">
          <p className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-300">
            {delivery === "sms" ? t("auth.sentSms") : delivery === "email" ? t("auth.sentEmail") : t("auth.sentOrganizer")}
          </p>
          <label className="block">
            <span className="text-sm text-slate-400">{t("auth.code")} · {delivery === "email" ? form.email : form.phone}</span>
            <input
              type="text" inputMode="numeric" pattern="\d{6}" value={code}
              onChange={(e) => setCode(e.target.value)} required autoFocus
              className={`${input} text-center text-2xl tracking-[0.5em]`}
            />
          </label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className={btn}>
            {busy ? "…" : t("register.verify")}
          </button>
        </form>
      )}

      {step === "payment" && payment && (
        <form onSubmit={submitPayment} className="mt-6 space-y-4">
          <p className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-300">
            {t("register.verified")}
          </p>
          <p className="text-sm text-slate-300">
            {t("register.feeDue", { amount: `₹${payment.amountPaise / 100}` })}
          </p>
          <fieldset>
            <legend className="text-sm text-slate-400">{t("register.payMethod")}</legend>
            <div className="mt-2 space-y-2">
              <label className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${method === "cash" ? "border-amber-500" : "border-slate-800"}`}>
                <input type="radio" name="method" checked={method === "cash"} onChange={() => setMethod("cash")} className="mt-1" />
                <span className="text-sm text-slate-200">{t("register.payCash")}</span>
              </label>
              <label className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${method === "upi_qr" ? "border-amber-500" : "border-slate-800"}`}>
                <input type="radio" name="method" checked={method === "upi_qr"} onChange={() => setMethod("upi_qr")} className="mt-1" />
                <span className="text-sm text-slate-200">{t("register.payUpi")}</span>
              </label>
            </div>
          </fieldset>
          {method === "upi_qr" && (
            <label className="block">
              <span className="text-sm text-slate-400">{t("register.utr")}</span>
              <input value={refNote} onChange={(e) => setRefNote(e.target.value)} placeholder={t("register.utrHint")} className={input} />
            </label>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className={btn}>
            {busy ? "…" : t("register.paySubmit", { amount: feeLabel })}
          </button>
        </form>
      )}

      {step === "done" && (
        <div className="mt-6 space-y-4">
          <p className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-300">
            {doneMsg}
          </p>
          <Link href="/login" className="block text-center text-sm font-semibold text-amber-400 hover:text-amber-300">
            {t("register.backToLogin")}
          </Link>
        </div>
      )}
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
