import { PageHero } from "../components/site";
import { t, tList } from "../lib/strings";

export const metadata = { title: "FAQ" };

export default function FaqPage() {
  const items = tList<{ q: string; a: string }>("faq.items");
  return (
    <div className="space-y-10">
      <PageHero kicker={t("faq.kicker")} title={t("faq.title")} lede={t("faq.lede")} />
      <dl className="space-y-3">
        {items.map((f) => (
          <div key={f.q} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <dt className="font-semibold text-slate-100">{f.q}</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-slate-400">{f.a}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
