"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, auth, manage, scorerApi, type Me, type PendingOtpRow, type QueueRow } from "../../../lib/auth";
import { matchTitle, statusLabel } from "../../../lib/format";
import { t } from "../../../lib/strings";
import type { PublicMatch } from "../../../lib/types";
import { ScorerPicker } from "./ScorerPicker";

/** Can this user administer this tournament? */
export function canManage(me: Me | null, tournamentId: string): boolean {
  if (!me) return false;
  return me.roles.some(
    (r) =>
      (r.scopeType === "tournament" && r.scopeId === tournamentId &&
        ["organizer", "tournamentAdmin"].includes(r.role)) ||
      (r.role === "superAdmin" && r.scopeType === "global"),
  );
}

/** Structural ops (generate/publish) need tournament:manage — tournamentAdmin or superAdmin. */
export function canManageFixtures(me: Me | null, tournamentId: string): boolean {
  if (!me) return false;
  return me.roles.some(
    (r) =>
      (r.scopeType === "tournament" && r.scopeId === tournamentId && r.role === "tournamentAdmin") ||
      (r.role === "superAdmin" && r.scopeType === "global"),
  );
}

function Registrations({ queue, onDecide }: { queue: QueueRow[]; onDecide: (id: string, ok: boolean) => void }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {t("manage.registrations")} ({queue.length})
      </h2>
      {queue.length === 0 && <p className="text-sm text-slate-500">{t("manage.queueEmpty")}</p>}
      {queue.map((r) => (
        <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
          <div>
            <p className="font-medium text-slate-100">{r.player.user.name}</p>
            <p className="text-xs text-slate-400">{[r.player.village, r.player.category, r.availability].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onDecide(r.id, true)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
              {t("manage.approve")}
            </button>
            <button onClick={() => onDecide(r.id, false)} className="rounded-lg border border-red-800 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-950/40">
              {t("manage.reject")}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

function FixturesPanel({ fixtures, scorerNames, tournamentId, canGenerate, busy, onGenerate, onPublish, onAssign }: {
  fixtures: PublicMatch[];
  scorerNames: Record<string, string>;
  tournamentId: string;
  canGenerate: boolean;
  busy: string;
  onGenerate: (format: string) => void;
  onPublish: () => void;
  onAssign: (matchId: string, userId: string) => void;
}) {
  const [format, setFormat] = useState("round_robin");
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {t("manage.fixtures")} ({fixtures.length})
      </h2>
      {canGenerate && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200"
          >
            <option value="round_robin">{t("manage.fmtRoundRobin")}</option>
            <option value="knockout">{t("manage.fmtKnockout")}</option>
            <option value="hybrid">{t("manage.fmtHybrid")}</option>
          </select>
          <button
            onClick={() => onGenerate(format)}
            disabled={busy === "generate"}
            className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            {busy === "generate" ? t("manage.generating") : t("manage.generate")}
          </button>
          <button
            onClick={onPublish}
            disabled={busy === "publish"}
            className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {busy === "publish" ? t("manage.publishing") : t("manage.publish")}
          </button>
        </div>
      )}
      {fixtures.map((m) => (
        <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-100">{matchTitle(m)}</p>
            <p className="text-xs text-slate-400">
              {[m.stageLabel, m.published === false ? t("manage.draft") : null, statusLabel(m)].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {scorerNames[m.id] && (
              <span className="text-xs text-slate-400">
                {t("manage.currentScorer")}: <span className="font-medium text-slate-300">{scorerNames[m.id]}</span>
              </span>
            )}
            <ScorerPicker
              tournamentId={tournamentId}
              busy={busy === `scorer-${m.id}`}
              onAssign={(userId) => onAssign(m.id, userId)}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

function ResultsPanel({ fixtures, busy, onCompute, onApprove }: {
  fixtures: PublicMatch[];
  busy: string;
  onCompute: (matchId: string) => void;
  onApprove: (matchId: string) => void;
}) {
  const done = fixtures.filter((m) => ["completed", "noResult", "resultApproved"].includes(m.status));
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {t("manage.results")} ({done.length})
      </h2>
      {done.length === 0 && <p className="text-sm text-slate-500">{t("manage.resultsEmpty")}</p>}
      {done.map((m) => (
        <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-100">{matchTitle(m)}</p>
            <p className="text-xs text-slate-400">{m.result?.margin ?? t("manage.awaitingResult")}</p>
          </div>
          <div className="flex items-center gap-2">
            {m.status !== "resultApproved" && !m.result && (
              <button
                onClick={() => onCompute(m.id)}
                disabled={busy === `compute-${m.id}`}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                {t("manage.computeResult")}
              </button>
            )}
            {m.status !== "resultApproved" && m.result?.status === "provisional" && (
              <button
                onClick={() => onApprove(m.id)}
                disabled={busy === `approve-${m.id}`}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {t("manage.approveResult")}
              </button>
            )}
            {m.status === "resultApproved" && (
              <span className="text-xs font-medium uppercase tracking-wide text-emerald-400">{t("manage.resultApproved")}</span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}

/** AUTH-023: pending OTP codes — organizer relays each code to its user. */
function PendingCodes({ tournamentId }: { tournamentId: string }) {
  const [rows, setRows] = useState<PendingOtpRow[]>([]);

  const load = useCallback(() => {
    void manage.pendingOtp(tournamentId).then(setRows).catch(() => setRows([]));
  }, [tournamentId]);

  useEffect(() => {
    load();
    const id = setInterval(load, 30_000); // codes live 10 min — refresh often
    return () => clearInterval(id);
  }, [load]);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          {t("manage.pendingCodes")} ({rows.length})
        </h2>
        <button onClick={load} className="text-xs text-slate-400 hover:text-slate-200">
          {t("manage.refresh")}
        </button>
      </div>
      <p className="text-xs text-slate-500">{t("manage.pendingCodesHint")}</p>
      {rows.length === 0 && <p className="text-sm text-slate-500">{t("manage.noPendingCodes")}</p>}
      {rows.map((r) => (
        <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
          <div>
            <p className="font-medium text-slate-100">{r.assistPhone ?? r.assistEmail ?? "—"}</p>
            <p className="text-xs text-slate-400">
              {t(`manage.purpose.${r.purpose}`)} · {t("manage.expires")} {new Date(r.expiresAt).toLocaleTimeString()}
            </p>
          </div>
          <p className="rounded-lg bg-slate-800 px-4 py-2 font-mono text-xl tracking-[0.3em] text-amber-300">
            {r.assistCode ?? "—"}
          </p>
        </div>
      ))}
    </section>
  );
}

/** Tournament-scoped organizer console: registrations queue, fixtures, scorer assignment. */
export function ManageView({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [denied, setDenied] = useState(false);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [fixtures, setFixtures] = useState<PublicMatch[]>([]);
  const [scorerNames, setScorerNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    const [q, fx] = await Promise.all([
      manage.registrationQueue(tournamentId).catch(() => [] as QueueRow[]),
      manage.allFixtures(tournamentId).catch(() => [] as PublicMatch[]),
    ]);
    setQueue(q);
    setFixtures(fx);
    const names = await Promise.all(
      fx.map(async (m) => {
        const s = await manage.currentScorer(m.id).catch(() => null);
        return [m.id, s?.scorerName ?? ""] as const;
      }),
    );
    setScorerNames(Object.fromEntries(names.filter(([, n]) => n)));
  }, [tournamentId]);

  useEffect(() => {
    void (async () => {
      try {
        const m = await auth.me();
        setMe(m);
        if (!canManage(m, tournamentId)) {
          setDenied(true);
          return;
        }
        await reload();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) router.replace(`/login?next=/t/${tournamentId}/manage`);
        else setError(t("manage.loadError"));
      }
    })();
  }, [router, tournamentId, reload]);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    setError("");
    try {
      await fn();
      setNotice(ok);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("manage.actionError"));
    }
    setBusy("");
    setTimeout(() => setNotice(""), 4000);
  };

  if (error && !me) return <p className="pt-10 text-sm text-red-400">{error}</p>;
  if (!me) return <p className="pt-10 text-sm text-slate-400">{t("states.loading")}…</p>;
  if (denied) {
    return (
      <div className="space-y-4 pt-6">
        <h1 className="text-xl font-bold text-slate-100">{t("manage.deniedTitle")}</h1>
        <p className="text-sm text-slate-400">{t("manage.denied")}</p>
        <Link href={`/t/${tournamentId}`} className="inline-block text-sm text-amber-400 hover:text-amber-300">
          {t("manage.backToTournament")} →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-100">{t("manage.title")}</h1>
          <p className="mt-0.5 text-sm text-slate-400">{me.name}</p>
        </div>
        <Link href={`/t/${tournamentId}`} className="text-sm text-amber-400 hover:text-amber-300">
          {t("manage.viewPublic")} →
        </Link>
      </header>

      {notice && <p className="rounded-xl border border-emerald-800 bg-emerald-950/40 px-4 py-2 text-sm font-medium text-emerald-300">{notice}</p>}
      {error && <p className="rounded-xl border border-red-900 bg-red-950/40 px-4 py-2 text-sm text-red-300">{error}</p>}

      <PendingCodes tournamentId={tournamentId} />

      <Registrations
        queue={queue}
        onDecide={(id, ok) => void run(`reg-${id}`, () => manage.decideRegistration(tournamentId, id, ok), ok ? t("manage.approved") : t("manage.rejected"))}
      />

      <FixturesPanel
        fixtures={fixtures}
        scorerNames={scorerNames}
        tournamentId={tournamentId}
        canGenerate={canManageFixtures(me, tournamentId)}
        busy={busy}
        onGenerate={(format) => void run("generate", () => manage.generateFixtures(tournamentId, format), t("manage.generated"))}
        onPublish={() => void run("publish", () => manage.publishFixtures(tournamentId), t("manage.published"))}
        onAssign={(matchId, userId) => void run(`scorer-${matchId}`, () => manage.assignScorer(matchId, userId), t("manage.scorerAssigned"))}
      />

      <ResultsPanel
        fixtures={fixtures}
        busy={busy}
        onCompute={(matchId) => void run(`compute-${matchId}`, () => scorerApi.computeResult(matchId), t("manage.generated"))}
        onApprove={(matchId) => void run(`approve-${matchId}`, () => scorerApi.approve(matchId), t("manage.resultApproved"))}
      />
    </div>
  );
}
