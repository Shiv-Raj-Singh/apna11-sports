"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { chaseRuns, isLive, matchTitle, resultLabel, statusLabel, teamName } from "../../lib/format";
import { useLiveMatch } from "../../lib/live";
import type { CommentaryRow, PartnershipInnings, PublicMatch } from "../../lib/types";
import { MediaGallery } from "../../components/MediaGallery";
import type { MediaRow } from "../../lib/api";
import { CommentaryFeed } from "../../components/CommentaryFeed";
import { Scorecard } from "../../components/Scorecard";
import { t } from "../../lib/strings";

/**
 * UX-002 score-first header: teams, current innings total, target/chase,
 * then scorecard + ball-by-ball commentary. Live updates via socket,
 * 15s polling fallback (PUBLIC-002).
 */
export function MatchView({
  initial,
  commentary,
  partnerships,
  media,
}: {
  initial: PublicMatch;
  commentary: CommentaryRow[];
  partnerships: PartnershipInnings[];
  media: MediaRow[];
}) {
  const { match, connected } = useLiveMatch(initial.id, initial);
  const [rows, setRows] = useState(commentary);
  const [partners, setPartners] = useState(partnerships);
  const [tab, setTab] = useState<"scorecard" | "commentary">("scorecard");

  const live = isLive(match);

  // refresh commentary + partnerships whenever the match version advances
  const version = match.version;
  const seenVersion = useRef(version);
  useEffect(() => {
    if (version !== seenVersion.current) {
      seenVersion.current = version;
      void api.commentary(match.id).then(setRows).catch(() => undefined);
      void api.partnerships(match.id).then(setPartners).catch(() => undefined);
    }
  }, [version, match.id]);

  return (
    <div>
      <ScoreHeader match={match} connected={connected} live={live} />

      {/* tabs */}
      <div className="mt-6 flex gap-1 rounded-lg bg-slate-900 p-1">
        {(["scorecard", "commentary"] as const).map((tabKey) => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`flex-1 rounded-md py-2 text-sm font-medium capitalize transition ${
              tab === tabKey ? "bg-slate-700 text-slate-100" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {t(`match.${tabKey}`)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {tab === "scorecard" ? <Scorecard match={match} partnerships={partners} /> : <CommentaryFeed rows={rows} />}
      </div>
      <MediaGallery media={media} title={t("match.moments")} />
    </div>
  );
}

/** UX-002: score first — big innings total, target/chase, live indicator. */
function ScoreHeader({ match, connected, live }: { match: PublicMatch; connected: boolean; live: boolean }) {
  const inn = match.card?.innings.at(-1);
  const chase = chaseRuns(match);
  const batting = inn?.battingTeamId;
  const battingName =
    batting === match.teamA.id ? teamName(match.teamA) : batting === match.teamB.id ? teamName(match.teamB) : "";
  return (
    <div aria-live="polite" className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <p className="text-xs uppercase tracking-wide text-slate-500">
        {[match.stageLabel, match.venue?.name].filter(Boolean).join(" · ")}
      </p>
      <h1 className="mt-1 text-lg font-semibold text-slate-100">{matchTitle(match)}</h1>
      {inn ? (
        <p className="mt-2 font-mono text-3xl font-bold text-amber-400">
          {battingName} {inn.runs}/{inn.wickets}
          <span className="ml-2 text-base font-medium text-slate-400">({inn.overs} ov)</span>
        </p>
      ) : (
        <p className="mt-2 text-xl font-semibold text-slate-200">{statusLabel(match)}</p>
      )}
      {chase && (
        <p className="mt-1 text-sm text-slate-300">
          {t("match.needMore", { runs: chase.remaining })} · {t("match.target", { target: chase.target })}
        </p>
      )}
      {resultLabel(match) && <p className="mt-1 text-sm font-medium text-emerald-400">{resultLabel(match)}</p>}
      <PotmLine match={match} />
      {live && <LiveBadge connected={connected} />}
    </div>
  );
}

function PotmLine({ match }: { match: PublicMatch }) {
  const id = match.result?.playerOfMatchId;
  const name = id ? match.names?.[id] : undefined;
  if (!name) return null;
  return <p className="mt-1 text-xs text-slate-400">{t("match.potm")} · {name}</p>;
}

function LiveBadge({ connected }: { connected: boolean }) {
  return (
    <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide">
      <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "animate-pulse bg-amber-400"}`} />
      <span className={connected ? "text-emerald-400" : "text-amber-500"}>
        {connected ? t("match.live") : t("match.fallback")}
      </span>
    </p>
  );
}
