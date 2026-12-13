"use client";

/**
 * UX-001 scoring screen: toss → start → ball-by-ball → result.
 * One-handed layout — delivery pad in the bottom third; pending count
 * always visible (SCORE-005); every write resyncs ground truth.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { ApiError, scorerApi, type DeliveryPayload, type Me, type Roster, type ScorerState } from "../../lib/auth";
import { api, socketUrl } from "../../lib/api";
import { drain, enqueue, queueSize } from "../../lib/pending-queue";
import { isLive, matchTitle, teamName } from "../../lib/format";
import type { PublicMatch } from "../../lib/types";
import { DeliveryPad } from "./DeliveryPad";
import { ParticipantPickers } from "./ParticipantPickers";
import { t } from "../../lib/strings";
import { PotmPicker } from "./PotmPicker";

interface Props {
  me: Me;
  initialMatch: PublicMatch;
  initialState: ScorerState | null;
}

export function ScorerConsole({ me, initialMatch, initialState }: Props) {
  const [match, setMatch] = useState(initialMatch);
  const [st, setSt] = useState<ScorerState | null>(initialState);
  const [pending, setPending] = useState(0);
  const [queued, setQueued] = useState(() => queueSize(initialMatch.id));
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

  // RES-007: failed balls park locally; drain on reconnect under their
  // idempotency keys — never lost or duplicated.
  const queueBall = useCallback(
    (p: DeliveryPayload) => setQueued(enqueue(match.id, p)),
    [match.id],
  );
  useEffect(() => {
    const flush = async () => {
      setQueued(await drain(match.id, (p) => scorerApi.delivery(match.id, p)));
      if (queueSize(match.id) === 0) await refresh();
    };
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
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
      <ScoreStrip match={match} st={st} pending={pending} queued={queued} error={error} />

      {match.status === "scheduled" && !match.toss ? (
        <TossPanel match={match} act={act} />
      ) : st === null ? (
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-center">
          <p className="text-sm text-slate-300">{t("score.stateError")}</p>
          <button
            onClick={() => void refresh()}
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800"
          >
            {t("states.retry")}
          </button>
        </div>
      ) : match.status === "scheduled" || match.status === "toss" ? (
        <StartPanel match={match} st={st} act={act} />
      ) : match.status === "live" || match.status === "inningsBreak" ? (
        <ScoringPanel match={match} st={st} act={act} onQueue={queueBall} />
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
  queued,
  error,
}: {
  match: PublicMatch;
  st: ScorerState | null;
  pending: number;
  queued: number;
  error: string;
}) {
  const inn = st?.card?.innings.at(-1);
  return (
    <div aria-live="polite" className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-100">{matchTitle(match)}</p>
          <p className="text-xs text-slate-500">
            {[match.stageLabel, `v${st?.version ?? match.version ?? 0}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {pending + queued > 0 && (
          <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold uppercase text-amber-400">
            {t("score.pending", { count: pending + queued })}
          </span>
        )}
      </div>
      {inn && (
        <p className="mt-2 font-mono text-2xl font-bold text-amber-400">
          {inn.runs}/{inn.wickets}
          <span className="ml-2 text-sm font-medium text-slate-400">({inn.overs} ov)</span>
          {isLive(match) && inn.target != null && (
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
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{t("score.toss")}</h2>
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
            {t(d === "bat" ? "score.batFirst" : "score.fieldFirst")}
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
        {t("score.recordToss")}
      </button>
    </section>
  );
}

/* ---------- start ---------- */

/** TEAM-006/MATCH-002: scorer picks each team's XI from its active squad,
 *  sized playingSquadSize, captain included — Open scoring unlocks once
 *  both lineups are saved. */
function StartPanel({
  match,
  st,
  act,
}: {
  match: PublicMatch;
  st: ScorerState | null;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const size = st?.playingSquadSize ?? 11;
  const savedA = st?.xi.teamA.length ?? 0;
  const savedB = st?.xi.teamB.length ?? 0;
  const ready = savedA === size && savedB === size;
  const xiCount = savedA + savedB;
  return (
    <section className="space-y-3">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{t("score.start")}</h2>
        <p className="mt-2 text-sm text-slate-300">
          Toss: <span className="font-medium">{match.toss?.decision === "bat" ? "bat" : "field"}</span> ·{" "}
          {t("score.xi")}: <span className="font-medium">{xiCount}/{size * 2}</span>
        </p>
        {!ready && <p className="mt-1 text-xs text-amber-400">{t("score.xiHint")}</p>}
      </div>
      <XiEditor matchId={match.id} team={match.teamA} saved={st?.xi.teamA ?? []} squad={st?.squads?.teamA ?? []} size={size} act={act} />
      <XiEditor matchId={match.id} team={match.teamB} saved={st?.xi.teamB ?? []} squad={st?.squads?.teamB ?? []} size={size} act={act} />
      <button
        disabled={!ready}
        onClick={() => void act(() => scorerApi.start(match.id))}
        className="w-full rounded-xl bg-amber-500 py-3 font-semibold text-slate-950 disabled:opacity-40"
      >
        {t("score.openScoring")}
      </button>
    </section>
  );
}

function XiEditor({
  matchId,
  team,
  saved,
  squad,
  size,
  act,
}: {
  matchId: string;
  team: { id?: string; name?: string; code?: string };
  saved: Roster[];
  squad: Roster[];
  size: number;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const savedIds = useMemo(() => new Set(saved.map((r) => r.playerId)), [saved]);
  const savedCaptain = saved.find((r) => r.role === "captain")?.playerId ?? "";
  const [picked, setPicked] = useState<string[]>(saved.map((r) => r.playerId));
  const [captain, setCaptain] = useState(savedCaptain);
  useEffect(() => {
    setPicked(saved.map((r) => r.playerId));
    setCaptain(savedCaptain);
  }, [saved, savedCaptain]);

  const missing = size - picked.length;
  const dirty =
    picked.length !== saved.length || picked.some((id) => !savedIds.has(id)) || captain !== savedCaptain;
  const canSave = missing === 0 && !!captain;

  const status = !team.id
    ? t("score.xiNoTeam")
    : squad.length < size
      ? t("score.xiSmallSquad", { count: squad.length, size })
      : saved.length === size && !dirty
        ? t("score.xiSaved")
        : missing > 0
          ? t("score.xiNeed", { count: missing })
          : !captain
            ? t("score.xiNeedCaptain")
            : t("score.xiUnsaved");

  const toggle = (id: string) => {
    setPicked((cur) => {
      if (cur.includes(id)) {
        if (id === captain) setCaptain("");
        return cur.filter((x) => x !== id);
      }
      return cur.length < size ? [...cur, id] : cur;
    });
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">{teamName(team)}</h3>
        <span
          className={`text-[11px] font-semibold uppercase tracking-wide ${
            saved.length === size && !dirty ? "text-emerald-400" : "text-amber-400"
          }`}
        >
          {status}
        </span>
      </div>
      {squad.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {squad.map((p) => {
            const on = picked.includes(p.playerId);
            return (
              <button
                key={p.playerId}
                onClick={() => toggle(p.playerId)}
                className={`truncate rounded-lg border px-2 py-2 text-xs font-medium transition ${
                  on
                    ? "border-amber-500 bg-amber-500/15 text-amber-200"
                    : "border-slate-700 text-slate-300 hover:border-slate-500"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {t("score.xiCaptain")}
        </label>
        <select
          value={captain}
          onChange={(e) => setCaptain(e.target.value)}
          className="min-w-0 flex-1 truncate rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-sm text-slate-100"
        >
          <option value="">{t("scorer.pick")}</option>
          {squad
            .filter((p) => picked.includes(p.playerId))
            .map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.name}
              </option>
            ))}
        </select>
        <button
          disabled={!canSave || !dirty}
          onClick={() => void act(() => scorerApi.submitXi(matchId, team.id ?? "", picked, captain))}
          className="shrink-0 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40"
        >
          {t("score.xiSave")}
        </button>
      </div>
    </div>
  );
}

/* ---------- scoring (live) ---------- */

/** At innings break the last card innings is the completed one — the next
 *  innings is always the other team batting. */
function activeBattingTeamId(
  status: string,
  lastInningsBattingId: string | undefined,
  teamAId: string | undefined,
  teamBId: string | undefined,
): string | undefined {
  if (status !== "inningsBreak" || !lastInningsBattingId) return lastInningsBattingId;
  return lastInningsBattingId === teamAId ? teamBId : teamAId;
}

function ScoringPanel({
  match,
  st,
  act,
  onQueue,
}: {
  match: PublicMatch;
  st: ScorerState;
  act: (fn: () => Promise<unknown>) => Promise<void>;
  onQueue: (payload: DeliveryPayload) => void;
}) {
  const card = st.card;
  const inn = card?.innings.at(-1);
  const battingTeamId = activeBattingTeamId(match.status, inn?.battingTeamId, match.teamA.id, match.teamB?.id);
  const battingXI = useMemo(
    () => (battingTeamId === match.teamA.id ? st.xi.teamA : st.xi.teamB),
    [battingTeamId, match.teamA.id, st.xi],
  );
  const bowlingXI = useMemo(
    () => (battingTeamId === match.teamA.id ? st.xi.teamB : st.xi.teamA),
    [battingTeamId, match.teamA.id, st.xi],
  );

  // participant picks — default from engine ground truth each resync
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  useEffect(() => {
    if (match.status === "inningsBreak") {
      setStriker("");
      setNonStriker("");
      setBowler("");
      return;
    }
    setStriker(card?.current?.strikerId ?? "");
    setNonStriker(card?.current?.nonStrikerId ?? "");
    setBowler(st.lastBowlerId ?? "");
  }, [st, match.status]);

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
      void act(() =>
        scorerApi.delivery(match.id, payload).catch((e) => {
          // Non-ApiError = network down after retries — park the ball,
          // drain on reconnect (RES-007). ApiError surfaces normally.
          if (!(e instanceof ApiError)) {
            onQueue(payload);
            return;
          }
          throw e;
        }),
      );
    },
    [act, match.id, onQueue, st.next, st.version, striker, nonStriker, bowler, card?.nextBallFreeHit],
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
        disabled={!striker || !nonStriker || !bowler || !st.next}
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
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{t("score.matchOver")}</h2>
      <p className="mt-2 text-sm text-slate-300">
        {match.result?.margin ?? st?.card?.result?.margin ?? t("score.resultPending")}
      </p>
      {canApprove && !match.result && (
        <button
          onClick={() => void act(() => scorerApi.computeResult(match.id))}
          className="mt-3 w-full rounded-xl border border-slate-700 py-3 text-sm font-medium text-slate-200"
        >
          {t("score.computeResult")}
        </button>
      )}
      {canApprove && match.result?.status === "provisional" && (
        <button
          onClick={() => void act(() => scorerApi.approve(match.id))}
          className="mt-3 w-full rounded-xl bg-emerald-500 py-3 font-semibold text-slate-950"
        >
          {t("score.approve")}
        </button>
      )}
      {canApprove && match.result && <PotmPicker match={match} st={st} act={act} />}
    </section>
  );
}

function DonePanel({ match }: { match: PublicMatch }) {
  return (
    <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-center text-sm text-slate-300">
      {match.result?.margin ?? match.status}
    </p>
  );
}
