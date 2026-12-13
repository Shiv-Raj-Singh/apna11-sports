"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, auth } from "../../lib/auth";
import { t } from "../../lib/strings";

/** PLAYER-003: register for an open tournament. Shows current status if already registered. */
export function RegisterButton({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        await auth.me();
        const h = await auth.playerHistory();
        setStatus(h.registrations.find((r) => r.tournament.id === tournamentId)?.status ?? null);
      } catch {
        /* not signed in — plain register button */
      }
      setChecked(true);
    })();
  }, [tournamentId]);

  const register = async () => {
    setBusy(true);
    setError("");
    try {
      await auth.me();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        router.replace(`/login?next=/t/${tournamentId}`);
        return;
      }
    }
    try {
      await auth.registerForTournament(tournamentId);
      setStatus("pending");
    } catch {
      setError(t("tournament.registerError"));
    }
    setBusy(false);
  };

  if (!checked) return null;
  if (status) {
    return (
      <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/50 bg-emerald-950/40 px-4 py-2 text-sm font-medium text-emerald-300">
        {t("tournament.registered")} · {t(`profile.regStatus.${status}`)}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        onClick={() => void register()}
        disabled={busy}
        className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
      >
        {busy ? t("tournament.registering") : t("tournament.register")}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
