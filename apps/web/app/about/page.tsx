import { Card, PageHero, SectionHead } from "../components/site";
import { t } from "../lib/strings";

export const metadata = { title: "About" };

const WHO = ["fans", "players", "scorers", "organizers"] as const;
const PRINCIPLES = ["principle1", "principle2", "principle3"] as const;

export default function AboutPage() {
  return (
    <div className="space-y-12">
      <PageHero kicker={t("about.kicker")} title={t("about.title")} lede={t("about.lede")} />
      <section className="max-w-3xl space-y-4 text-base leading-relaxed text-slate-300">
        <p>{t("about.p1")}</p>
        <p>{t("about.p2")}</p>
      </section>
      <section className="space-y-6">
        <SectionHead kicker={t("about.whoKicker")} title={t("about.whoHeading")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WHO.map((k) => (
            <Card key={k} title={t(`about.${k}.title`)} body={t(`about.${k}.body`)} />
          ))}
        </div>
      </section>
      <section className="space-y-6">
        <SectionHead kicker={t("about.principlesKicker")} title={t("about.principlesHeading")} />
        <div className="grid gap-4 sm:grid-cols-3">
          {PRINCIPLES.map((k) => (
            <Card key={k} title={t(`about.${k}.title`)} body={t(`about.${k}.body`)} />
          ))}
        </div>
      </section>
    </div>
  );
}
