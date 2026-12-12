/**
 * Demo catalog — every demo row's stable id and static content (DEMO-001/002/006).
 * Pure data + tiny helpers; no I/O.
 */
import type { RulesProfile as EngineProfile } from "@apna11/scoring-engine";

/** Constant tables are complete by construction — fail loudly if not. */
export function at<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new Error(`seed table missing index ${i}`);
  return v;
}

export const RP = "demo-rp-tennis";
export const TID = "demo-tournament";
export const ORG = "demo-organizer";
export const SCORER = "demo-scorer";

export const VENUES = [
  { id: "demo-venue-school", name: "Rampur School Ground", locality: "Rampur" },
  { id: "demo-venue-canal", name: "Canal Side Field", locality: "Kalyanpur" },
];

export const TEAMS = [
  { id: "demo-team-rampur", name: "Rampur Royals", code: "RPR", village: "Rampur", tag: "rampur" },
  { id: "demo-team-chandanpur", name: "Chandanpur Chargers", code: "CHG", village: "Chandanpur", tag: "chandanpur" },
  { id: "demo-team-bithoor", name: "Bithoor Blasters", code: "BTB", village: "Bithoor", tag: "bithoor" },
  { id: "demo-team-kalyanpur", name: "Kalyanpur Kings", code: "KPK", village: "Kalyanpur", tag: "kalyanpur" },
];

// 44 realistic village-cricket names (DEMO-002 — no "Player 1")
const NAMES: string[][] = [
  ["Ramesh Yadav", "Sonu Prajapati", "Deepak Chauhan", "Irfan Ansari", "Bhola Nishad", "Vikas Tomar", "Ajay Maurya", "Kishore Bind", "Harish Dubey", "Pintu Kumar", "Shamsher Ali"],
  ["Suresh Rathore", "Manoj Verma", "Firoz Khan", "Raju Pal", "Ganesh Tiwari", "Zahid Hussain", "Bhupinder Singh", "Tinku Gupta", "Naresh Kushwaha", "Wasim Sheikh", "Monu Sharma"],
  ["Mahesh Singh", "Sunil Yadav", "Altaf Ansari", "Mukesh Pandey", "Pawan Kumar", "Jaspal Singh", "Anil Chauhan", "Salman Khan", "Dinesh Bind", "Chotu Nishad", "Gurmeet Singh"],
  ["Dinesh Verma", "Rahul Maurya", "Kuldeep Tomar", "Ravi Prajapati", "Harpreet Singh", "Sanjay Gupta", "Vijay Nishad", "Imran Ali", "Rajesh Dubey", "Sonu Yadav", "Amit Kumar"],
];
export const NEARBY_VILLAGES = ["Sarsaul", "Nawabganj", "Kakadeo", "Barra", "Maharajpur", "Jajmau"];
export const BOWL_STYLES = ["Right-arm medium", "Right-arm off-break", "Leg-break", "Left-arm medium", "Left-arm orthodox", "Right-arm fast"];

export interface DemoPlayer { userId: string; profileId: string; name: string; category: string }
export const PLAYERS: DemoPlayer[][] = TEAMS.map((team, t) =>
  at(NAMES, t).map((name, i) => {
    const category =
      i === 0 ? "allrounder" : i === 2 ? "keeper" : i >= 7 ? "bowler" : i >= 5 ? "allrounder" : "batsman";
    return {
      userId: `demo-u-${team.tag}-${String(i + 1).padStart(2, "0")}`,
      profileId: `demo-p-${team.tag}-${String(i + 1).padStart(2, "0")}`,
      name,
      category,
    };
  }),
);
export const xiOf = (t: number) => at(PLAYERS, t).map((p) => p.profileId);
// bowling rotation: captain + allrounders + bowlers (>= bowlerOverCap coverage)
export const bowlersOf = (t: number) => [0, 5, 6, 7, 8, 9].map((i) => at(at(PLAYERS, t), i).profileId);

/** Engine rules mirroring the seeded tennis-ball profile + Epic 5 fields. */
export const ENGINE_PROFILE: EngineProfile = {
  ballsPerOver: 6, oversPerInnings: 10, playersPerSide: 11, bowlerOverCap: 2,
  wideRuns: 1, wideRebowl: true, noBallRuns: 1, noBallRebowl: true,
  freeHitOnNoBall: true, freeHitDismissals: ["runOut", "stumped"],
  lbwEnabled: false, lastManBatting: false, boundaryFour: 4, boundarySix: 6,
  allRunOnly: false, crossOnWicket: false, noConsecutiveOvers: true,
  minOversForResult: 5, superOverEnabled: true, superOverOvers: 1, superOverWickets: 2,
};
