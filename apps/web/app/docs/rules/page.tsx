import { Card, PageHero } from "../../components/site";
import { t } from "../../lib/strings";

export const metadata = { title: "Scoring rules" };

const SECTIONS = ["runs", "extras", "wickets", "overs", "nrr", "result"] as const;

export default function RulesDocsPage() {
  return (
    <div className="space-y-10">
      <PageHero kicker={t("docsRules.kicker")} title={t("docsRules.title")} lede={t("docsRules.lede")} />
      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((k) => (
          <Card key={k} title={t(`docsRules.${k}Title`)} body={t(`docsRules.${k}Body`)} />
        ))}
      </div>
    </div>
  );
}
