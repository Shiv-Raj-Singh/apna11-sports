"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  auth,
  manage,
  type Me,
  type QueueRow,
  type TeamDetail,
  type TeamRow,
} from "../../lib/auth";
import { t } from "../../lib/strings";

const input =
  "w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none";
const btn =
  "rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50";
const ghost =
  "rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800";

type Draft = {
  name: string;
  village: string;
  season: string;
  description: string;
  startDate: string;
  endDate: string;
};

/** TOURNAMENT-010: organizer setup wizard — create → teams → squads → fixtures. */
export default function NewTournamentPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [tid, setTid] = useState("");
  const [draft, setDraft] = useState<Draft>({ name: "", village: "", season: "", description: "", startDate: "", endDate: "" });
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [teamForm, setTeamForm] = useState({ name: "", code: "", village: "" });
  const [registrants, setRegistrants] = useState<QueueRow[]>([]);
  const [squads, setSquads] = useState<Record<string, TeamDetail>>({});
  const [pick, setPick] = useState<Record<string, string>>({});
  const [format, setFormat] = useState("round_robin");
  const [published, setPublished] = useState(false);

  useEffect(() => {
    auth.me().then((m) => { setMe(m); setChecked(true); }).catch(() => setChecked(true));
  }, []);

  const allowed =
    !!me && (me.canCreateTournament || me.roles.some((r) => r.role === "superAdmin" && r.scopeType === "global"));

  const loadTeams = useCallback(
    (id: string) => manage.teams(id).then(setTeams).catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong"))),
    [],
  );
  const loadSquads = useCallback(
    (id: string) =>
      manage.teams(id).then(async (ts) => {
        const details = await Promise.all(ts.filter((x) => x.status === "approved").map((x) => manage.teamDetail(x.id)));
        setSquads(Object.fromEntries(details.map((d) => [d.id, d])));
      }).catch(() => {}),
    [],
  );

  const createTournament = () => {
    setBusy(true); setError("");
    manage
      .createTournament({
        name: draft.name.trim(),
        ...(draft.village.trim() ? { village: draft.village.trim() } : {}),
        ...(draft.season.trim() ? { season: draft.season.trim() } : {}),
        ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
        ...(draft.startDate ? { startDate: new Date(draft.startDate).toISOString() } : {}),
        ...(draft.endDate ? { endDate: new Date(draft.endDate).toISOString() } : {}),
        // registration opens immediately so players/teams can join at once
        playerRegOpenAt: new Date().toISOString(),
        teamRegOpenAt: new Date().toISOString(),
      })
      .then(async (r) => {
        setTid(r.id);
        await manage.transitionTournament(r.id, "registration").catch(() => {});
        await loadTeams(r.id);
        setStep(1);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")))
      .finally(() => setBusy(false));
  };

  const addTeam = () => {
    setBusy(true); setError("");
    manage
      .createTeam(tid, { name: teamForm.name.trim(), code: teamForm.code.trim().toUpperCase(), ...(teamForm.village.trim() ? { village: teamForm.village.trim() } : {}) })
      .then((team) => manage.decideTeam(team.id, true).then(() => loadTeams(tid)))
      .then(() => setTeamForm({ name: "", code: "", village: "" }))
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")))
      .finally(() => setBusy(false));
  };

  const goSquads = () => {
    void manage.registrations(tid, "approved").then(setRegistrants).catch(() => setRegistrants([]));
    void loadSquads(tid);
    setStep(2);
  };

  const addToSquad = (teamId: string) => {
    const playerId = pick[teamId];
    if (!playerId) return;
    setBusy(true); setError("");
    manage
      .addSquad(teamId, { playerId })
      .then(() => manage.teamDetail(teamId))
      .then((d) => setSquads((s) => ({ ...s, [teamId]: d })))
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")))
      .finally(() => setBusy(false));
  };

  const removeFromSquad = (teamId: string, playerId: string) => {
    manage
      .removeSquad(teamId, playerId)
      .then(() => manage.teamDetail(teamId))
      .then((d) => setSquads((s) => ({ ...s, [teamId]: d })))
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };

  const finish = () => {
    setBusy(true); setError("");
    manage
      .generateFixtures(tid, format)
      .then(() => manage.publishFixtures(tid))
      .then(() => manage.transitionTournament(tid, "scheduled").catch(() => {}))
      .then(() => setPublished(true))
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")))
      .finally(() => setBusy(false));
  };

  if (!checked) return <main className="mx-auto max-w-2xl p-6 text-sm text-slate-400">{t("states.loading")}</main>;
  if (!allowed)
    return (
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="text-xl font-bold text-slate-100">{t("manage.deniedTitle")}</h1>
        <p className="mt-2 text-sm text-slate-400">{t("wizard.denied")}</p>
        <Link href="/login" className={`${ghost} mt-4 inline-block`}>{t("profile.goLogin")}</Link>
      </main>
    );

  const steps = [t("wizard.s1"), t("wizard.s2"), t("wizard.s3"), t("wizard.s4")];

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-bold text-slate-100">{t("wizard.title")}</h1>
      <div className="mt-3 flex gap-2">
        {steps.map((s, i) => (
          <span key={s} className={`rounded-full px-3 py-1 text-xs font-semibold ${i === step ? "bg-emerald-700 text-white" : i < step ? "bg-emerald-950 text-emerald-300" : "bg-slate-800 text-slate-500"}`}>
            {i + 1}. {s}
          </span>
        ))}
      </div>
      {error && <p className="mt-3 rounded-lg border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

      {step === 0 && (
        <section className="mt-6 space-y-3">
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t("wizard.name")} className={input} />
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={draft.village} onChange={(e) => setDraft({ ...draft, village: e.target.value })} placeholder={t("wizard.village")} className={input} />
            <input value={draft.season} onChange={(e) => setDraft({ ...draft, season: e.target.value })} placeholder={t("wizard.season")} className={input} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-500">{t("wizard.start")}
              <input type="date" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} className={`${input} mt-1`} />
            </label>
            <label className="text-xs text-slate-500">{t("wizard.end")}
              <input type="date" value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} className={`${input} mt-1`} />
            </label>
          </div>
          <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder={t("wizard.description")} rows={3} className={input} />
          <button disabled={busy || !draft.name.trim()} onClick={createTournament} className={btn}>
            {busy ? "…" : t("wizard.create")}
          </button>
        </section>
      )}

      {step === 1 && (
        <section className="mt-6 space-y-4">
          <p className="text-sm text-slate-400">{t("wizard.teamsHint")}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <input value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} placeholder={t("wizard.teamName")} className={input} />
            <input value={teamForm.code} onChange={(e) => setTeamForm({ ...teamForm, code: e.target.value })} placeholder={t("wizard.teamCode")} maxLength={5} className={input} />
            <input value={teamForm.village} onChange={(e) => setTeamForm({ ...teamForm, village: e.target.value })} placeholder={t("wizard.teamVillage")} className={input} />
          </div>
          <button disabled={busy || !teamForm.name.trim() || !teamForm.code.trim()} onClick={addTeam} className={ghost}>
            {t("wizard.addTeam")}
          </button>
          <ul className="space-y-2">
            {teams.map((tm) => (
              <li key={tm.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-2">
                <span className="text-sm font-medium text-slate-100">{tm.name} <span className="text-xs text-slate-500">({tm.code})</span></span>
                <span className={`text-xs font-semibold ${tm.status === "approved" ? "text-emerald-400" : "text-amber-400"}`}>{tm.status}</span>
              </li>
            ))}
          </ul>
          <button disabled={teams.filter((x) => x.status === "approved").length < 2} onClick={goSquads} className={btn}>
            {t("wizard.nextSquads")}
          </button>
          {teams.filter((x) => x.status === "approved").length < 2 && (
            <p className="text-xs text-slate-500">{t("wizard.needTwo")}</p>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="mt-6 space-y-4">
          <p className="text-sm text-slate-400">{t("wizard.squadsHint")}</p>
          {registrants.length === 0 && (
            <p className="rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">{t("wizard.noRegistrants")}</p>
          )}
          {teams.filter((x) => x.status === "approved").map((tm) => {
            const detail = squads[tm.id];
            const memberIds = new Set((detail?.squadMembers ?? []).map((m) => m.playerId));
            const options = registrants.filter((r) => !memberIds.has(r.playerId));
            return (
              <div key={tm.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <h3 className="font-semibold text-slate-100">{tm.name} <span className="text-xs text-slate-500">({memberIds.size})</span></h3>
                <ul className="mt-2 space-y-1">
                  {(detail?.squadMembers ?? []).map((m) => (
                    <li key={m.id} className="flex items-center justify-between text-sm text-slate-300">
                      <span>{m.player.user.name}</span>
                      <button onClick={() => removeFromSquad(tm.id, m.playerId)} className="text-xs text-red-400 hover:underline">{t("wizard.remove")}</button>
                    </li>
                  ))}
                </ul>
                {options.length > 0 && (
                  <div className="mt-2 flex gap-2">
                    <select value={pick[tm.id] ?? ""} onChange={(e) => setPick({ ...pick, [tm.id]: e.target.value })} className={input}>
                      <option value="">{t("wizard.pickPlayer")}</option>
                      {options.map((r) => (
                        <option key={r.playerId} value={r.playerId}>{r.player.user.name}</option>
                      ))}
                    </select>
                    <button disabled={busy || !pick[tm.id]} onClick={() => addToSquad(tm.id)} className={ghost}>{t("wizard.add")}</button>
                  </div>
                )}
              </div>
            );
          })}
          <button onClick={() => setStep(3)} className={btn}>{t("wizard.nextFixtures")}</button>
        </section>
      )}

      {step === 3 && !published && (
        <section className="mt-6 space-y-4">
          <p className="text-sm text-slate-400">{t("wizard.fixturesHint")}</p>
          <div className="flex gap-2">
            {(["round_robin", "knockout", "hybrid"] as const).map((f) => (
              <button key={f} onClick={() => setFormat(f)} className={`${ghost} ${format === f ? "border-emerald-600 text-emerald-300" : ""}`}>
                {t(`manage.fmt${f === "round_robin" ? "RoundRobin" : f === "knockout" ? "Knockout" : "Hybrid"}`)}
              </button>
            ))}
          </div>
          <button disabled={busy} onClick={finish} className={btn}>
            {busy ? t("manage.publishing") : t("wizard.publish")}
          </button>
        </section>
      )}

      {step === 3 && published && (
        <section className="mt-6 space-y-4 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-6">
          <h2 className="text-lg font-bold text-emerald-300">{t("wizard.done")}</h2>
          <p className="text-sm text-slate-300">{t("wizard.doneHint")}</p>
          <div className="flex gap-2">
            <Link href={`/t/${tid}`} className={btn}>{t("manage.viewPublic")}</Link>
            <Link href={`/t/${tid}/manage`} className={ghost}>{t("wizard.manage")}</Link>
          </div>
        </section>
      )}
    </main>
  );
}
