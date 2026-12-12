/**
 * NFR-008: all UI copy externalized — English source in messages/en.json,
 * Hindi lands as messages/hi.json in Phase 2 without touching components.
 * t("match.needMore", { runs: 12 }) interpolates {placeholders}; missing
 * keys fall back to the key so gaps are visible, never silent.
 */
import en from "../../messages/en.json";

type Dict = Record<string, unknown>;

function node(path: string): unknown {
  let cur: unknown = en as Dict;
  for (const part of path.split(".")) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Dict)[part];
  }
  return cur;
}

export function t(path: string, vars?: Record<string, string | number>): string {
  const value = node(path);
  if (typeof value !== "string") return path;
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

/** Structured copy (arrays/objects) — steps, FAQ items, feature lists. */
export function tList<T>(path: string): T[] {
  const value = node(path);
  return Array.isArray(value) ? (value as T[]) : [];
}
