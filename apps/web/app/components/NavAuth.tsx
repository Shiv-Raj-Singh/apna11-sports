"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../lib/auth";
import { t } from "../lib/strings";

/** Sign-in button that becomes the user's name + profile link once authenticated. */
export function NavAuth() {
  const [name, setName] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    void auth.me()
      .then((m) => setName(m.name))
      .catch(() => {})
      .finally(() => setChecked(true));
  }, []);

  if (!checked || !name) {
    return (
      <Link
        href="/login"
        className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
      >
        {t("nav.signIn")}
      </Link>
    );
  }
  return (
    <Link
      href="/profile"
      className="rounded-lg border border-emerald-700/50 bg-emerald-950/40 px-3 py-1.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-950"
    >
      {name}
    </Link>
  );
}
