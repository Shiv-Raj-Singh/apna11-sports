import { t } from "../lib/strings";
import type { CommentaryRow } from "../lib/types";

/** PUBLIC-003 ball-by-ball feed, newest first (api already orders). */
export function CommentaryFeed({ rows }: { rows: CommentaryRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-slate-400">{t("commentary.empty")}</p>;
  }
  let lastOver = -1;
  return (
    <ol className="space-y-1">
      {rows.map((r) => {
        const key = r.innings * 1000 + r.over;
        const showOver = key !== lastOver;
        lastOver = key;
        const big = r.wicket || r.runs >= 4;
        return (
          <li key={r.seq}>
            {showOver && (
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Over {r.over + 1}
              </p>
            )}
            <div className="flex items-baseline gap-3 py-1">
              <span className="w-12 shrink-0 font-mono text-xs text-slate-500">
                {r.over + 1}.{r.ball}
              </span>
              <span
                className={`text-sm ${big ? "font-semibold text-slate-100" : "text-slate-300"} ${
                  r.wicket ? "text-red-400" : ""
                }`}
              >
                {r.text}
                {r.freeHit && <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">FH</span>}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
