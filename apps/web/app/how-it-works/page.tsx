import Link from "next/link";
import { PageHero, StepList } from "../components/site";
import { t, tList } from "../lib/strings";

export const metadata = { title: "How it works" };

export default function HowItWorksPage() {
  const steps = tList<{ title: string; body: string }>("how.steps");
  return (
    <div className="space-y-12">
      <PageHero kicker={t("how.kicker")} title={t("how.title")} lede={t("how.lede")} />
      <StepList steps={steps} />
      <section className="rounded-2xl border border-emerald-800/50 bg-emerald-950/30 p-6">
        <h2 className="font-semibold text-slate-100">{t("how.ctaTitle")}</h2>
        <p className="mt-1.5 text-sm text-slate-400">{t("how.ctaBody")}</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
        >
          {t("how.ctaButton")}
        </Link>
      </section>
    </div>
  );
}
