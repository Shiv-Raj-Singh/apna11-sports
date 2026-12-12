import type { InningsCard, PartnershipInnings, PublicMatch } from "../lib/types";
import { t } from "../lib/strings";

function n(id: string, names: Record<string, string> | undefined): string {
  return names?.[id] ?? id;
}

/** PUBLIC-003 scorecard: innings totals + batting/bowling tables + STAT-005 partnerships. */
export function Scorecard({ match, partnerships }: { match: PublicMatch; partnerships?: PartnershipInnings[] }) {
  const card = match.card;
  if (!card || card.innings.length === 0) {
    return <p className="text-sm text-slate-400">{t("scorecard.empty")}</p>;
  }
  return (
    <div className="space-y-8">
      {card.innings.map((inn: InningsCard, i: number) => (
        <section key={i}>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-300">
            Innings {i + 1} — {inn.runs}/{inn.wickets} ({inn.overs} ov)
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase text-slate-500">
                <th className="py-1.5 pr-2 font-medium">{t("scorecard.batter")}</th>
                <th className="w-10 py-1.5 text-right font-medium">R</th>
                <th className="w-10 py-1.5 text-right font-medium">B</th>
                <th className="w-8 py-1.5 text-right font-medium">4s</th>
                <th className="w-8 py-1.5 text-right font-medium">6s</th>
              </tr>
            </thead>
            <tbody>
              {inn.batsmen.map((b) => (
                <tr key={b.playerId} className="border-b border-slate-800/50">
                  <td className="py-1.5 pr-2">
                    <span className="text-slate-200">{n(b.playerId, match.names)}</span>
                    {b.dismissalText && <span className="block text-xs text-slate-500">{b.dismissalText}</span>}
                  </td>
                  <td className="py-1.5 text-right font-medium text-slate-100">{b.runs}</td>
                  <td className="py-1.5 text-right text-slate-400">{b.balls}</td>
                  <td className="py-1.5 text-right text-slate-400">{b.fours}</td>
                  <td className="py-1.5 text-right text-slate-400">{b.sixes}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">
            {t("scorecard.extras")}: {(inn.extras?.wides ?? 0)}w{(inn.extras?.noBalls ? `, ${inn.extras.noBalls}nb` : "")}
          </p>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase text-slate-500">
                <th className="py-1.5 pr-2 font-medium">{t("scorecard.bowler")}</th>
                <th className="w-12 py-1.5 text-right font-medium">O</th>
                <th className="w-10 py-1.5 text-right font-medium">R</th>
                <th className="w-10 py-1.5 text-right font-medium">W</th>
                <th className="w-12 py-1.5 text-right font-medium">Econ</th>
              </tr>
            </thead>
            <tbody>
              {inn.bowlers.map((b) => (
                <tr key={b.playerId} className="border-b border-slate-800/50">
                  <td className="py-1.5 pr-2 text-slate-200">{n(b.playerId, match.names)}</td>
                  <td className="py-1.5 text-right text-slate-400">{b.overs}</td>
                  <td className="py-1.5 text-right text-slate-400">{b.runs}</td>
                  <td className="py-1.5 text-right font-medium text-slate-100">{b.wickets}</td>
                  <td className="py-1.5 text-right text-slate-400">{b.economy}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {inn.fallOfWickets.length > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              {t("scorecard.fow")}:{" "}
              {inn.fallOfWickets
                .map((f) => `${f.score} (${n(f.playerId, match.names)}, ${f.over})`)
                .join(", ")}
            </p>
          )}
          {(() => {
            const innPartners = partnerships?.find((x) => x.innings === i + 1)?.partnerships ?? [];
            if (innPartners.length === 0) return null;
            return (
              <p className="mt-1.5 text-xs text-slate-500">
                {t("scorecard.partnerships")}:{" "}
                {innPartners
                  .map((p) => `${p.runs} (${p.balls}b) ${p.pair.map((x) => x.name.split(" ")[0]).join(" + ")}`)
                  .join(", ")}
              </p>
            );
          })()}
        </section>
      ))}
    </div>
  );
}
