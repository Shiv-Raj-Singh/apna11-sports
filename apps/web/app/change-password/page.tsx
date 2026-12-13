"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, auth } from "../lib/auth";
import { t } from "../lib/strings";

const input =
  "mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-base text-slate-100 focus:border-amber-500 focus:outline-none";
const btn =
  "w-full rounded-lg bg-amber-500 py-3 text-base font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50";

/** ADMIN-004: forced password change after an admin reset. */
export default function ChangePasswordPage() {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [forced, setForced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void auth
      .me()
      .then((m) => setForced(!!m.mustChangePassword))
      .catch(() => router.replace("/login?next=/change-password"));
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirm) {
      setError(t("changePassword.mismatch"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await auth.changePassword(current, next);
      router.replace("/login");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("auth.somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm pt-10">
      <h1 className="text-2xl font-bold text-slate-100">{t("changePassword.title")}</h1>
      <p className="mt-1 text-sm text-slate-400">
        {forced ? t("changePassword.forcedSub") : t("changePassword.sub")}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {!forced && (
          <label className="block">
            <span className="text-sm text-slate-400">{t("changePassword.current")}</span>
            <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required className={input} />
          </label>
        )}
        <label className="block">
          <span className="text-sm text-slate-400">{t("changePassword.new")}</span>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} className={input} />
        </label>
        <label className="block">
          <span className="text-sm text-slate-400">{t("changePassword.confirm")}</span>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} className={input} />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button type="submit" disabled={busy} className={btn}>
          {busy ? "…" : t("changePassword.submit")}
        </button>
      </form>
    </div>
  );
}
