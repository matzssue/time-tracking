import {
  AUDIT_ACTIONS,
  AUDIT_ACTIONS_REQUIRING_REASON,
  ENTRY_CATEGORIES,
  TIMESHEET_STATUSES,
  USER_ROLES,
} from "@time-tracking/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

function instant() {
  return timestamp({ withTimezone: true });
}

export const users = pgTable(
  "users",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    role: text({ enum: USER_ROLES }).notNull(),
    managerId: uuid().references((): AnyPgColumn => users.id, { onDelete: "restrict" }),
  },
  () => [
    check("users_role_valid", sql`role in ${USER_ROLES}`.inlineParams()),
    check("users_manager_only_for_employees", sql`(role = 'employee') = (manager_id is not null)`),
    check("users_not_own_manager", sql`manager_id is null or manager_id <> id`),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
  },
  (table) => [unique("projects_name_unique").on(table.name)],
);

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ name: "project_members_pkey", columns: [table.projectId, table.userId] }),
  ],
);

export const workModels = pgTable(
  "work_models",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    validFrom: date({ mode: "string" }).notNull(),
    weeklyMinutes: integer().notNull(),
    workingWeekdays: smallint().array().notNull(),
  },
  (table) => [
    unique("work_models_one_per_start_date").on(table.userId, table.validFrom),
    check("work_models_weekly_minutes_range", sql`weekly_minutes between 1 and 10080`),
    check(
      "work_models_weekdays_valid",
      sql`array_ndims(working_weekdays) = 1 and cardinality(working_weekdays) between 1 and 7 and working_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]`,
    ),
  ],
);

export const workDays = pgTable(
  "work_days",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    clockedInAt: instant().notNull(),
    clockedOutAt: instant(),
  },
  (table) => [
    uniqueIndex("work_days_one_open_per_user")
      .on(table.userId)
      .where(sql`clocked_out_at is null`),
    check("work_days_out_after_in", sql`clocked_out_at is null or clocked_out_at > clocked_in_at`),
    check(
      "work_days_whole_minutes",
      sql`extract(epoch from clocked_in_at) % 60 = 0 and (clocked_out_at is null or extract(epoch from clocked_out_at) % 60 = 0)`,
    ),
    unique("work_days_id_user_unique").on(table.id, table.userId),
    index("work_days_user_clocked_in").on(table.userId, table.clockedInAt),
  ],
);

export const breaks = pgTable(
  "breaks",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    workDayId: uuid().notNull(),
    startedAt: instant().notNull(),
    endedAt: instant(),
  },
  (table) => [
    foreignKey({
      name: "breaks_work_day_fk",
      columns: [table.workDayId, table.userId],
      foreignColumns: [workDays.id, workDays.userId],
    }).onDelete("restrict"),
    uniqueIndex("breaks_one_running_per_user")
      .on(table.userId)
      .where(sql`ended_at is null`),
    check("breaks_end_after_start", sql`ended_at is null or ended_at > started_at`),
    check(
      "breaks_whole_minutes",
      sql`extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0)`,
    ),
    index("breaks_work_day").on(table.workDayId),
  ],
);

export const timeEntries = pgTable(
  "time_entries",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    workDayId: uuid().notNull(),
    projectId: uuid().references(() => projects.id, { onDelete: "restrict" }),
    category: text({ enum: ENTRY_CATEGORIES }),
    startedAt: instant().notNull(),
    endedAt: instant(),
  },
  (table) => [
    foreignKey({
      name: "time_entries_work_day_fk",
      columns: [table.workDayId, table.userId],
      foreignColumns: [workDays.id, workDays.userId],
    }).onDelete("restrict"),
    check("time_entries_category_valid", sql`category in ${ENTRY_CATEGORIES}`.inlineParams()),
    check("time_entries_project_or_category", sql`num_nonnulls(project_id, category) = 1`),
    uniqueIndex("time_entries_one_running_per_user")
      .on(table.userId)
      .where(sql`ended_at is null`),
    check("time_entries_end_after_start", sql`ended_at is null or ended_at > started_at`),
    check(
      "time_entries_whole_minutes",
      sql`extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0)`,
    ),
    index("time_entries_work_day").on(table.workDayId),
  ],
);

export const timesheets = pgTable(
  "timesheets",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    isoYear: smallint().notNull(),
    isoWeek: smallint().notNull(),
    status: text({ enum: TIMESHEET_STATUSES }).notNull(),
    submittedAt: instant(),
    decidedBy: uuid().references(() => users.id, { onDelete: "restrict" }),
    decidedAt: instant(),
    rejectionComment: text(),
    targetMinutes: integer(),
    actualMinutes: integer(),
  },
  (table) => [
    unique("timesheets_one_per_user_week").on(table.userId, table.isoYear, table.isoWeek),
    check("timesheets_iso_week_range", sql`iso_week between 1 and 53`),
    check(
      "timesheets_fields_match_status",
      sql`(status = 'open'
            and submitted_at is null and decided_by is null and decided_at is null
            and target_minutes is null and actual_minutes is null)
        or (status = 'submitted'
            and submitted_at is not null and decided_by is null and decided_at is null
            and target_minutes is null and actual_minutes is null and rejection_comment is null)
        or (status = 'approved'
            and submitted_at is not null and decided_by is not null and decided_at is not null
            and target_minutes is not null and target_minutes >= 0
            and actual_minutes is not null and actual_minutes >= 0
            and rejection_comment is null)
        or (status = 'rejected'
            and submitted_at is not null and decided_by is not null and decided_at is not null
            and target_minutes is null and actual_minutes is null
            and rejection_comment is not null and length(trim(rejection_comment)) > 0)`,
    ),
    check("timesheets_not_own_decision", sql`decided_by is null or decided_by <> user_id`),
  ],
);

export const overtimeCorrections = pgTable(
  "overtime_corrections",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    minutes: integer().notNull(),
    reason: text().notNull(),
    bookedBy: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    bookedAt: instant().notNull(),
  },
  (table) => [
    check("overtime_corrections_not_zero", sql`minutes <> 0`),
    check("overtime_corrections_reason_present", sql`length(trim(reason)) > 0`),
    check("overtime_corrections_not_own", sql`booked_by <> user_id`),
    index("overtime_corrections_user").on(table.userId),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: instant().notNull(),
    actorId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: text({ enum: AUDIT_ACTIONS }).notNull(),
    entityId: uuid().notNull(),
    subjectUserId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    isoYear: smallint(),
    isoWeek: smallint(),
    oldValue: jsonb(),
    newValue: jsonb(),
    reason: text(),
  },
  (table) => [
    check("audit_log_action_valid", sql`action in ${AUDIT_ACTIONS}`.inlineParams()),
    check(
      "audit_log_reason_required",
      sql`action not in ${AUDIT_ACTIONS_REQUIRING_REASON} or (reason is not null and length(trim(reason)) > 0)`.inlineParams(),
    ),
    check("audit_log_week_pair", sql`(iso_year is null) = (iso_week is null)`),
    index("audit_log_subject_week").on(table.subjectUserId, table.isoYear, table.isoWeek),
    index("audit_log_entity").on(table.entityId),
  ],
);
