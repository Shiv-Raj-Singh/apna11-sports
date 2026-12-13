"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { pingVisit } from "../lib/auth";

/** ANLY-001: one visitor ping per unique path per browser session. */
export function VisitPing() {
  const path = usePathname();
  useEffect(() => {
    pingVisit(path);
  }, [path]);
  return null;
}
