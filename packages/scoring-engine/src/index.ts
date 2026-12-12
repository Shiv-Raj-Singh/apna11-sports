/**
 * @apna11/scoring-engine — pure, dependency-free cricket scoring rules.
 *
 * Hard rule (KB-ENG-PRINCIPLES #4): this package has ZERO I/O — if it
 * imports Prisma, HTTP, Socket.IO or node_modules, it is wrong.
 * Same (context, profile, delivery log) -> same MatchState, always.
 */
export * from "./types";
export * from "./profile";
export * from "./errors";
export { createMatch, applyDelivery } from "./engine";
export { replayMatch, previewUndo } from "./replay";
export { matchCard, inningsCard, formatOvers } from "./derive";
export type { MatchCard, InningsCard, ExtrasView } from "./derive";
