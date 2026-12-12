"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, auth, type Me } from "../lib/auth";
import { api } from "../lib/api";
import { isLive, matchTitle, statusLabel } from "../lib/format";
import { t } from "../lib/strings";
import type { PublicMatch } from "../lib/types";

/** Scorer console home — matches the signed-in user is assigned to score. */
export default function ScoreHome() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [matches, setMatches] = useState<PublicMatch[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const user = await auth.me();
        setMe(user);
        const ids = user.roles
          .filter((r) => r.role === "scorer" && r.scopeType === "match")
          .map((r) => r.scopeId);
        const ms = await Promise.all(ids.map((id) => api.match(id).catch(() => null)));
        setMatches(ms.filter((m): m is PublicMatch => m !== null));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) router.replace("/login?next=/score");
        else setError("Could not load your matches");
      }
    })();
  }, [router]);

  if (error) return <p className="pt-10 text-sm text-red-400">{error}</p>;
  if (!me) return <p className="pt-10 text-sm text-slate-400">{t("states.loading")}…</p>;

  const isScorer = me.roles.some((r) => r.role === "scorer");
  if (!isScorer) {
    return (
      <div className="space-y-4 pt-6">
        <h1 className="text-xl font-bold text-slate-100">{t("score.notScorerTitle")}</h1>
        <p className="text-sm text-slate-400">{t("score.notScorer")}</p>
        <Link href="/profile" className="inline-block rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400">
          {t("nav.profile")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-100">{t("score.myMatches")}</h1>
          <p className="mt-0.5 text-sm text-slate-400">{me.name || "scorer"}</p>
        </div>
        <button
          onClick={() => {
            void auth.logout().finally(() => router.replace("/"));
          }}
          className="text-xs text-slate-500 hover:text-slate-300"
        >
          {t("auth.signOut")}
        </button>
      </header>
      {matches.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-sm text-slate-400">
          {t("score.noneAssigned")}
        </p>
      ) : (
        <ul className="space-y-2">
          {matches.map((m) => (
            <li key={m.id}>
              <Link
                href={`/score/${m.id}`}
                className={`block rounded-xl border p-4 transition hover:bg-slate-800/60 ${
                  isLive(m) ? "border-amber-500/60 bg-slate-900" : "border-slate-800 bg-slate-900/50"
                }`}
              >
                <p className="font-medium text-slate-100">{matchTitle(m)}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {[m.stageLabel, m.venue?.name].filter(Boolean).join(" · ")}
                </p>
                <p className={`mt-1 text-sm ${isLive(m) ? "font-semibold text-amber-400" : "text-slate-300"}`}>
                  {statusLabel(m)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
