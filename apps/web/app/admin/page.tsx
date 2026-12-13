"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { admin, ApiError, auth, type AdminUserRow, type PaymentRow, type VisitorStats } from "../lib/auth";
import { t } from "../lib/strings";

const input =
  "rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none";
const smallBtn =
  "rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40";

/** ADMIN-001..007 / ANLY-002: superAdmin console — users, approvals, visitors. */
export default function AdminPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"users" | "payments" | "visitors">("users");
  const [error, setError] = useState("");

  useEffect(() => {
    void auth
      .me()
      .then((m) => {
        if (!m.roles.some((r) => r.role === "superAdmin" && r.scopeType === "global")) {
          router.replace("/");
          return;
        }
        setReady(true);
      })
      .catch(() => router.replace("/login?next=/admin"));
  }, [router]);

  if (!ready) return null;

  return (
    <div className="mx-auto max-w-4xl pt-6">
      <h1 className="text-2xl font-bold text-slate-100">{t("admin.title")}</h1>
      <div className="mt-5 flex gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
        {(["users", "payments", "visitors"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex-1 rounded-md py-2 text-sm font-semibold transition ${
              tab === k ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {t(`admin.tab.${k}`)}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      <div className="mt-6">
        {tab === "users" && <UsersTab setError={setError} />}
        {tab === "payments" && <PaymentsTab setError={setError} />}
        {tab === "visitors" && <VisitorsTab />}
      </div>
    </div>
  );
}

function UsersTab({ setError }: { setError: (e: string) => void }) {
  const roleLabel = (role: string) => {
    const label = t(`profile.role.${role}`);
    return label.startsWith("profile.role.") ? role : label;
  };
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [newUser, setNewUser] = useState({ name: "", phone: "+91", email: "", role: "player", tempPassword: "" });
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(
    (p = page) => {
      void admin
        .users({ ...(search ? { search } : {}), ...(status ? { status } : {}), page: p })
        .then((d) => {
          setRows(d.rows);
          setTotal(d.total);
          setPage(d.page);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
    },
    [page, search, status, setError],
  );

  useEffect(() => load(1), [status]); // eslint-disable-line

  const act = (id: string, s: "active" | "suspended" | "removed") =>
    void admin
      .setStatus(id, s)
      .then(() => load())
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));

  const resetPw = (id: string) => {
    const pw = window.prompt(t("admin.newTempPassword"));
    if (!pw || pw.length < 8) return;
    void admin
      .resetPassword(id, pw)
      .then(() => setError(""))
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };

  const create = () =>
    void admin
      .createUser({
        name: newUser.name,
        phone: newUser.phone,
        ...(newUser.email ? { email: newUser.email } : {}),
        role: newUser.role,
        ...(newUser.tempPassword ? { tempPassword: newUser.tempPassword } : {}),
      })
      .then(() => {
        setShowCreate(false);
        setNewUser({ name: "", phone: "+91", email: "", role: "player", tempPassword: "" });
        load();
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load(1)}
          placeholder={t("admin.searchHint")}
          className={`${input} flex-1 min-w-48`}
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
          <option value="">{t("admin.allStatuses")}</option>
          {["active", "pending", "suspended", "removed"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button onClick={() => load(1)} className={`${smallBtn} bg-slate-700 text-slate-100`}>
          {t("admin.search")}
        </button>
        <button onClick={() => setShowCreate(!showCreate)} className={`${smallBtn} bg-amber-500 text-slate-950`}>
          {t("admin.addUser")}
        </button>
      </div>
      <p className="text-xs text-slate-500">{t("admin.count", { count: String(total) })}</p>

      {showCreate && (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} placeholder={t("register.name")} className={input} />
            <input value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} placeholder={t("register.phone")} className={input} />
            <input value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} placeholder={t("register.email")} className={input} />
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className={input}>
              {["viewer", "player", "organizer", "scorer", "umpire"].map((r) => (
                <option key={r} value={r}>{roleLabel(r)}</option>
              ))}
            </select>
            <input
              value={newUser.tempPassword}
              onChange={(e) => setNewUser({ ...newUser, tempPassword: e.target.value })}
              placeholder={t("admin.tempPasswordHint")}
              className={`${input} sm:col-span-2`}
            />
          </div>
          <button onClick={create} className={`${smallBtn} bg-amber-500 text-slate-950`}>
            {t("admin.create")}
          </button>
        </div>
      )}

      <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/40">
        {rows.map((u) => (
          <div key={u.id} className="px-4 py-3">
            <button onClick={() => setExpanded(expanded === u.id ? null : u.id)} className="flex w-full items-center justify-between text-left">
              <div>
                <p className="font-medium text-slate-100">{u.name || "—"}</p>
                <p className="text-xs text-slate-400">
                  {u.phone} · {u.email ?? "—"} · {u.roleGrants.map((g) => roleLabel(g.role)).join(", ") || "—"}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  u.status === "active"
                    ? "bg-emerald-950 text-emerald-300"
                    : u.status === "pending"
                      ? "bg-amber-950 text-amber-300"
                      : "bg-red-950 text-red-300"
                }`}
              >
                {u.status}
              </span>
            </button>
            {expanded === u.id && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                {u.status !== "active" && (
                  <button onClick={() => act(u.id, "active")} className={`${smallBtn} bg-emerald-700 text-white`}>
                    {t("admin.activate")}
                  </button>
                )}
                {u.status === "active" && (
                  <button onClick={() => act(u.id, "suspended")} className={`${smallBtn} border border-amber-700 text-amber-300`}>
                    {t("admin.suspend")}
                  </button>
                )}
                {u.status !== "removed" && (
                  <button onClick={() => act(u.id, "removed")} className={`${smallBtn} border border-red-800 text-red-300`}>
                    {t("admin.remove")}
                  </button>
                )}
                <button onClick={() => resetPw(u.id)} className={`${smallBtn} border border-slate-600 text-slate-300`}>
                  {t("admin.resetPassword")}
                </button>
                <RoleButtons u={u} reload={load} setError={setError} />
                <EditUserForm u={u} reload={load} setError={setError} />
              </div>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">{t("admin.none")}</p>}
      </div>
      {total > 25 && (
        <div className="flex justify-center gap-2">
          <button disabled={page <= 1} onClick={() => load(page - 1)} className={`${smallBtn} bg-slate-700 text-slate-100`}>←</button>
          <span className="py-1.5 text-xs text-slate-400">{page}</span>
          <button disabled={page * 25 >= total} onClick={() => load(page + 1)} className={`${smallBtn} bg-slate-700 text-slate-100`}>→</button>
        </div>
      )}
    </div>
  );
}

function RoleButtons({ u, reload, setError }: { u: AdminUserRow; reload: () => void; setError: (e: string) => void }) {
  const grant = (role: string, op: "add" | "remove") =>
    void admin
      .setRole(u.id, op, role, "self", "self")
      .then(reload)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  const has = (role: string) => u.roleGrants.some((g) => g.role === role);
  return (
    <>
      {!has("organizer") ? (
        <button onClick={() => grant("organizer", "add")} className={`${smallBtn} border border-slate-600 text-slate-300`}>
          {t("admin.makeOrganizer")}
        </button>
      ) : (
        <button onClick={() => grant("organizer", "remove")} className={`${smallBtn} border border-slate-600 text-slate-300`}>
          {t("admin.dropOrganizer")}
        </button>
      )}
      {!has("scorer") ? (
        <button onClick={() => grant("scorer", "add")} className={`${smallBtn} border border-slate-600 text-slate-300`}>
          {t("admin.makeScorer")}
        </button>
      ) : (
        <button onClick={() => grant("scorer", "remove")} className={`${smallBtn} border border-slate-600 text-slate-300`}>
          {t("admin.dropScorer")}
        </button>
      )}
    </>
  );
}

function EditUserForm({ u, reload, setError }: { u: AdminUserRow; reload: () => void; setError: (e: string) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: u.name, email: u.email ?? "", phone: u.phone, canCreateTournament: u.canCreateTournament });
  const [saving, setSaving] = useState(false);
  const save = () => {
    setSaving(true);
    const d: { name?: string; email?: string; phone?: string; canCreateTournament?: boolean } = {
      canCreateTournament: form.canCreateTournament,
    };
    if (form.name.trim()) d.name = form.name.trim();
    if (form.email.trim()) d.email = form.email.trim();
    if (form.phone.trim()) d.phone = form.phone.trim();
    admin
      .updateUser(u.id, d)
      .then(() => {
        setOpen(false);
        reload();
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")))
      .finally(() => setSaving(false));
  };
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className={`${smallBtn} border border-slate-600 text-slate-300`}>
        {t("admin.edit")}
      </button>
    );
  return (
    <div className="grid w-full gap-2 rounded-lg border border-slate-700 p-3 sm:grid-cols-2">
      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("register.name")} className={input} />
      <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t("register.phone")} className={input} />
      <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t("register.email")} className={input} />
      <label className="flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" checked={form.canCreateTournament} onChange={(e) => setForm({ ...form, canCreateTournament: e.target.checked })} />
        {t("admin.canCreateTournament")}
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button disabled={saving} onClick={save} className={`${smallBtn} bg-emerald-700 text-white`}>
          {saving ? "…" : t("admin.save")}
        </button>
        <button onClick={() => setOpen(false)} className={`${smallBtn} border border-slate-600 text-slate-300`}>
          {t("admin.cancel")}
        </button>
      </div>
    </div>
  );
}

function PaymentsTab({ setError }: { setError: (e: string) => void }) {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [status, setStatus] = useState("pending");

  const load = useCallback(() => {
    void admin
      .payments(status)
      .then(setRows)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  }, [status, setError]);

  useEffect(load, [load]);

  const decide = (id: string, ok: boolean) => {
    const reason = ok ? "" : (window.prompt(t("admin.rejectReason")) ?? "");
    void (ok ? admin.approvePayment(id) : admin.rejectPayment(id, reason))
      .then(load)
      .catch((e) => setError(e instanceof ApiError ? e.message : t("auth.somethingWrong")));
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {["pending", "approved", "rejected", ""].map((s) => (
          <button
            key={s || "all"}
            onClick={() => setStatus(s)}
            className={`${smallBtn} ${status === s ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-300"}`}
          >
            {s || t("admin.all")}
          </button>
        ))}
      </div>
      <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/40">
        {rows.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="font-medium text-slate-100">
                {p.user.name} · ₹{p.amountPaise / 100} · {t(`admin.action.${p.action}`)}
              </p>
              <p className="text-xs text-slate-400">
                {p.method === "cash" ? t("register.payCash") : p.method === "upi_qr" ? `UPI · ${p.refNote ?? "—"}` : p.method}
                {" · "}
                {new Date(p.createdAt).toLocaleString()}
                {p.reason ? ` · ${p.reason}` : ""}
              </p>
            </div>
            {p.status === "pending" ? (
              <div className="flex gap-2">
                <button onClick={() => decide(p.id, true)} className={`${smallBtn} bg-emerald-600 text-white`}>
                  {t("manage.approve")}
                </button>
                <button onClick={() => decide(p.id, false)} className={`${smallBtn} border border-red-800 text-red-300`}>
                  {t("manage.reject")}
                </button>
              </div>
            ) : (
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.status === "approved" ? "bg-emerald-950 text-emerald-300" : "bg-red-950 text-red-300"}`}>
                {p.status}
              </span>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">{t("admin.none")}</p>}
      </div>
    </div>
  );
}

function VisitorsTab() {
  const [stats, setStats] = useState<VisitorStats | null>(null);

  useEffect(() => {
    void admin.visitors(30).then(setStats).catch(() => {});
  }, []);

  if (!stats) return null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [t("admin.visits"), stats.totalVisits],
          [t("admin.unique"), stats.uniqueIps],
          [t("admin.registered"), stats.registeredVisits],
          [t("admin.anonymous"), stats.anonymousVisits],
        ].map(([label, v]) => (
          <div key={label} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center">
            <p className="text-2xl font-bold text-slate-100">{v}</p>
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="px-3 py-2">{t("admin.col.time")}</th>
              <th className="px-3 py-2">{t("admin.col.path")}</th>
              <th className="px-3 py-2">{t("admin.col.ip")}</th>
              <th className="px-3 py-2">{t("admin.col.device")}</th>
              <th className="px-3 py-2">{t("admin.col.who")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-300">
            {stats.recent.map((v) => (
              <tr key={v.id}>
                <td className="px-3 py-2 whitespace-nowrap">{new Date(v.ts).toLocaleString()}</td>
                <td className="px-3 py-2">{v.path}</td>
                <td className="px-3 py-2">{v.ip ?? "—"}</td>
                <td className="max-w-48 truncate px-3 py-2" title={v.ua ?? ""}>{v.ua ?? "—"}</td>
                <td className="px-3 py-2">{v.userId ? t("admin.registeredUser") : t("admin.anon")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
