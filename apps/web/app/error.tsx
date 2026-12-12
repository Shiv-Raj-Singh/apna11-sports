"use client";

import { t } from "./lib/strings";

/** UX-007: error states offer retry. */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="py-16 text-center" role="alert">
      <p className="text-lg font-semibold">{t("states.error")}</p>
      <p className="mt-2 text-sm text-slate-400">{t("states.errorSub")}</p>
      <button
        onClick={reset}
        className="mt-6 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
      >
        {t("states.retry")}
      </button>
    </div>
  );
}
