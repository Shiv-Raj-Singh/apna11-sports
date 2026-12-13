"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { auth, type Me } from "../lib/auth";
import { t } from "../lib/strings";

/** Sign-in button that becomes the user's name + profile link once authenticated. */
export function NavAuth() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    void auth.me()
      .then(setMe)
      .catch(() => {})
      .finally(() => setChecked(true));
  }, []);

  if (!checked || !me?.name) {
    return (
      <Link
        href="/login"
        className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
      >
        {t("nav.signIn")}
      </Link>
    );
  }
  const isAdmin = me.roles.some((r) => r.role === "superAdmin" && r.scopeType === "global");
  const canCreate = me.canCreateTournament || isAdmin;
  return (
    <span className="flex items-center gap-2">
      {canCreate && (
        <Link
          href="/t/new"
          className="rounded-lg border border-slate-600 px-3 py-1.5 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
        >
          {t("nav.newTournament")}
        </Link>
      )}
      {isAdmin && (
        <Link
          href="/admin"
          className="rounded-lg border border-amber-600/50 bg-amber-950/40 px-3 py-1.5 text-sm font-semibold text-amber-300 transition hover:bg-amber-950"
        >
          {t("nav.admin")}
        </Link>
      )}
      <Link
        href="/profile"
        className="rounded-lg border border-emerald-700/50 bg-emerald-950/40 px-3 py-1.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-950"
      >
        {me.name}
      </Link>
    </span>
  );
}
