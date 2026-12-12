/**
 * NFR-008: all UI copy externalized — English source in messages/en.json,
 * Hindi lands as messages/hi.json in Phase 2 without touching components.
 * t("match.needMore", { runs: 12 }) interpolates {placeholders}; missing
 * keys fall back to the key so gaps are visible, never silent.
 */
import en from "../../messages/en.json";

type Dict = Record<string, unknown>;

export function t(path: string, vars?: Record<string, string | number>): string {
  let node: unknown = en as Dict;
  for (const part of path.split(".")) {
    if (!node || typeof node !== "object") return path;
    node = (node as Dict)[part];
  }
  if (typeof node !== "string") return path;
  if (!vars) return node;
  return node.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
