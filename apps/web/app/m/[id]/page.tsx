import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { api, ApiNotFound } from "../../lib/api";
import { matchTitle } from "../../lib/format";
import { MatchView } from "./MatchView";

/** PUBLIC-002/003 — live scorecard + commentary, OG-shareable (PUBLIC-006). */

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const m = await api.match(id);
    return {
      title: `${matchTitle(m)} — Apna11`,
      description: m.stageLabel ? `${m.stageLabel} · live score and commentary` : "Live score and commentary",
      openGraph: { title: matchTitle(m) },
    };
  } catch {
    return { title: "Match — Apna11" };
  }
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const match = await api.match(id);
    const [commentary, partnerships, media] = await Promise.all([
      api.commentary(id),
      api.partnerships(id).catch(() => []),
      api.media(match.tournamentId, id).catch(() => []),
    ]);
    return <MatchView initial={match} commentary={commentary} partnerships={partnerships} media={media} />;
  } catch (e) {
    if (e instanceof ApiNotFound) notFound();
    throw e;
  }
}
