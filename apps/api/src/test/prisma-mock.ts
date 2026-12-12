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
    if (v === null || typeof v !== "object") return row[k] === v;
    const cond = v as Row;
    if ("gt" in cond) return (row[k] as Date) > (cond.gt as Date);
    if ("in" in cond) return (cond.in as unknown[]).includes(row[k]);
    return true;
  });
}

function applyOrder(rows: Row[], orderBy?: Row | Row[]): Row[] {
  const spec = Array.isArray(orderBy) ? orderBy[0] : orderBy;
  if (!spec) return rows;
  const [key, dir] = Object.entries(spec)[0] as [string, string];
  return [...rows].sort((a, b) => {
    const av = a[key] as Date, bv = b[key] as Date;
    const diff = av instanceof Date ? av.getTime() - bv.getTime() : 0;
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
  findMany(q: Query = {}) {
    return Promise.resolve(this.query(q));
  }
  findUnique({ where }: { where: Where }) {
    return Promise.resolve(this.rows.find((r) => matches(r, where)) ?? null);
  }
  findFirst(q: Query = {}) {
    return Promise.resolve(this.query(q)[0] ?? null);
  }
  update({ where, data }: { where: Where; data: Row }) {
    const i = this.rows.findIndex((r) => matches(r, where));
    if (i < 0) throw new Error(`${this.name}: not found`);
    Object.assign(this.rows[i] as Row, data);
    return Promise.resolve(this.rows[i]);
  }
  updateMany({ where, data }: { where: Where; data: Row }) {
    const hits = this.rows.filter((r) => matches(r, where));
    hits.forEach((r) => Object.assign(r, data));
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
  match = new Table("match");

  /** Interactive-transaction passthrough — runs the fn against self. */
  $transaction(fn: (tx: this) => Promise<unknown>) {
    return fn(this);
  }
}

export function prismaMock(): PrismaMock {
  return new PrismaMock();
}
