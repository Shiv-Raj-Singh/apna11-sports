"use client";

/**
 * UX-001 scoring screen: toss → start → ball-by-ball → result.
 * One-handed layout — delivery pad in the bottom third; pending count
 * always visible (SCORE-005); every write resyncs ground truth.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { ApiError, scorerApi, type DeliveryPayload, type Me, type ScorerState } from "../../lib/auth";
import { api, socketUrl } from "../../lib/api";
import { matchTitle, teamName } from "../../lib/format";
import type { PublicMatch } from "../../lib/types";
import { DeliveryPad } from "./DeliveryPad";
import { ParticipantPickers } from "./ParticipantPickers";

interface Props {
  me: Me;
  initialMatch: PublicMatch;
  initialState: ScorerState | null;
}

export function ScorerConsole({ me, initialMatch, initialState }: Props) {
  const [match, setMatch] = useState(initialMatch);
  const [st, setSt] = useState<ScorerState | null>(initialState);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");
  const busy = useRef(0);

  const refresh = useCallback(async () => {
    const [m, s] = await Promise.all([
      api.match(match.id),
      scorerApi.state(match.id).catch(() => null),
    ]);
    setMatch(m);
    setSt(s);
  }, [match.id]);

  /** Every write: pending++, call, resync ground truth (SCORE-005). */
  const act = useCallback(
    async (fn: () => Promise<unknown>) => {
      busy.current += 1;
      setPending(busy.current);
      setError("");
      try {
        await fn();
        await refresh();
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          await refresh();
          setError("State changed — reloaded the latest score.");
        } else {
          setError(e instanceof ApiError ? e.message : "Request failed");
        }
      } finally {
        busy.current -= 1;
        setPending(busy.current);
      }
    },
    [refresh],
  );

  // /scorer namespace — another scorer or admin writing resyncs us
  useEffect(() => {
    const socket = io(`${socketUrl()}/scorer`, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socket.on("connect", () => socket.emit("subscribe", { matchId: match.id }));
    socket.on("update", () => void refresh());
    return () => {
      socket.disconnect();
    };
  }, [match.id, refresh]);

  const canApprove = useMemo(
    () =>
      me.roles.some(
        (r) =>
          r.role === "superAdmin" ||
          ((r.role === "tournamentAdmin" || r.role === "organizer") &&
            r.scopeType === "tournament" &&
            r.scopeId === match.tournamentId),
      ),
    [me.roles, match.tournamentId],
  );

  return (
    <div className="space-y-4 pb-24">
      <ScoreStrip match={match} st={st} pending={pending} error={error} />

      {st === null || (match.status === "scheduled" && !match.toss) ? (
        <TossPanel match={match} act={act} />
      ) : match.status === "scheduled" || match.status === "toss" ? (
        <StartPanel match={match} act={act} />
      ) : match.status === "live" || match.status === "inningsBreak" ? (
        <ScoringPanel match={match} st={st} act={act} />
      ) : match.status === "completed" ? (
        <ResultPanel match={match} st={st} canApprove={canApprove} act={act} />
      ) : (
        <DonePanel match={match} />
      )}
    </div>
  );
}

/* ---------- header strip ---------- */

function ScoreStrip({
  match,
  st,
  pending,
  error,
}: {
  match: PublicMatch;
  st: ScorerState | null;
  pending: number;
  error: string;
}) {
  const inn = st?.card?.innings.at(-1);
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-100">{matchTitle(match)}</p>
          <p className="text-xs text-slate-500">
            {[match.stageLabel, `v${st?.version ?? match.version ?? 0}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {pending > 0 && (
          <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold uppercase text-amber-400">
            {pending} pending
          </span>
        )}
      </div>
      {inn && (
        <p className="mt-2 font-mono text-2xl font-bold text-amber-400">
          {inn.runs}/{inn.wickets}
          <span className="ml-2 text-sm font-medium text-slate-400">({inn.overs} ov)</span>
          {inn.target != null && (
            <span className="ml-2 text-sm font-normal text-slate-300">
              need {Math.max(0, inn.target - inn.runs)} · tgt {inn.target}
            </span>
          )}
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}

/* ---------- toss ---------- */

function TossPanel({ match, act }: { match: PublicMatch; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [winner, setWinner] = useState<string | null>(null);
  const [decision, setDecision] = useState<"bat" | "field">("bat");
  const teams = [match.teamA, match.teamB].filter((t) => t.id);
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Toss</h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {teams.map((t) => (
          <button
            key={t.id}
            onClick={() => setWinner(t.id ?? null)}
            className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${
              winner === t.id ? "border-amber-500 bg-amber-500/10 text-amber-300" : "border-slate-700 text-slate-200"
            }`}
          >
            {teamName(t)}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {(["bat", "field"] as const).map((d) => (
          <button
            key={d}
            onClick={() => setDecision(d)}
            className={`rounded-xl border px-3 py-2.5 text-sm capitalize transition ${
              decision === d ? "border-amber-500 bg-amber-500/10 text-amber-300" : "border-slate-700 text-slate-300"
            }`}
          >
            {d === "bat" ? "Bat first" : "Field first"}
          </button>
        ))}
      </div>
      <button
        disabled={!winner}
        onClick={() => {
          if (winner) void act(() => scorerApi.toss(match.id, winner, decision));
        }}
        className="mt-3 w-full rounded-xl bg-amber-500 py-3 font-semibold text-slate-950 disabled:opacity-40"
      >
        Record toss
      </button>
    </section>
  );
}

/* ---------- start ---------- */

function StartPanel({ match, act }: { match: PublicMatch; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Start match</h2>
      <p className="mt-2 text-sm text-slate-300">
        Toss: <span className="font-medium">{match.toss?.decision === "bat" ? "bat" : "field"}</span> ·
        XIs: <span className="font-medium">{match.xiCount ?? 0}/22</span>
      </p>
      <button
        onClick={() => void act(() => scorerApi.start(match.id))}
        className="mt-3 w-full rounded-xl bg-amber-500 py-3 font-semibold text-slate-950"
      >
        Open scoring
      </button>
    </section>
  );
}

/* ---------- scoring (live) ---------- */

function ScoringPanel({
  match,
  st,
  act,
}: {
  match: PublicMatch;
  st: ScorerState;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const card = st.card;
  const inn = card?.innings.at(-1);
  const battingXI = useMemo(
    () => (inn?.battingTeamId === match.teamA.id ? st.xi.teamA : st.xi.teamB),
    [inn?.battingTeamId, match.teamA.id, st.xi],
  );
  const bowlingXI = useMemo(
    () => (inn?.battingTeamId === match.teamA.id ? st.xi.teamB : st.xi.teamA),
    [inn?.battingTeamId, match.teamA.id, st.xi],
  );

  // participant picks — default from engine ground truth each resync
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  useEffect(() => {
    setStriker(card?.current?.strikerId ?? "");
    setNonStriker(card?.current?.nonStrikerId ?? "");
    setBowler(st.lastBowlerId ?? "");
  }, [st]);

  const send = useCallback(
    (
      runs: number,
      extras?: DeliveryPayload["extras"],
      wicket?: DeliveryPayload["wicket"],
      crossed?: boolean,
    ) => {
      if (!st.next) return;
      const payload: DeliveryPayload = {
        idempotencyKey: crypto.randomUUID(),
        expectedVersion: st.version,
        innings: st.next.innings,
        over: st.next.over,
        ball: st.next.ball,
        strikerId: striker,
        nonStrikerId: nonStriker,
        bowlerId: bowler,
        runsOffBat: runs,
        freeHit: card?.nextBallFreeHit ?? false,
        ...(extras ? { extras } : {}),
        ...(wicket ? { wicket } : {}),
        ...(crossed ? { crossedOnWicket: true } : {}),
      };
      void act(() => scorerApi.delivery(match.id, payload));
    },
    [act, match.id, st.next, st.version, striker, nonStriker, bowler, card?.nextBallFreeHit],
  );

  if (!card || !inn) return null;

  const needsBatsman = card.awaitingBatsman || !striker || !nonStriker;
  const needsBowler = card.awaitingBowler || !bowler;

  return (
    <>
      {match.status === "inningsBreak" && (
        <p className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-3 text-center text-sm text-amber-200">
          Innings break — pick the new batsmen and bowler to start innings 2
        </p>
      )}
      <ParticipantPickers
        battingXI={battingXI}
        bowlingXI={bowlingXI}
        dismissedIds={st.dismissedIds}
        retiredHurtIds={st.retiredHurtIds}
        lastBowlerId={st.lastBowlerId}
        awaitingBatsman={needsBatsman}
        awaitingBowler={needsBowler}
        striker={striker}
        nonStriker={nonStriker}
        bowler={bowler}
        onChange={(k, v) => (k === "striker" ? setStriker(v) : k === "nonStriker" ? setNonStriker(v) : setBowler(v))}
      />
      <DeliveryPad
        disabled={needsBatsman || needsBowler || !st.next}
        freeHit={card.nextBallFreeHit ?? false}
        strikerId={striker}
        nonStrikerId={nonStriker}
        fielders={bowlingXI}
        onRuns={(r) => send(r)}
        onExtras={(e, runs) => send(runs, e)}
        onWicket={(w, runs, crossed) => send(runs, undefined, w, crossed)}
        onUndo={() => {
          if (window.confirm("Undo the last ball?")) {
            void act(() => scorerApi.undo(match.id, st.version));
          }
        }}
        onPause={(reason) => void act(() => scorerApi.interruption(match.id, "start", reason))}
        onResume={() => void act(() => scorerApi.interruption(match.id, "end", "Play resumed"))}
      />
    </>
  );
}

/* ---------- result ---------- */

function ResultPanel({
  match,
  st,
  canApprove,
  act,
}: {
  match: PublicMatch;
  st: ScorerState | null;
  canApprove: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Match over</h2>
      <p className="mt-2 text-sm text-slate-300">
        {match.result?.margin ?? st?.card?.result?.margin ?? "Result pending"}
      </p>
      {canApprove && !match.result && (
        <button
          onClick={() => void act(() => scorerApi.computeResult(match.id))}
          className="mt-3 w-full rounded-xl border border-slate-700 py-3 text-sm font-medium text-slate-200"
        >
          Compute provisional result
        </button>
      )}
      {canApprove && match.result?.status === "provisional" && (
        <button
          onClick={() => void act(() => scorerApi.approve(match.id))}
          className="mt-3 w-full rounded-xl bg-emerald-500 py-3 font-semibold text-slate-950"
        >
          Approve result
        </button>
      )}
      {canApprove && match.result && <PotmPicker match={match} st={st} act={act} />}
    </section>
  );
}

/** STAT-008: organizer picks Player of the Match from the two XIs (audited). */
function PotmPicker({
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
      <label className="text-xs uppercase tracking-wide text-slate-500">Player of the Match</label>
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

function DonePanel({ match }: { match: PublicMatch }) {
  return (
    <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-center text-sm text-slate-300">
      {match.result?.margin ?? match.status}
    </p>
  );
}
