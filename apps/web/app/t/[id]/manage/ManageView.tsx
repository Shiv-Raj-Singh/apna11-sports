"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, auth, manage, mediaUrl, scorerApi, type AnnouncementRow, type Me, type MediaRow, type PendingOtpRow, type QueueRow, type TeamDetail, type TeamRow } from "../../../lib/auth";
import { toWebpBase64 } from "../../../lib/image";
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
          <div className="flex items-center gap-3">
            {r.assistCode && (
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Apna11 code: ${r.assistCode}\nआपका कोड 10 मिनट में expire होगा। Apna11 Sports`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-emerald-700 bg-emerald-900/40 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900"
              >
                {t("manage.sendWhatsapp")}
              </a>
            )}
            <p className="rounded-lg bg-slate-800 px-4 py-2 font-mono text-xl tracking-[0.3em] text-amber-300">
              {r.assistCode ?? "—"}
            </p>
          </div>
        </div>
      ))}
    </section>
  );
}

/** Tournament-scoped organizer console: registrations queue, fixtures, scorer assignment. */
/** TOURNAMENT-011 + TEAM-008: create/approve teams, manage squads from approved registrants. */
function TeamsSection({ tournamentId, setError }: { tournamentId: string; setError: (e: string) => void }) {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [form, setForm] = useState({ name: "", code: "", village: "" });
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  const [detail, setDetail] = useState<TeamDetail | null>(null);
  const [players, setPlayers] = useState<QueueRow[]>([]);
  const [pickId, setPickId] = useState("");

  const load = useCallback(() => {
    void manage.teams(tournamentId).then(setTeams).catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  }, [tournamentId, setError]);
  useEffect(load, [load]);

  const create = () => {
    manage
      .createTeam(tournamentId, { name: form.name.trim(), code: form.code.trim().toUpperCase(), ...(form.village.trim() ? { village: form.village.trim() } : {}) })
      .then(() => { setForm({ name: "", code: "", village: "" }); load(); })
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };
  const decide = (id: string, ok: boolean) => {
    void manage.decideTeam(id, ok).then(load).catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };
  const openSquad = (id: string) => {
    setOpenTeam(openTeam === id ? null : id);
    if (openTeam !== id) {
      void manage.teamDetail(id).then(setDetail).catch(() => setDetail(null));
      void manage.registrations(tournamentId, "approved").then(setPlayers).catch(() => setPlayers([]));
    }
  };
  const add = (teamId: string) => {
    if (!pickId) return;
    manage
      .addSquad(teamId, { playerId: pickId })
      .then(() => { setPickId(""); return manage.teamDetail(teamId); })
      .then(setDetail)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };
  const remove = (teamId: string, playerId: string) => {
    void manage.removeSquad(teamId, playerId).then(() => manage.teamDetail(teamId)).then(setDetail)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {t("manage.teams")} ({teams.length})
      </h2>
      <div className="flex flex-wrap gap-2">
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("manage.teamName")} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
        <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder={t("manage.teamCode")} maxLength={5} className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
        <input value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} placeholder={t("wizard.teamVillage")} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
        <button disabled={!form.name.trim() || !form.code.trim()} onClick={create} className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-100 hover:bg-slate-600 disabled:opacity-50">
          {t("manage.addTeam")}
        </button>
      </div>
      {teams.length === 0 && <p className="text-sm text-slate-500">{t("manage.noTeams")}</p>}
      {teams.map((tm) => (
        <div key={tm.id} className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
          <button onClick={() => openSquad(tm.id)} className="flex w-full items-center justify-between text-left">
            <p className="font-medium text-slate-100">{tm.name} <span className="text-xs text-slate-500">({tm.code})</span></p>
            <span className="flex items-center gap-2">
              <span className={`text-xs font-semibold ${tm.status === "approved" ? "text-emerald-400" : "text-amber-400"}`}>{tm.status}</span>
              {tm.status !== "approved" && (
                <span onClick={(e) => { e.stopPropagation(); decide(tm.id, true); }} className="cursor-pointer rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">
                  {t("manage.approve")}
                </span>
              )}
            </span>
          </button>
          {openTeam === tm.id && (
            <div className="mt-3 border-t border-slate-800 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("manage.squad")}</p>
              {!detail || detail.squadMembers.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">{t("manage.squadEmpty")}</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {detail.squadMembers.map((m) => (
                    <li key={m.id} className="flex items-center justify-between text-sm text-slate-300">
                      <span>{m.player.user.name}{m.jerseyNo ? ` · #${m.jerseyNo}` : ""}</span>
                      <button onClick={() => remove(tm.id, m.playerId)} className="text-xs text-red-400 hover:underline">{t("wizard.remove")}</button>
                    </li>
                  ))}
                </ul>
              )}
              {tm.status === "approved" && (
                <div className="mt-2 flex gap-2">
                  <select value={pickId} onChange={(e) => setPickId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100">
                    <option value="">{t("manage.approvedPlayers")}…</option>
                    {players
                      .filter((p) => !(detail?.squadMembers ?? []).some((m) => m.playerId === p.playerId))
                      .map((p) => (
                        <option key={p.playerId} value={p.playerId}>{p.player.user.name}</option>
                      ))}
                  </select>
                  <button disabled={!pickId} onClick={() => add(tm.id)} className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-100 disabled:opacity-50">
                    {t("manage.addToSquad")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

/** TOURNAMENT-011: announcements composer — posts appear on the public page instantly. */
function AnnouncementsSection({ tournamentId, setError }: { tournamentId: string; setError: (e: string) => void }) {
  const [rows, setRows] = useState<AnnouncementRow[]>([]);
  const [form, setForm] = useState({ title: "", body: "" });
  const load = useCallback(() => {
    void manage.tournament(tournamentId).then((t0) => setRows(t0.announcements ?? [])).catch(() => setRows([]));
  }, [tournamentId]);
  useEffect(load, [load]);
  const post = () => {
    manage
      .announce(tournamentId, form.title.trim(), form.body.trim())
      .then(() => { setForm({ title: "", body: "" }); load(); })
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{t("manage.announcements")}</h2>
      <div className="grid gap-2">
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t("manage.announceTitle")} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
        <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder={t("manage.announceBody")} rows={2} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
        <div>
          <button disabled={!form.title.trim() || !form.body.trim()} onClick={post} className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-100 disabled:opacity-50">
            {t("manage.post")}
          </button>
        </div>
      </div>
      {rows.length === 0 && <p className="text-sm text-slate-500">{t("manage.noAnnounce")}</p>}
      {rows.map((a) => (
        <div key={a.id} className="flex items-start justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
          <div>
            <p className="font-medium text-slate-100">{a.title}</p>
            <p className="text-xs text-slate-400">{a.body}</p>
          </div>
          <button onClick={() => void manage.deleteAnnouncement(tournamentId, a.id).then(load)} className="text-xs text-red-400 hover:underline">{t("manage.del")}</button>
        </div>
      ))}
    </section>
  );
}

/** TOURNAMENT-012: media management — images, video links, match moments. */
function MediaSection({ tournamentId, fixtures, setError }: { tournamentId: string; fixtures: PublicMatch[]; setError: (e: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<MediaRow[]>([]);
  const [caption, setCaption] = useState("");
  const [matchId, setMatchId] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoCaption, setVideoCaption] = useState("");
  const [videoMatch, setVideoMatch] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    void manage.media(tournamentId).then(setRows).catch(() => setRows([]));
  }, [tournamentId]);
  useEffect(load, [load]);
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong"));
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const { data, mime } = await toWebpBase64(file, 1600, 480 * 1024);
      await manage.addMediaImage(tournamentId, {
        dataBase64: data, mime,
        ...(caption.trim() ? { caption: caption.trim() } : {}),
        ...(matchId ? { matchId } : {}),
      });
      setCaption("");
      load();
    } catch (e2) {
      setError(t("manage.mediaTooBig"));
      void e2;
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const addVideo = () => {
    setBusy(true);
    manage.addMediaVideo(tournamentId, {
      url: videoUrl.trim(),
      ...(videoCaption.trim() ? { caption: videoCaption.trim() } : {}),
      ...(videoMatch ? { matchId: videoMatch } : {}),
    }).then(() => { setVideoUrl(""); setVideoCaption(""); load(); }).catch(fail).finally(() => setBusy(false));
  };
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{t("manage.media")}</h2>
      <div className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900/40 p-3">
        <input ref={input} type="file" accept="image/*" onChange={(e) => void pick(e)} className="hidden" />
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t("manage.mediaCaption")} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
          <select value={matchId} onChange={(e) => setMatchId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100">
            <option value="">{t("manage.mediaTournament")}</option>
            {fixtures.map((f) => <option key={f.id} value={f.id}>{matchTitle(f)}</option>)}
          </select>
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-100 disabled:opacity-50">
            {busy ? "…" : t("manage.mediaUpload")}
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
          <input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder={t("manage.mediaVideo")} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
          <input value={videoCaption} onChange={(e) => setVideoCaption(e.target.value)} placeholder={t("manage.mediaCaption")} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100" />
          <select value={videoMatch} onChange={(e) => setVideoMatch(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100">
            <option value="">{t("manage.mediaTournament")}</option>
            {fixtures.map((f) => <option key={f.id} value={f.id}>{matchTitle(f)}</option>)}
          </select>
          <button type="button" disabled={busy || !videoUrl.trim()} onClick={addVideo} className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-semibold text-slate-100 disabled:opacity-50">
            {t("manage.mediaAddVideo")}
          </button>
        </div>
      </div>
      {rows.length === 0 && <p className="text-sm text-slate-500">{t("manage.mediaEmpty")}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {rows.map((m) => (
          <div key={m.id} className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
            {m.kind === "image" ? (
              <img src={mediaUrl(m.src)} alt={m.caption ?? "media"} className="aspect-[4/3] w-full object-cover" />
            ) : (
              <p className="truncate px-3 py-4 text-xs text-sky-300">{m.caption ?? m.src}</p>
            )}
            <div className="flex items-center justify-between px-2 py-1.5">
              <div className="flex items-center gap-2">
                {m.featured ? (
                  <span className="text-[10px] font-semibold uppercase text-amber-400">{t("manage.mediaPoster")}</span>
                ) : m.kind === "image" ? (
                  <button onClick={() => void manage.updateMedia(tournamentId, m.id, { featured: true }).then(load).catch(fail)} className="text-[10px] text-slate-400 hover:text-amber-300">
                    {t("manage.mediaSetPoster")}
                  </button>
                ) : null}
                {m.matchId && <span className="text-[10px] text-slate-500">{t("manage.mediaMoment")}</span>}
              </div>
              <button onClick={() => void manage.deleteMedia(tournamentId, m.id).then(load).catch(fail)} className="text-xs text-red-400 hover:underline">
                {t("manage.del")}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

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

      <TeamsSection tournamentId={tournamentId} setError={setError} />

      <AnnouncementsSection tournamentId={tournamentId} setError={setError} />

      <MediaSection tournamentId={tournamentId} fixtures={fixtures} setError={setError} />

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
