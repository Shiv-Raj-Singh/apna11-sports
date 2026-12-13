import { Injectable } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { PermissionService } from "../auth/permissions";
import { Errors } from "../common/domain-error";
import { normalizePhone } from "../common/phone";

/**
 * ADMIN-001..007: superAdmin-gated user management, payment approvals,
 * visitor analytics. All privilege checks funnel through assertSuperAdmin
 * — global-scope superAdmin grant only (AUTH-013).
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly perms: PermissionService,
  ) {}

  async assertSuperAdmin(userId: string): Promise<void> {
    const grants = await this.prisma.roleGrant.findMany({
      where: { userId, role: "superAdmin", scopeType: "global" },
      take: 1,
    });
    if (grants.length === 0) throw Errors.forbidden();
  }

  async listUsers(opts: {
    search?: string | undefined;
    status?: string | undefined;
    role?: string | undefined;
    skip: number;
    take: number;
  }) {
    const where = {
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.search
        ? {
            OR: [
              { name: { contains: opts.search, mode: "insensitive" as const } },
              { phone: { contains: opts.search } },
              { email: { contains: opts.search, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(opts.role ? { roleGrants: { some: { role: opts.role } } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: opts.skip,
        take: opts.take,
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          status: true,
          canCreateTournament: true,
          createdAt: true,
          roleGrants: { select: { role: true, scopeType: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { rows, total };
  }

  async getUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roleGrants: true,
        playerProfile: true,
        paymentRequests: { orderBy: { createdAt: "desc" }, take: 10 },
        sessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true, createdAt: true, expiresAt: true },
        },
      },
    });
    if (!user) throw Errors.notFound("user");
    const { passwordHash: _ph, avatarData, ...safe } = user;
    void _ph;
    return { ...safe, hasAvatar: !!avatarData };
  }

  async createUser(data: {
    name: string;
    phone: string;
    email?: string;
    role: string;
    tempPassword?: string;
  }) {
    const [byPhone, byEmail] = await Promise.all([
      this.prisma.user.findUnique({ where: { phone: data.phone } }),
      data.email
        ? this.prisma.user.findUnique({ where: { email: data.email } })
        : Promise.resolve(null),
    ]);
    if (byPhone) throw Errors.phoneTaken();
    if (byEmail) throw Errors.emailTaken();
    return this.prisma.user.create({
      data: {
        name: data.name.trim(),
        phone: data.phone,
        email: data.email ?? null,
        status: "active",
        phoneVerifiedAt: new Date(),
        mustChangePassword: true,
        canCreateTournament: data.role === "organizer",
        passwordHash: data.tempPassword ? await bcrypt.hash(data.tempPassword, 10) : null,
        roleGrants: { create: { role: data.role, scopeType: "self", scopeId: "self" } },
      },
    });
  }

  async setStatus(id: string, status: "active" | "suspended" | "removed") {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw Errors.notFound("user");
    return this.prisma.user.update({ where: { id }, data: { status } });
  }

  async updateUser(
    id: string,
    data: { name?: string; email?: string; phone?: string; canCreateTournament?: boolean },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw Errors.notFound("user");
    if (data.email) {
      const clash = await this.prisma.user.findFirst({
        where: { email: data.email, NOT: { id } },
      });
      if (clash) throw Errors.emailTaken();
    }
    const phone = data.phone !== undefined ? normalizePhone(data.phone) : undefined;
    if (phone) {
      const clash = await this.prisma.user.findFirst({
        where: { phone, NOT: { id } },
      });
      if (clash) throw Errors.phoneTaken();
    }
    return this.prisma.user.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.email !== undefined ? { email: data.email.toLowerCase().trim() } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(data.canCreateTournament !== undefined
          ? { canCreateTournament: data.canCreateTournament }
          : {}),
      },
    });
  }

  async resetPassword(id: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw Errors.notFound("user");
    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, 10),
        mustChangePassword: true,
      },
    });
  }

  async setRole(
    id: string,
    op: "add" | "remove",
    grant: { role: string; scopeType: string; scopeId: string },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw Errors.notFound("user");
    if (op === "add") {
      const exists = await this.prisma.roleGrant.findFirst({
        where: { userId: id, role: grant.role, scopeType: grant.scopeType, scopeId: grant.scopeId },
      });
      if (!exists) {
        await this.prisma.roleGrant.create({
          data: { userId: id, ...grant },
        });
      }
    } else {
      await this.prisma.roleGrant.deleteMany({
        where: { userId: id, role: grant.role, scopeType: grant.scopeType, scopeId: grant.scopeId },
      });
    }
  }

  async listPayments(status?: string, take = 50) {
    return this.prisma.paymentRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: "desc" },
      take,
      include: { user: { select: { id: true, name: true, phone: true, email: true } } },
    });
  }

  /** FEE-008.3/ADMIN-006: approve -> activate account + unlock capability. */
  async decidePayment(id: string, adminId: string, decision: "approved" | "rejected", reason?: string) {
    const pr = await this.prisma.paymentRequest.findUnique({ where: { id } });
    if (!pr) throw Errors.notFound("payment request");
    if (pr.status !== "pending") throw Errors.validationFailed(["already decided"]);
    await this.prisma.paymentRequest.update({
      where: { id },
      data: { status: decision, decidedById: adminId, decidedAt: new Date(), reason: reason ?? null },
    });
    if (decision === "approved") {
      await this.prisma.user.update({
        where: { id: pr.userId },
        data: {
          status: "active",
          ...(pr.action === "account_organizer" || pr.action === "tournament_fee"
            ? { canCreateTournament: true }
            : {}),
        },
      });
    }
    return pr;
  }

  /** ANLY-002: visitor analytics — totals, uniques, recent visits. */
  async visitors(days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [total, uniques, registered, recent] = await Promise.all([
      this.prisma.visitorLog.count({ where: { ts: { gte: since } } }),
      this.prisma.visitorLog.groupBy({ by: ["ip"], where: { ts: { gte: since } } }),
      this.prisma.visitorLog.count({
        where: { ts: { gte: since }, userId: { not: null } },
      }),
      this.prisma.visitorLog.findMany({
        where: { ts: { gte: since } },
        orderBy: { ts: "desc" },
        take: 200,
      }),
    ]);
    return {
      windowDays: days,
      totalVisits: total,
      uniqueIps: uniques.length,
      registeredVisits: registered,
      anonymousVisits: total - registered,
      recent,
    };
  }
}
