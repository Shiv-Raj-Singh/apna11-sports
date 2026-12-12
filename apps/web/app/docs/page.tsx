import { DocCard, PageHero } from "../components/site";
import { t } from "../lib/strings";

export const metadata = { title: "Docs" };

export default function DocsPage() {
  return (
    <div className="space-y-10">
      <PageHero kicker={t("docs.kicker")} title={t("docs.title")} lede={t("docs.lede")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <DocCard href="/docs/scoring" title={t("docs.scoringTitle")} body={t("docs.scoringBody")} cta={t("docs.open")} />
        <DocCard href="/docs/organizers" title={t("docs.orgTitle")} body={t("docs.orgBody")} cta={t("docs.open")} />
        <DocCard href="/docs/rules" title={t("docs.rulesTitle")} body={t("docs.rulesBody")} cta={t("docs.open")} />
        <DocCard href="/faq" title={t("docs.faqTitle")} body={t("docs.faqBody")} cta={t("docs.open")} />
      </div>
    </div>
  );
}
