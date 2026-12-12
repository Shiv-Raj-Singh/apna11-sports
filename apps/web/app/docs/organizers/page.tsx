import { PageHero, StepList } from "../../components/site";
import { t } from "../../lib/strings";

export const metadata = { title: "Organizer's guide" };

const STEP_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

export default function OrganizersDocsPage() {
  const steps = STEP_KEYS.map((k) => ({
    title: t(`docsOrganizers.${k}title`),
    body: t(`docsOrganizers.${k}body`),
  }));
  return (
    <div className="space-y-12">
      <PageHero kicker={t("docsOrganizers.kicker")} title={t("docsOrganizers.title")} lede={t("docsOrganizers.lede")} />
      <StepList steps={steps} />
    </div>
  );
}
