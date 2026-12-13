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

/** AUTH-019 password tab: email or phone + password. */
function PasswordForm({ next, onForcedChange }: { next: string; onForcedChange: () => void }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await auth.loginPassword(identifier.trim(), password);
      if (r.mustChangePassword) return onForcedChange();
      router.replace(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm text-slate-400">{t("auth.identifier")}</span>
        <input
          type="text"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder={t("auth.identifierHint")}
          required
          autoFocus
          className={input}
        />
      </label>
      <label className="block">
        <span className="text-sm text-slate-400">{t("auth.password")}</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          className={input}
        />
      </label>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button type="submit" disabled={busy} className={btn}>
        {busy ? "…" : t("auth.signIn")}
      </button>
      <Link href="/forgot" className="block text-center text-sm text-slate-400 hover:text-slate-200">
        {t("auth.forgot")}
      </Link>
    </form>
  );
}

/** AUTH-001 OTP tab: phone -> code relayed by organizer (or SMS when enabled). */
function OtpForm({ next, onForcedChange }: { next: string; onForcedChange: () => void }) {
  const router = useRouter();
  const [phone, setPhone] = useState("+91");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [delivery, setDelivery] = useState("");
  const [notRegistered, setNotRegistered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotRegistered(false);
    try {
      if (step === "phone") {
        const r = await auth.requestOtp(phone.trim());
        if (r.exists === false) {
          setNotRegistered(true);
          return;
        }
        setDelivery(r.delivery ?? "");
        setStep("otp");
      } else {
        const r = await auth.verifyOtp(phone.trim(), code.trim());
        if (r.mustChangePassword) return onForcedChange();
        router.replace(next);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      {step === "phone" ? (
        <label className="block">
          <span className="text-sm text-slate-400">{t("auth.phone")}</span>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+919900000098"
            required
            className={input}
          />
        </label>
      ) : (
        <>
          <p className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-300">
            {delivery === "sms"
              ? t("auth.sentSms")
              : delivery === "email"
                ? t("auth.sentEmail")
                : t("auth.sentOrganizer")}
          </p>
          <label className="block">
            <span className="text-sm text-slate-400">{t("auth.code")} · {phone}</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="••••••"
              required
              autoFocus
              className={`${input} text-center text-2xl tracking-[0.5em]`}
            />
          </label>
        </>
      )}
      {notRegistered && (
        <p className="rounded-lg border border-amber-700/60 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          {t("auth.noAccount")}{" "}
          <Link href={`/register?phone=${encodeURIComponent(phone)}`} className="font-semibold underline">
            {t("auth.registerLink")}
          </Link>
        </p>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button type="submit" disabled={busy} className={btn}>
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
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/score";
  const [tab, setTab] = useState<"password" | "otp">("password");

  return (
    <div className="mx-auto max-w-sm pt-10">
      <h1 className="text-2xl font-bold text-slate-100">{t("auth.signIn")}</h1>
      <p className="mt-1 text-sm text-slate-400">{t("auth.sub")}</p>
      <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
        {(["password", "otp"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-md py-2 text-sm font-semibold transition ${
              tab === k ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {t(`auth.tab.${k}`)}
          </button>
        ))}
      </div>
      {tab === "password" ? (
        <PasswordForm next={next} onForcedChange={() => router.replace("/change-password")} />
      ) : (
        <OtpForm next={next} onForcedChange={() => router.replace("/change-password")} />
      )}
      <p className="mt-8 text-center text-sm text-slate-400">
        {t("auth.noAccountYet")}{" "}
        <Link href="/register" className="font-semibold text-amber-400 hover:text-amber-300">
          {t("auth.registerLink")}
        </Link>
      </p>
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
