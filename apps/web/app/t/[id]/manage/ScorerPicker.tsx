"use client";

import { useEffect, useRef, useState } from "react";
import { manage, type UserLookupRow } from "../../../lib/auth";
import { t } from "../../../lib/strings";

/** Debounced name→user search for scorer assignment (replaces raw id entry). */
export function ScorerPicker({
  tournamentId,
  busy,
  onAssign,
}: {
  tournamentId: string;
  busy: boolean;
  onAssign: (userId: string) => void;
}) {
  const [q, setQ] = useState("");
  const [options, setOptions] = useState<UserLookupRow[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      manage.userLookup(tournamentId, q).then(setOptions).catch(() => setOptions([]));
    }, 250);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [q, tournamentId]);

  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={t("manage.scorerSearchPh")}
        className="w-44 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
      />
      {open && options.length > 0 && (
        <ul className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl">
          {options.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onAssign(u.id); setQ(""); setOptions([]); setOpen(false); }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <span className="font-medium">{u.name}</span>
                <span className="text-slate-500">{u.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
