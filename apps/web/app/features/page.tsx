import { Card, PageHero, SectionHead } from "../components/site";
import { t, tList } from "../lib/strings";

export const metadata = { title: "Features" };

const GROUPS = [
  { kicker: "features.watchKicker", heading: "features.watchHeading", items: "features.watch" },
  { kicker: "features.scoreKicker", heading: "features.scoreHeading", items: "features.score" },
  { kicker: "features.orgKicker", heading: "features.orgHeading", items: "features.org" },
] as const;

export default function FeaturesPage() {
  return (
    <div className="space-y-12">
      <PageHero kicker={t("features.kicker")} title={t("features.title")} lede={t("features.lede")} />
      {GROUPS.map((g) => (
        <section key={g.heading} className="space-y-5">
          <SectionHead kicker={t(g.kicker)} title={t(g.heading)} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tList<{ title: string; body: string }>(g.items).map((f) => (
              <Card key={f.title} title={f.title} body={f.body} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
