import { PageHero, StepList } from "../../components/site";
import { t } from "../../lib/strings";

export const metadata = { title: "Scorer's guide" };

const STEP_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"] as const;

export default function ScoringDocsPage() {
  const steps = STEP_KEYS.map((k) => ({
    title: t(`docsScoring.${k}title`),
    body: t(`docsScoring.${k}body`),
  }));
  return (
    <div className="space-y-12">
      <PageHero kicker={t("docsScoring.kicker")} title={t("docsScoring.title")} lede={t("docsScoring.lede")} />
      <StepList steps={steps} />
    </div>
  );
}
