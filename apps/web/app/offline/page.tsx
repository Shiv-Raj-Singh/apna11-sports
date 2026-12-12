import Link from "next/link";
import { t } from "../lib/strings";

/** NFR-004: offline fallback served by the service worker. */
export default function OfflinePage() {
  return (
    <div className="py-16 text-center">
      <p className="text-lg font-semibold">{t("states.offline")}</p>
      <p className="mt-2 text-sm text-slate-400">{t("states.offlineSub")}</p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950">
        {t("states.retry")}
      </Link>
    </div>
  );
}
