"use client";

import type { Roster } from "../../lib/auth";
import { t } from "../../lib/strings";

interface Props {
  battingXI: Roster[];
  bowlingXI: Roster[];
  dismissedIds: string[];
  retiredHurtIds: string[];
  lastBowlerId: string | null;
  awaitingBatsman: boolean;
  awaitingBowler: boolean;
  striker: string;
  nonStriker: string;
  bowler: string;
  onChange: (key: "striker" | "nonStriker" | "bowler", value: string) => void;
}

/** SCORE-007: striker / non-striker / bowler pickers — dismissed batsmen
 *  removed, previous bowler excluded at over start. */
export function ParticipantPickers(p: Props) {
  const batOptions = p.battingXI.filter(
    (b) => !p.dismissedIds.includes(b.playerId) || p.retiredHurtIds.includes(b.playerId),
  );
  // at over start the last bowler cannot bowl consecutive overs (RULE-012)
  const bowlOptions = p.awaitingBowler
    ? p.bowlingXI.filter((b) => b.playerId !== p.lastBowlerId)
    : p.bowlingXI;

  return (
    <div className="grid grid-cols-3 gap-2">
      <Picker
        label="Striker"
        value={p.striker}
        options={batOptions.filter((o) => o.playerId !== p.nonStriker)}
        onChange={(v) => p.onChange("striker", v)}
        highlight={p.awaitingBatsman}
      />
      <Picker
        label="Non-striker"
        value={p.nonStriker}
        options={batOptions.filter((o) => o.playerId !== p.striker)}
        onChange={(v) => p.onChange("nonStriker", v)}
        highlight={p.awaitingBatsman}
      />
      <Picker
        label="Bowler"
        value={p.awaitingBowler ? p.bowler : (p.lastBowlerId ?? p.bowler)}
        options={bowlOptions}
        onChange={(v) => p.onChange("bowler", v)}
        highlight={p.awaitingBowler}
        locked={!p.awaitingBowler && !!p.lastBowlerId}
      />
    </div>
  );
}

function Picker({
  label,
  value,
  options,
  onChange,
  highlight,
  locked,
}: {
  label: string;
  value: string;
  options: Roster[];
  onChange: (v: string) => void;
  highlight?: boolean;
  locked?: boolean;
}) {
  return (
    <label className="block">
      <span className={`text-[11px] font-semibold uppercase tracking-wide ${highlight ? "text-amber-400" : "text-slate-500"}`}>
        {label}
      </span>
      <select
        value={value}
        disabled={locked}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 w-full truncate rounded-lg border px-2 py-2.5 text-sm focus:outline-none disabled:opacity-60 ${
          highlight ? "border-amber-500 bg-amber-500/10 text-amber-200" : "border-slate-700 bg-slate-900 text-slate-100"
        }`}
      >
        <option value="">{t("scorer.pick")}</option>
        {options.map((o) => (
          <option key={o.playerId} value={o.playerId}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}
