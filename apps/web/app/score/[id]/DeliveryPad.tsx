"use client";

import { useState } from "react";
import type { Roster } from "../../lib/auth";
import { t } from "../../lib/strings";

type Extras = { type: "wide" | "noBall" | "correction"; runs: number };
type Wicket = { kind: string; outPlayerId: string; fielderIds?: string[] };

interface Props {
  disabled: boolean;
  freeHit: boolean;
  strikerId: string;
  nonStrikerId: string;
  fielders: Roster[];
  onRuns: (runs: number) => void;
  onExtras: (extras: Extras, runsOffBat: number) => void;
  onWicket: (wicket: Wicket, runsOffBat: number, crossed: boolean) => void;
  onUndo: () => void;
  onPause: (reason: string) => void;
  onResume: () => void;
}

/** UX-001: ≤2 taps for the common ball; wicket/extras open detail panels. */
export function DeliveryPad(p: Props) {
  const [mode, setMode] = useState<"idle" | "wide" | "noBall" | "wicket">("idle");
  const disabled = p.disabled;

  const close = () => setMode("idle");

  if (mode === "wicket") return <WicketPanel {...p} onCancel={close} />;
  if (mode === "wide")
    return (
      <SubPad label="Wide — total wide runs" onCancel={close}>
        {[1, 2, 3, 4, 5].map((n) => (
          <PadBtn key={n} onClick={() => p.onExtras({ type: "wide", runs: n }, 0)}>
            {n}
          </PadBtn>
        ))}
      </SubPad>
    );
  if (mode === "noBall")
    return (
      <SubPad label="No ball — runs off the bat" onCancel={close}>
        {[0, 1, 2, 3, 4, 6].map((n) => (
          <PadBtn key={n} onClick={() => p.onExtras({ type: "noBall", runs: 1 }, n)}>
            {n}
          </PadBtn>
        ))}
      </SubPad>
    );

  return (
    <div className="space-y-2">
      {p.freeHit && (
        <p className="rounded-lg bg-emerald-500/15 py-1.5 text-center text-xs font-bold uppercase tracking-wide text-emerald-400">
          Free hit
        </p>
      )}
      <div className="grid grid-cols-7 gap-1.5">
        {[0, 1, 2, 3, 4, 5, 6].map((r) => (
          <button
            key={r}
            disabled={disabled}
            aria-label={`${r} runs`}
            onClick={() => p.onRuns(r)}
            className={`rounded-xl py-4 text-xl font-bold transition disabled:opacity-40 ${
              r === 4 || r === 6
                ? "bg-emerald-600 text-white active:bg-emerald-500"
                : "bg-slate-800 text-slate-100 active:bg-slate-700"
            }`}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        <button
          disabled={disabled}
          onClick={() => setMode("wide")}
          className="rounded-xl bg-amber-700 py-3.5 text-sm font-semibold text-white active:bg-amber-600 disabled:opacity-40"
        >
          {t("score.wide")}
        </button>
        <button
          disabled={disabled}
          onClick={() => setMode("noBall")}
          className="rounded-xl bg-amber-700 py-3.5 text-sm font-semibold text-white active:bg-amber-600 disabled:opacity-40"
        >
          {t("score.noBall")}
        </button>
        <button
          disabled={disabled}
          onClick={() => setMode("wicket")}
          className="rounded-xl bg-red-700 py-3.5 text-sm font-bold text-white active:bg-red-600 disabled:opacity-40"
        >
          {t("score.wicket").toUpperCase()}
        </button>
        <button
          onClick={p.onUndo}
          className="rounded-xl border border-slate-700 py-3.5 text-sm font-medium text-slate-300 active:bg-slate-800"
        >
          {t("score.undo")}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => {
            const reason = window.prompt("Interruption reason", "Rain");
            if (reason) p.onPause(reason);
          }}
          className="rounded-xl border border-slate-800 py-2 text-xs text-slate-500 hover:text-slate-300"
        >
          Pause (rain / injury)
        </button>
        <button
          onClick={p.onResume}
          className="rounded-xl border border-slate-800 py-2 text-xs text-slate-500 hover:text-slate-300"
        >
          {t("score.resume")}
        </button>
      </div>
    </div>
  );
}

function SubPad({
  label,
  children,
  onCancel,
}: {
  label: string;
  children: React.ReactNode;
  onCancel: () => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
      <p className="mb-3 text-center text-sm font-medium text-slate-300">{label}</p>
      <div className="grid grid-cols-5 gap-1.5">{children}</div>
      <button onClick={onCancel} className="mt-3 w-full text-xs text-slate-500 hover:text-slate-300">
        ← back
      </button>
    </div>
  );
}

function PadBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-xl bg-slate-800 py-4 text-lg font-bold text-slate-100 active:bg-slate-700"
    >
      {children}
    </button>
  );
}

const WICKET_KINDS: [string, string][] = [
  ["bowled", "Bowled"],
  ["caught", "Caught"],
  ["runOut", "Run out"],
  ["stumped", "Stumped"],
  ["hitWicket", "Hit wicket"],
  ["lbw", "LBW"],
  ["retiredHurt", "Retired hurt"],
  ["obstructingField", "Obstructing"],
];

function WicketPanel(p: Props & { onCancel: () => void }) {
  const [kind, setKind] = useState("bowled");
  const [out, setOut] = useState<"striker" | "nonStriker">("striker");
  const [runs, setRuns] = useState(0);
  const [crossed, setCrossed] = useState(false);
  const needsFielder = kind === "caught" || kind === "runOut" || kind === "stumped";
  const [fielder, setFielder] = useState("");

  return (
    <div className="rounded-2xl border border-red-900/50 bg-slate-900/80 p-4">
      <p className="mb-3 text-center text-sm font-bold uppercase tracking-wide text-red-400">{t("scorer.wicket")}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {WICKET_KINDS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`rounded-lg px-1 py-2 text-xs font-medium transition ${
              kind === k ? "bg-red-600 text-white" : "bg-slate-800 text-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <button
          onClick={() => setOut("striker")}
          className={`rounded-lg py-2.5 text-sm ${out === "striker" ? "bg-red-600/30 text-red-200 ring-1 ring-red-500" : "bg-slate-800 text-slate-300"}`}
        >
          Striker out
        </button>
        <button
          onClick={() => setOut("nonStriker")}
          className={`rounded-lg py-2.5 text-sm ${out === "nonStriker" ? "bg-red-600/30 text-red-200 ring-1 ring-red-500" : "bg-slate-800 text-slate-300"}`}
        >
          Non-striker out
        </button>
      </div>
      <div className="mt-3">
        <p className="mb-1 text-xs text-slate-500">{t("scorer.runsBeforeWicket")}</p>
        <div className="grid grid-cols-4 gap-1.5">
          {[0, 1, 2, 3].map((r) => (
            <button
              key={r}
              onClick={() => setRuns(r)}
              className={`rounded-lg py-2 text-sm font-bold ${runs === r ? "bg-red-600 text-white" : "bg-slate-800 text-slate-300"}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      {needsFielder && (
        <label className="mt-3 block">
          <span className="text-xs text-slate-500">{t("scorer.fielder")}</span>
          <select
            value={fielder}
            onChange={(e) => setFielder(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-sm text-slate-100"
          >
            <option value="">{t("scorer.none")}</option>
            {p.fielders.map((f) => (
              <option key={f.playerId} value={f.playerId}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "runOut" && (
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={crossed} onChange={(e) => setCrossed(e.target.checked)} />
          {t("scorer.crossed")}
        </label>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={p.onCancel} className="rounded-xl border border-slate-700 py-3 text-sm text-slate-300">
          {t("scorer.cancel")}
        </button>
        <button
          onClick={() => p.onWicket(
            {
              kind,
              outPlayerId: out === "striker" ? p.strikerId : p.nonStrikerId,
              ...(fielder ? { fielderIds: [fielder] } : {}),
            },
            runs,
            crossed,
          )}
          className="rounded-xl bg-red-600 py-3 font-bold text-white"
        >
          Record wicket
        </button>
      </div>
    </div>
  );
}
