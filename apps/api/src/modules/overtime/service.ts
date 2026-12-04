import {
  cutToMinute,
  overtimeBalanceMinutes,
  type ApprovedWeekTotals,
  type OvertimeAccount,
  type OvertimeCorrection,
  type OvertimeCorrectionRequest,
  type User,
} from "@time-tracking/shared";
import { and, asc, eq } from "drizzle-orm";
import { writeAuditRecord } from "../../audit/write-audit-record";
import { ensureAllowed } from "../../authorization/ensure-allowed";
import { canBookOvertimeCorrection, hasOvertimeAccount } from "../../authorization/policies";
import type { Clock } from "../../clock";
import type { Database, Transaction } from "../../db/client";
import { toDatabaseInstant } from "../../db/instants";
import { lockOwner } from "../../db/lock-owner";
import { onlyRow } from "../../db/only-row";
import { overtimeCorrections, timesheets, users } from "../../db/schema";
import { DomainError } from "../../errors";
import { ensureCanReadOwner } from "../../time-data/owner";

type CorrectionRow = typeof overtimeCorrections.$inferSelect;

// O-14: an admin has no work model and no overtime account, so it looks like any unknown account.
async function ensureCanReadAccount(tx: Transaction, actor: User, ownerId: string): Promise<void> {
  const owner = await ensureCanReadOwner(tx, actor, ownerId);
  if (!hasOvertimeAccount(owner)) {
    throw new DomainError("NOT_FOUND");
  }
}

function correctionView(
  row: CorrectionRow,
  bookedBy: { id: string; name: string },
): OvertimeCorrection {
  return {
    id: row.id,
    minutes: row.minutes,
    reason: row.reason,
    bookedAt: row.bookedAt.toISOString(),
    bookedBy,
  };
}

// O-15: the saved totals of approved weeks count, never a new calculation.
async function loadApprovedWeeks(tx: Transaction, ownerId: string): Promise<ApprovedWeekTotals[]> {
  const rows = await tx
    .select({
      isoYear: timesheets.isoYear,
      isoWeek: timesheets.isoWeek,
      targetMinutes: timesheets.targetMinutes,
      actualMinutes: timesheets.actualMinutes,
    })
    .from(timesheets)
    .where(and(eq(timesheets.userId, ownerId), eq(timesheets.status, "approved")))
    .orderBy(asc(timesheets.isoYear), asc(timesheets.isoWeek));
  return rows.map(({ isoYear, isoWeek, targetMinutes, actualMinutes }) => {
    if (targetMinutes === null || actualMinutes === null) {
      throw new Error("An approved timesheet has no saved totals.");
    }
    return {
      isoYear,
      isoWeek,
      targetMinutes,
      actualMinutes,
      differenceMinutes: actualMinutes - targetMinutes,
    };
  });
}

async function loadCorrections(tx: Transaction, ownerId: string): Promise<OvertimeCorrection[]> {
  const rows = await tx
    .select({ correction: overtimeCorrections, bookedBy: { id: users.id, name: users.name } })
    .from(overtimeCorrections)
    .innerJoin(users, eq(users.id, overtimeCorrections.bookedBy))
    .where(eq(overtimeCorrections.userId, ownerId))
    .orderBy(asc(overtimeCorrections.bookedAt), asc(overtimeCorrections.id));
  return rows.map((row) => correctionView(row.correction, row.bookedBy));
}

export async function getOvertimeAccount(
  db: Database,
  actor: User,
  ownerId: string,
): Promise<OvertimeAccount> {
  return db.transaction(
    async (tx) => {
      await ensureCanReadAccount(tx, actor, ownerId);
      const weeks = await loadApprovedWeeks(tx, ownerId);
      const corrections = await loadCorrections(tx, ownerId);
      return {
        userId: ownerId,
        balanceMinutes: overtimeBalanceMinutes(weeks, corrections),
        weeks,
        corrections,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

export async function bookOvertimeCorrection(
  db: Database,
  clock: Clock,
  actor: User,
  ownerId: string,
  request: OvertimeCorrectionRequest,
): Promise<OvertimeCorrection> {
  ensureAllowed(canBookOvertimeCorrection(actor));
  return db.transaction(async (tx) => {
    await lockOwner(tx, ownerId);
    await ensureCanReadAccount(tx, actor, ownerId);
    const now = cutToMinute(clock.now());
    const correction = onlyRow(
      await tx
        .insert(overtimeCorrections)
        .values({
          userId: ownerId,
          minutes: request.minutes,
          reason: request.reason,
          bookedBy: actor.id,
          bookedAt: toDatabaseInstant(now),
        })
        .returning(),
    );
    await writeAuditRecord(tx, {
      occurredAt: now,
      actorId: actor.id,
      subjectUserId: ownerId,
      action: "overtime.corrected",
      entityId: correction.id,
      week: null,
      reason: request.reason,
      newValue: { minutes: request.minutes },
    });
    return correctionView(correction, { id: actor.id, name: actor.name });
  });
}
