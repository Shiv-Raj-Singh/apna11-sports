import Link from "next/link";
import { api } from "./lib/api";
import { isDone, isLive } from "./lib/format";
import type { PublicMatch, Tournament } from "./lib/types";
import { MatchRow } from "./components/MatchRow";
import { Card, Icon, SectionHead } from "./components/site";
import { t as tr } from "./lib/strings";

/** PUBLIC-001 — landing: hero + live board grouped by tournament. */

interface TournamentSection {
  tournament: Tournament;
  sources: Record<string, string>;
  live: PublicMatch[];
  upcoming: PublicMatch[];
  results: PublicMatch[];
}

/** "W:<matchId>" slot refs resolve to "Winner of Semi Final 1" etc. */
function sourceMap(fixtures: PublicMatch[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const m of fixtures) if (m.stageLabel) map[m.id] = m.stageLabel;
  return map;
}

async function loadSections(): Promise<TournamentSection[]> {
  const tournaments = await api.tournaments();
  const sections = await Promise.all(
    tournaments.map(async (t) => {
      let fixtures: PublicMatch[] = [];
      try {
        fixtures = await api.fixtures(t.id);
      } catch {
        /* unpublished tournament — nothing to show yet */
      }
      return {
        tournament: t,
        sources: sourceMap(fixtures),
        live: fixtures.filter(isLive),
        upcoming: fixtures.filter((m) => m.status === "scheduled"),
        results: fixtures.filter(isDone).reverse(),
      };
    }),
  );
  // tournaments with any fixtures first; empties after
  return sections.sort((a, b) => b.live.length + b.upcoming.length + b.results.length
    - (a.live.length + a.upcoming.length + a.results.length));
}

const FEATURES = [
  ["live", "bolt"], ["scorecard", "card"], ["table", "table"],
  ["public", "eye"], ["offline", "signal"], ["roles", "users"],
] as const;

export default async function HomePage() {
  const sections = await loadSections();
  const liveCount = sections.reduce((n, s) => n + s.live.length, 0);
  return (
    <div className="space-y-14">
      {/* hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-emerald-950/70 via-slate-900 to-slate-950 px-6 py-14 sm:px-12 sm:py-20">
        <div className="pointer-events-none absolute -top-32 right-0 h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl" />
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-400">
          {tr("landing.kicker")}
        </p>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-50 sm:text-6xl">
          {tr("landing.headline1")}
          <br />
          <span className="bg-gradient-to-r from-amber-400 to-emerald-400 bg-clip-text text-transparent">
            {tr("landing.headline2")}
          </span>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
          {tr("landing.sub")}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="#board"
            className="rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            {tr("landing.ctaWatch")}
          </a>
          <Link
            href="/score"
            className="rounded-xl border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            {tr("landing.ctaScore")}
          </Link>
          <Link href="/how-it-works" className="px-2 py-3 text-sm font-medium text-slate-400 hover:text-slate-200">
            {tr("landing.ctaHow")} →
          </Link>
        </div>
        {liveCount > 0 && (
          <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
            {liveCount} {tr("landing.liveNow")}
          </p>
        )}
      </section>

      {/* live now — first thing a fan needs */}
      {liveCount > 0 && (
        <section className="space-y-4">
          <SectionHead
            kicker={tr("landing.liveKicker")}
            title={tr("landing.liveHeading")}
          />
          <div className="space-y-2">
            {sections.flatMap((s) =>
              s.live.map((m) => <MatchRow key={m.id} m={m} sources={s.sources} />),
            )}
          </div>
        </section>
      )}

      {/* feature grid */}
      <section className="space-y-6">
        <SectionHead
          kicker={tr("landing.featuresKicker")}
          title={tr("landing.featuresHeading")}
          sub={tr("landing.featuresSub")}
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([k, icon]) => (
            <Card
              key={k}
              icon={<Icon name={icon} />}
              title={tr(`landing.features.${k}.title`)}
              body={tr(`landing.features.${k}.body`)}
            />
          ))}
        </div>
      </section>

      {/* how it works strip */}
      <section className="space-y-6">
        <SectionHead
          kicker={tr("landing.howKicker")}
          title={tr("landing.howHeading")}
          sub={tr("landing.howSub")}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {(["step1", "step2", "step3"] as const).map((k, i) => (
            <div key={k} className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
              <p className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300">
                {i + 1}
              </p>
              <h3 className="mt-3 font-semibold text-slate-100">{tr(`landing.${k}Title`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{tr(`landing.${k}Body`)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* live board */}
      <section id="board" className="scroll-mt-24 space-y-6">
        <SectionHead kicker={tr("landing.boardKicker")} title={tr("landing.boardHeading")} />
        {sections.map(({ tournament: t, sources, live, upcoming, results }) => (
          <section key={t.id} className="space-y-3">
            <Link
              href={`/t/${t.id}`}
              className="text-lg font-semibold text-slate-100 hover:text-amber-400"
            >
              {t.name}
              {t.season ? ` · ${t.season}` : ""}
            </Link>
            <div className="space-y-2">
              {live.map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
              {upcoming.map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
              {results.slice(0, 5).map((m) => <MatchRow key={m.id} m={m} sources={sources} />)}
              {live.length + upcoming.length + results.length === 0 && (
                <p className="text-sm text-slate-500">{tr("home.noFixtures")}</p>
              )}
            </div>
            {results.length > 5 && (
              <Link href={`/t/${t.id}`} className="text-xs text-slate-400 hover:text-slate-200">
                {tr("home.allResults")} ({results.length}) →
              </Link>
            )}
          </section>
        ))}
        {sections.length === 0 && <p className="text-sm text-slate-400">{tr("home.empty")}</p>}
      </section>
    </div>
  );
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Apna11 Sports — Live village cricket" };
