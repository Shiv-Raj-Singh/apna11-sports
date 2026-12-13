"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { auth, ApiError, type Me, type PlayerHistory } from "../lib/auth";
import { matchTitle } from "../lib/format";
import { t } from "../lib/strings";
import { Avatar } from "../components/Avatar";
import { AvatarUpload } from "../components/AvatarUpload";
import type { PlayerCareer } from "../lib/types";

type Scope = { role: string; scopeType: string; scopeId: string };
type Resolved = { href: string | null; label: string };

function fmt(v: string | null | undefined) {
  return v ?? "—";
}
function fmtDob(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString() : "—";
}

interface ProfileForm {
  name: string;
  village: string;
  battingStyle: string;
  bowlingStyle: string;
  category: string;
  bio: string;
  dob: string;
}

const EDIT_FIELDS = [
  ["name", "profile.name"], ["village", "profile.village"], ["battingStyle", "profile.batting"],
  ["bowlingStyle", "profile.bowling"], ["category", "profile.category"], ["dob", "profile.dob"],
] as const;

function EditForm({
  form, setForm, onSave,
}: {
  form: ProfileForm;
  setForm: (f: ProfileForm) => void;
  onSave: () => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      {EDIT_FIELDS.map(([k, label]) => (
        <label key={k} className="block">
          <span className="text-xs uppercase tracking-wide text-slate-500">{t(label)}</span>
          <input
            value={form[k] ?? ""}
            type={k === "dob" ? "date" : "text"}
            onChange={(e) => setForm({ ...form, [k]: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
          />
        </label>
      ))}
      <label className="block">
        <span className="text-xs uppercase tracking-wide text-slate-500">{t("profile.bio")}</span>
        <textarea
          value={form.bio ?? ""}
          onChange={(e) => setForm({ ...form, bio: e.target.value })}
          rows={3}
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
        />
      </label>
      <button onClick={onSave} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400">
        {t("profile.save")}
      </button>
    </div>
  );
}

function PlayerCard({ p }: { p: NonNullable<Me["profile"]> }) {
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-3">
        {(
          [
            [t("profile.village"), fmt(p.village)], [t("profile.batting"), fmt(p.battingStyle)],
            [t("profile.bowling"), fmt(p.bowlingStyle)], [t("profile.category"), fmt(p.category)],
            [t("profile.dob"), fmtDob(p.dob)],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
            <dd className="mt-0.5 text-sm capitalize text-slate-200">{v}</dd>
          </div>
        ))}
        {p.bio && <p className="col-span-full mt-1 text-sm italic text-slate-400">{p.bio}</p>}
      </dl>
      <Link href={`/p/${p.id}`} className="text-sm text-amber-400 hover:text-amber-300">
        {t("profile.publicPage")} →
      </Link>
    </div>
  );
}

function CareerGrid({ career }: { career: PlayerCareer }) {
  if (career.matches <= 0) return null;
  const cells: [string, number | null][] = [
    [t("profile.matches"), career.matches], [t("profile.innings"), career.innings],
    [t("profile.runs"), career.runs], [t("profile.average"), career.average],
    [t("profile.strikeRate"), career.strikeRate], [t("profile.wickets"), career.wickets],
    [t("profile.economy"), career.economy], [t("profile.catches"), career.catches],
  ];
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{t("profile.career")}</h2>
      <dl className="grid grid-cols-3 gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-6">
        {cells.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-100">{v ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function HistorySection({ history }: { history: PlayerHistory }) {
  const total = history.registrations.length + history.squads.length + history.appearances.length;
  if (total === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{t("profile.history")}</h2>
      <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        {history.registrations.length > 0 && (
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">{t("profile.registrations")}</p>
            <ul className="mt-2 space-y-1.5">
              {history.registrations.map((r) => (
                <li key={r.id} className="flex items-center justify-between text-sm">
                  <Link href={`/t/${r.tournament.id}`} className="text-slate-200 hover:text-amber-400">
                    {r.tournament.name}{r.tournament.season ? ` · ${r.tournament.season}` : ""}
                  </Link>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    r.status === "approved" ? "bg-emerald-500/15 text-emerald-300"
                    : r.status === "rejected" ? "bg-red-500/15 text-red-300"
                    : "bg-slate-700/40 text-slate-400"}`}>
                    {t(`profile.regStatus.${r.status}`)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {history.squads.length > 0 && (
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">{t("profile.squads")}</p>
            <ul className="mt-2 space-y-1.5">
              {history.squads.map((s) => (
                <li key={s.team.id} className="text-sm">
                  <Link href={`/team/${s.team.id}`} className="text-slate-200 hover:text-amber-400">{s.team.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {history.appearances.length > 0 && (
          <p className="text-sm text-slate-400">
            {t("profile.appearances")}: <span className="font-semibold text-slate-200">{history.appearances.length}</span>
          </p>
        )}
      </div>
    </section>
  );
}

export function ProfileView() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [unauth, setUnauth] = useState(false);
  const [history, setHistory] = useState<PlayerHistory | null>(null);
  const [career, setCareer] = useState<PlayerCareer | null>(null);
  const [scopes, setScopes] = useState<Record<string, Resolved>>({});
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>({ name: "", village: "", battingStyle: "", bowlingStyle: "", category: "", bio: "", dob: "" });
  const [saved, setSaved] = useState(false);

  const resolveScopes = useCallback(async (roles: Scope[]) => {
    const out: Record<string, Resolved> = {};
    await Promise.all(
      roles.map(async (r) => {
        const key = `${r.scopeType}:${r.scopeId}`;
        try {
          if (r.scopeType === "tournament") {
            const t0 = await api.tournament(r.scopeId);
            out[key] = { href: `/t/${t0.id}`, label: `${t("profile.scope.tournament")} · ${t0.name}` };
          } else if (r.scopeType === "match") {
            const m = await api.match(r.scopeId);
            out[key] = { href: `/m/${m.id}`, label: `${t("profile.scope.match")} · ${matchTitle(m)}` };
          } else if (r.scopeType === "team") {
            const team = await api.team(r.scopeId);
            out[key] = { href: `/team/${team.id}`, label: `${t("profile.scope.team")} · ${team.name}` };
          } else {
            out[key] = { href: null, label: t(`profile.scope.${r.scopeType}`) };
          }
        } catch {
          out[key] = { href: null, label: `${t(`profile.scope.${r.scopeType}`)} · ${r.scopeId}` };
        }
      }),
    );
    setScopes(out);
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const m = await auth.me();
        setMe(m);
        void resolveScopes(m.roles);
        setForm((f) => ({
          ...f,
          name: m.name,
          village: m.profile?.village ?? "",
          battingStyle: m.profile?.battingStyle ?? "",
          bowlingStyle: m.profile?.bowlingStyle ?? "",
          category: m.profile?.category ?? "",
          bio: m.profile?.bio ?? "",
          dob: m.profile?.dob?.slice(0, 10) ?? "",
        }));
        if (m.profile) {
          void auth.playerHistory().then(setHistory).catch(() => {});
          void api.playerStats(m.profile.id).then(setCareer).catch(() => {});
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) setUnauth(true);
      }
    })();
  }, [resolveScopes]);

  async function save() {
    if (!me) return;
    const updated = await auth.updateMe(form.name.trim() || me.name);
    if (me.profile || form.village || form.battingStyle || form.bio) {
      const p = await auth.savePlayerProfile({
        village: form.village || undefined,
        battingStyle: form.battingStyle || undefined,
        bowlingStyle: form.bowlingStyle || undefined,
        category: form.category || undefined,
        bio: form.bio || undefined,
        dob: form.dob || undefined,
      });
      setMe({ ...me, name: updated.name, profile: p });
      void api.playerStats(p.id).then(setCareer).catch(() => {});
    } else {
      setMe({ ...me, name: updated.name });
    }
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function signOut() {
    await auth.logout().catch(() => {});
    router.push("/login");
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center">
        <p className="text-slate-300">{t("profile.needLogin")}</p>
        <Link href="/login" className="inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950">
          {t("profile.goLogin")}
        </Link>
      </div>
    );
  }
  if (!me) return <p className="py-16 text-center text-sm text-slate-500">{t("profile.loading")}</p>;

  const p = me.profile;
  return (
    <div className="space-y-8">
      {/* identity header */}
      <header className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-950 px-6 py-8 sm:px-8">
        <div className="flex items-center gap-4">
          <div className="shrink-0">
            <Avatar userId={me.id} hasAvatar={me.hasAvatar} category={me.profile?.category} name={me.name} size={64} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold text-slate-50">{me.name || t("profile.title")}</h1>
            <p className="mt-1 text-xs uppercase tracking-[0.2em] text-emerald-400">
              {t("profile.status")}: {me.status}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <AvatarUpload onDone={() => void auth.me().then(setMe)} />
          </div>
          <button
            onClick={signOut}
            className="ml-auto shrink-0 rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 transition hover:border-red-500/60 hover:text-red-300"
          >
            {t("profile.signOut")}
          </button>
        </div>
      </header>

      {/* roles & access */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{t("profile.roles")}</h2>
        <div className="space-y-2">
          {me.roles.length === 0 && <p className="text-sm text-slate-500">{t("profile.noRoles")}</p>}
          {me.roles.map((r, i) => {
            const res = scopes[`${r.scopeType}:${r.scopeId}`];
            const roleLabel = t(`profile.role.${r.role}`);
            return (
              <div key={i} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  {roleLabel.startsWith("profile.role.") ? r.role : roleLabel}
                </span>
                {res?.href ? (
                  <Link href={res.href} className="text-sm text-slate-300 hover:text-amber-400">{res.label} →</Link>
                ) : (
                  <span className="text-sm text-slate-400">{res?.label ?? r.scopeId}</span>
                )}
              </div>
            );
          })}
        </div>
        {me.roles.some((r) => r.role === "scorer") && (
          <Link href="/score" className="inline-block rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400">
            {t("profile.scoreAMatch")}
          </Link>
        )}
      </section>

      {/* player details */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{t("profile.playerDetails")}</h2>
          <button onClick={() => setEditing((e) => !e)} className="text-xs font-semibold text-amber-400 hover:text-amber-300">
            {editing ? "✕" : t("profile.editProfile")}
          </button>
        </div>
        {editing ? (
          <EditForm form={form} setForm={setForm} onSave={() => void save()} />
        ) : p ? (
          <PlayerCard p={p} />
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-800 p-5 text-sm text-slate-500">
            {t("profile.noPlayer")}
          </p>
        )}
        {saved && <p className="text-xs font-semibold text-emerald-400">{t("profile.saved")} ✓</p>}
      </section>

      {career && <CareerGrid career={career} />}
      {history && <HistorySection history={history} />}
    </div>
  );
}
