import type { Delivery } from "@apna11/scoring-engine";

/**
 * SCORE-008: auto ball-by-ball commentary text from delivery data.
 * Names resolve via the caller-supplied map (public whitelist names).
 */
export function describeDelivery(d: Delivery, names: Map<string, string>): string {
  const at = `${d.innings}.${d.over + 1}.${d.ball}`;
  const who = (id: string) => names.get(id) ?? id;
  const parts: string[] = [];

  if (d.extras?.type === "wide") parts.push(`wide +${d.extras.runs}`);
  if (d.extras?.type === "noBall") parts.push(`no ball +${d.extras.runs}`);
  if (d.extras?.type === "correction") parts.push(`correction +${d.extras.runs}`);
  if (d.runsOffBat > 0) parts.push(`${d.runsOffBat} run${d.runsOffBat === 1 ? "" : "s"}`);
  if (d.wicket) {
    const fielder =
      d.wicket.fielderIds?.length ? ` (${who(d.wicket.fielderIds[0]!)})` : "";
    parts.push(`WICKET ${d.wicket.kind} ${who(d.wicket.outPlayerId)}${fielder}`);
  }
  if (parts.length === 0) parts.push("dot ball");
  if (d.freeHit) parts.push("(free hit)");

  return `${at} ${who(d.bowlerId)} to ${who(d.strikerId)} — ${parts.join(", ")}`;
}
