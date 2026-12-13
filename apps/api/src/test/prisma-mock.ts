/**
 * Minimal in-memory Prisma stand-in for unit tests (no live DB on dev
 * machine). Supports the call shapes the auth module uses: create,
 * findMany/findUnique/findFirst (where/select/orderBy/take), update,
 * updateMany, delete, upsert. Per-table `defaults` emulate column
 * defaults (generation, attempts, revokedAt...) that the real DB fills.
 */

type Row = Record<string, unknown>;
type Where = Row;
interface Query {
  where?: Where;
  select?: Row;
  orderBy?: Row | Row[];
  take?: number;
}

function matches(row: Row, where: Where): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === "OR") return (v as Where[]).some((w) => matches(row, w));
    if (k === "AND") return (v as Where[]).every((w) => matches(row, w));
    if (v === null) return row[k] === null || row[k] === undefined; // SQL NULL matches absent too
    if (typeof v !== "object") return row[k] === v;
    const cond = v as Row;
    if ("gt" in cond) return (row[k] as Date) > (cond.gt as Date);
    if ("in" in cond) return (cond.in as unknown[]).includes(row[k]);
    if ("not" in cond) return cond.not === null ? row[k] != null : row[k] !== cond.not; // IS NOT NULL excludes absent fields too
    // compound unique key: { a_b: { a: x, b: y } } -> flatten to row[a]==x && row[b]==y
    if (!(k in row) && Object.values(cond).every((c) => c === null || typeof c !== "object")) {
      return Object.entries(cond).every(([ck, cv]) => row[ck] === cv);
    }
    return true;
  });
}

function applyOrder(rows: Row[], orderBy?: Row | Row[]): Row[] {
  const spec = Array.isArray(orderBy) ? orderBy[0] : orderBy;
  if (!spec) return rows;
  const [key, dir] = Object.entries(spec)[0] as [string, string];
  return [...rows].sort((a, b) => {
    const av = a[key], bv = b[key];
    const diff =
      av instanceof Date && bv instanceof Date
        ? av.getTime() - bv.getTime()
        : typeof av === "number" && typeof bv === "number"
          ? av - bv
          : 0;
    return dir === "desc" ? -diff : diff;
  });
}

class Table {
  rows: Row[] = [];
  private seq = 0;
  constructor(
    private readonly name: string,
    private readonly defaults: Row = {},
  ) {}
  create({ data }: { data: Row }) {
    const row = {
      ...this.defaults,
      id: `${this.name}-${++this.seq}`,
      createdAt: new Date(),
      ...data,
    };
    this.rows.push(row);
    return Promise.resolve(row);
  }
  /** Very small relation emulation: include { rel: true|{...} } resolves
   *  <rel>Id -> prisma.<rel>.findUnique({id}) via a registry hook. */
  private withIncludes(row: Row, include: Row): Row {
    const out = { ...row };
    for (const [rel] of Object.entries(include)) {
      const fk = `${rel}Id`;
      const table = (this as unknown as { registry?: Record<string, Table> }).registry?.[rel];
      if (table && row[fk] !== undefined) {
        let resolved = table.rows.find((r) => r.id === row[fk]) ?? null;
        const spec = include[rel];
        if (resolved && spec && typeof spec === "object" && "include" in (spec as Row)) {
          resolved = table.withIncludes(resolved, (spec as Row).include as Row);
        }
        out[rel] = resolved;
      }
    }
    return out;
  }
  private query({ where, select, orderBy, take }: Query) {
    let out = where ? this.rows.filter((r) => matches(r, where)) : [...this.rows];
    out = applyOrder(out, orderBy);
    if (take !== undefined) out = out.slice(0, take);
    if (select) {
      out = out.map((r) =>
        Object.fromEntries(
          Object.keys(select).filter((k) => select[k]).map((k) => [k, r[k]]),
        ),
      );
    }
    return out;
  }
  findMany(q: Query & { include?: Row } = {}) {
    const rows = this.query(q);
    return Promise.resolve(q.include ? rows.map((r) => this.withIncludes(r, q.include as Row)) : rows);
  }
  findUnique({ where, include }: { where: Where; include?: Row }) {
    const row = this.rows.find((r) => matches(r, where)) ?? null;
    return Promise.resolve(row && include ? this.withIncludes(row, include) : row);
  }
  findFirst(q: Query & { include?: Row } = {}) {
    const row = this.query(q)[0] ?? null;
    return Promise.resolve(row && q.include ? this.withIncludes(row, q.include) : row);
  }
  private applyData(row: Row, data: Row) {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in (v as Row)) {
        row[k] = ((row[k] as number) ?? 0) + ((v as Row).increment as number);
      } else {
        row[k] = v;
      }
    }
  }
  update({ where, data }: { where: Where; data: Row }) {
    const i = this.rows.findIndex((r) => matches(r, where));
    if (i < 0) throw new Error(`${this.name}: not found`);
    this.applyData(this.rows[i] as Row, data);
    return Promise.resolve(this.rows[i]);
  }
  updateMany({ where, data }: { where: Where; data: Row }) {
    const hits = this.rows.filter((r) => matches(r, where));
    hits.forEach((r) => this.applyData(r, data));
    return Promise.resolve({ count: hits.length });
  }
  deleteMany({ where }: { where: Where }) {
    const hits = this.rows.filter((r) => matches(r, where));
    this.rows = this.rows.filter((r) => !matches(r, where));
    return Promise.resolve({ count: hits.length });
  }
  delete({ where }: { where: Where }) {
    const i = this.rows.findIndex((r) => matches(r, where));
    if (i < 0) throw new Error(`${this.name}: not found`);
    return Promise.resolve(this.rows.splice(i, 1)[0]);
  }
  count({ where }: { where?: Where } = {}) {
    return Promise.resolve(where ? this.rows.filter((r) => matches(r, where)).length : this.rows.length);
  }
  createMany({ data }: { data: Row[] }) {
    data.forEach((d) => void this.create({ data: d }));
    return Promise.resolve({ count: data.length });
  }
  upsert({ where, create, update }: { where: Where; create: Row; update: Row }) {
    const existing = this.rows.find((r) => matches(r, where));
    if (existing) {
      Object.assign(existing, update);
      return Promise.resolve(existing);
    }
    return this.create({ data: create });
  }
}

export class PrismaMock {
  otpChallenge = new Table("otp", { attempts: 0, usedAt: null });
  session = new Table("session", { generation: 0, revokedAt: null });
  user = new Table("user", { status: "active" });
  roleGrant = new Table("grant");
  playerProfile = new Table("profile");
  auditEvent = new Table("audit");
  match = new Table("match", { status: "scheduled", version: 0, publishedAt: null });
  matchEvent = new Table("matchEvent");
  matchResult = new Table("matchResult", { status: "provisional" });
  tournament = new Table("tournament", { status: "draft" });
  team = new Table("team", { status: "pending" });
  rulesProfile = new Table("rulesProfile");
  venue = new Table("venue");
  tournamentRegistration = new Table("registration", { status: "pending", availability: "available" });
  squadMember = new Table("squadMember", { status: "active" });
  playingXi = new Table("playingXi");
  delivery = new Table("delivery");
  announcement = new Table("announcement");
  matchPlayerStat = new Table("matchPlayerStat", {
    runs: 0, balls: 0, fours: 0, sixes: 0, notOut: false,
    ballsBowled: 0, runsConceded: 0, wicketsTaken: 0, maidens: 0,
    catches: 0, runOuts: 0, stumpings: 0,
  });
  paymentRequest = new Table("paymentRequest", { status: "pending" });
  visitorLog = new Table("visitorLog");
  tournamentStanding = new Table("tournamentStanding", {
    played: 0, won: 0, lost: 0, tied: 0, noResult: 0, points: 0,
    runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0, qualified: false,
  });

  /** Interactive-transaction passthrough — runs the fn against self. */
  $transaction(fn: (tx: this) => Promise<unknown>) {
    return fn(this);
  }
}

export function prismaMock(): PrismaMock {
  const m = new PrismaMock();
  // relation registry for withIncludes: player->playerProfile? services
  // include { player: true } on registration rows (playerId -> player_profiles.id)
  const reg: Record<string, Table> = {
    player: m.playerProfile,
    tournament: m.tournament,
    team: m.team,
    match: m.match,
    user: m.user,
    rulesProfile: m.rulesProfile,
  };
  for (const t of [m.tournamentRegistration, m.squadMember, m.playingXi, m.team, m.match, m.playerProfile]) {
    (t as unknown as { registry: Record<string, Table> }).registry = reg;
  }
  return m;
}
