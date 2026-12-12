"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../../lib/auth";
import { t } from "../../lib/strings";
import { canManage } from "./manage/ManageView";

/** "Manage" chip on the public tournament page — only for its organizers. */
export function ManageLink({ tournamentId }: { tournamentId: string }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    void auth.me()
      .then((m) => setOk(canManage(m, tournamentId)))
      .catch(() => {});
  }, [tournamentId]);
  if (!ok) return null;
  return (
    <Link
      href={`/t/${tournamentId}/manage`}
      className="inline-block rounded-xl border border-emerald-700/50 bg-emerald-950/40 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-950"
    >
      {t("manage.manageLink")} →
    </Link>
  );
}
