"use client";

import { useState } from "react";
import { scorerApi, type ScorerState } from "../../lib/auth";
import { t } from "../../lib/strings";
import type { PublicMatch } from "../../lib/types";

/** STAT-008: organizer picks Player of the Match from the two XIs (audited). */
export function PotmPicker({
  match,
  st,
  act,
}: {
  match: PublicMatch;
  st: ScorerState | null;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const [playerId, setPlayerId] = useState(match.result?.playerOfMatchId ?? "");
  const roster = [...(st?.xi.teamA ?? []), ...(st?.xi.teamB ?? [])];
  if (roster.length === 0) return null;
  const current = match.result?.playerOfMatchId ? st?.names[match.result.playerOfMatchId] : null;
  return (
    <div className="mt-3">
      <label className="text-xs uppercase tracking-wide text-slate-500">{t("score.potm")}</label>
      <div className="mt-1 flex gap-2">
        <select
          value={playerId}
          onChange={(e) => setPlayerId(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100"
        >
          <option value="">— select —</option>
          {roster.map((p) => (
            <option key={p.playerId} value={p.playerId}>{p.name}</option>
          ))}
        </select>
        <button
          disabled={!playerId || playerId === match.result?.playerOfMatchId}
          onClick={() => void act(() => scorerApi.potm(match.id, playerId))}
          className="rounded-xl border border-slate-600 px-4 text-sm font-medium text-slate-200 disabled:opacity-40"
        >
          Set
        </button>
      </div>
      {current && <p className="mt-1 text-xs text-slate-500">Current: {current}</p>}
    </div>
  );
}


