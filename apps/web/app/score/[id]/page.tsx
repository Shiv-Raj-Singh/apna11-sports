"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, auth, scorerApi, type Me, type ScorerState } from "../../lib/auth";
import { api } from "../../lib/api";
import type { PublicMatch } from "../../lib/types";
import { ScorerConsole } from "./ScorerConsole";
import { t } from "../../lib/strings";

export default function ScoreMatchPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ me: Me; match: PublicMatch; st: ScorerState | null } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [me, match] = await Promise.all([auth.me(), api.match(id)]);
        // state endpoint needs scorer access — failures just mean pre-toss
        const st = await scorerApi.state(id).catch(() => null);
        setData({ me, match, st });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) router.replace(`/login?next=/score/${id}`);
        else if (e instanceof ApiError && e.status === 403) setError("You are not the scorer for this match.");
        else setError("Could not open this match.");
      }
    })();
  }, [id, router]);

  if (error) {
    return (
      <p className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">{error}</p>
    );
  }
  if (!data) return <p className="pt-10 text-sm text-slate-400">{t("states.loading")} match…</p>;
  return <ScorerConsole me={data.me} initialMatch={data.match} initialState={data.st} />;
}
