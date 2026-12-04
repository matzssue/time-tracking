import {
  addIsoWeeks,
  dailyTargetMinutes,
  dayAfter,
  instantAtLocalTime,
  isoWeekOf,
  localDateOf,
  Temporal,
  weekDates,
  type EntryCategory,
  type IsoWeek,
  type StartTimerRequest,
  type Today,
  type User,
  type WorkModel,
} from "@time-tracking/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Clock } from "../clock";
import { updateWorkDay } from "../modules/manual-changes/service";
import { bookOvertimeCorrection } from "../modules/overtime/service";
import {
  clockIn,
  clockOut,
  endBreak,
  startBreak,
  startTimer,
  stopTimer,
} from "../modules/time-recording/service";
import { approveWeek, rejectWeek, submitWeek } from "../modules/timesheets/service";
import type { Database } from "./client";
import { toDatabaseInstant } from "./instants";
import { onlyRow } from "./only-row";
import { projectMembers, projects, timesheets, users, workDays, workModels } from "./schema";

const MONDAY = 1;
const TUESDAY = 2;
const WEDNESDAY = 3;
const THURSDAY = 4;
const FRIDAY = 5;

const PROJECT_KEYS = ["lindenhof", "kita", "bridge", "fireStation"] as const;

type ProjectKey = (typeof PROJECT_KEYS)[number];

const PROJECTS: Record<ProjectKey, string> = {
  lindenhof: "Wohnanlage Lindenhof, Leipzig",
  kita: "Kita Sonnenblick, Dresden",
  bridge: "Brückensanierung B6, Halle",
  fireStation: "Feuerwache Nord, Magdeburg",
};

type Booking = { project: ProjectKey } | { category: EntryCategory };

type RecordingStep =
  | {
      at: string;
      dayAfter?: true;
      action: "clockIn" | "clockOut" | "startBreak" | "endBreak" | "stopTimer";
    }
  | { at: string; dayAfter?: true; action: "startTimer"; booking: Booking };

type DayPlan = RecordingStep[];

const DAY_OFF: DayPlan = [];

function siteDay(project: ProjectKey): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "07:00", action: "startTimer", booking: { project } },
    { at: "12:00", action: "startBreak" },
    { at: "12:30", action: "endBreak" },
    { at: "12:30", action: "startTimer", booking: { project } },
    { at: "15:30", action: "clockOut" },
  ];
}

function longSiteDay(project: ProjectKey): DayPlan {
  return [
    { at: "06:30", action: "clockIn" },
    { at: "06:30", action: "startTimer", booking: { project } },
    { at: "12:00", action: "startBreak" },
    { at: "12:30", action: "endBreak" },
    { at: "12:30", action: "startTimer", booking: { project } },
    { at: "17:00", action: "clockOut" },
  ];
}

function shortDay(project: ProjectKey): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "07:00", action: "startTimer", booking: { project } },
    { at: "11:00", action: "clockOut" },
  ];
}

function briefingDay(project: ProjectKey): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "07:00", action: "startTimer", booking: { category: "meeting" } },
    { at: "07:30", action: "startTimer", booking: { project } },
    { at: "12:00", action: "startBreak" },
    { at: "12:30", action: "endBreak" },
    { at: "12:30", action: "startTimer", booking: { project } },
    { at: "15:30", action: "clockOut" },
  ];
}

function lateTimerDay(project: ProjectKey): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "07:20", action: "startTimer", booking: { project } },
    { at: "12:00", action: "startBreak" },
    { at: "12:30", action: "endBreak" },
    { at: "12:30", action: "startTimer", booking: { project } },
    { at: "15:00", action: "stopTimer" },
    { at: "15:30", action: "clockOut" },
  ];
}

function twoSitesDay(morningProject: ProjectKey, afternoonProject: ProjectKey): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "07:00", action: "startTimer", booking: { project: morningProject } },
    { at: "11:30", action: "startBreak" },
    { at: "12:00", action: "endBreak" },
    { at: "12:00", action: "startTimer", booking: { category: "general" } },
    { at: "12:30", action: "startTimer", booking: { project: afternoonProject } },
    { at: "15:30", action: "clockOut" },
  ];
}

function officeDay(project: ProjectKey): DayPlan {
  return [
    { at: "07:30", action: "clockIn" },
    { at: "07:30", action: "startTimer", booking: { category: "general" } },
    { at: "09:00", action: "startTimer", booking: { category: "meeting" } },
    { at: "10:00", action: "startTimer", booking: { project } },
    { at: "12:30", action: "startBreak" },
    { at: "13:00", action: "endBreak" },
    { at: "13:00", action: "startTimer", booking: { project } },
    { at: "16:00", action: "clockOut" },
  ];
}

function partTimeDay(project: ProjectKey): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "07:00", action: "startTimer", booking: { project } },
    { at: "11:00", action: "startBreak" },
    { at: "11:20", action: "endBreak" },
    { at: "11:20", action: "startTimer", booking: { project } },
    { at: "14:00", action: "clockOut" },
  ];
}

function nightShift(project: ProjectKey): DayPlan {
  return [
    { at: "22:00", action: "clockIn" },
    { at: "22:00", action: "startTimer", booking: { project } },
    { at: "02:00", dayAfter: true, action: "startBreak" },
    { at: "02:30", dayAfter: true, action: "endBreak" },
    { at: "02:30", dayAfter: true, action: "startTimer", booking: { project } },
    { at: "06:00", dayAfter: true, action: "clockOut" },
  ];
}

function dayWithoutTimer(): DayPlan {
  return [
    { at: "07:00", action: "clockIn" },
    { at: "12:00", action: "startBreak" },
    { at: "12:30", action: "endBreak" },
    { at: "15:30", action: "clockOut" },
  ];
}

type WorkModelData = { weeklyMinutes: number; workingWeekdays: number[] };

const FULL_TIME: WorkModelData = { weeklyMinutes: 40 * 60, workingWeekdays: [1, 2, 3, 4, 5] };
const PART_TIME: WorkModelData = { weeklyMinutes: 20 * 60, workingWeekdays: [1, 2, 3] };
const FOUR_DAY_WEEK: WorkModelData = { weeklyMinutes: 32 * 60, workingWeekdays: [1, 2, 3, 4] };

const ADMIN_NAME = "Ola Nowak";

const WORKER_KEYS = [
  "maria",
  "tomasz",
  "jonas",
  "piotr",
  "lena",
  "kamil",
  "stefan",
  "sophie",
] as const;

type WorkerKey = (typeof WORKER_KEYS)[number];

type Worker = {
  name: string;
  projects: ProjectKey[];
  workModel: WorkModelData;
  usualDay: DayPlan;
} & ({ role: "manager" } | { role: "employee"; manager: WorkerKey });

const WORKERS: Record<WorkerKey, Worker> = {
  maria: {
    name: "Maria Schneider",
    role: "manager",
    projects: ["lindenhof", "kita"],
    workModel: FULL_TIME,
    usualDay: officeDay("lindenhof"),
  },
  tomasz: {
    name: "Tomasz Wiśniewski",
    role: "manager",
    projects: ["bridge"],
    workModel: FULL_TIME,
    usualDay: officeDay("bridge"),
  },
  jonas: {
    name: "Jonas Weber",
    role: "employee",
    manager: "maria",
    projects: ["lindenhof", "bridge"],
    workModel: FULL_TIME,
    usualDay: siteDay("lindenhof"),
  },
  piotr: {
    name: "Piotr Kowalski",
    role: "employee",
    manager: "maria",
    projects: ["lindenhof", "kita"],
    workModel: FULL_TIME,
    usualDay: twoSitesDay("lindenhof", "kita"),
  },
  lena: {
    name: "Lena Fischer",
    role: "employee",
    manager: "maria",
    projects: ["kita"],
    workModel: PART_TIME,
    usualDay: partTimeDay("kita"),
  },
  kamil: {
    name: "Kamil Zieliński",
    role: "employee",
    manager: "tomasz",
    projects: ["bridge"],
    workModel: FULL_TIME,
    usualDay: lateTimerDay("bridge"),
  },
  stefan: {
    name: "Stefan Hoffmann",
    role: "employee",
    manager: "tomasz",
    projects: ["bridge"],
    workModel: FULL_TIME,
    usualDay: briefingDay("bridge"),
  },
  sophie: {
    name: "Sophie Wagner",
    role: "employee",
    manager: "tomasz",
    projects: ["bridge", "fireStation"],
    workModel: FULL_TIME,
    usualDay: twoSitesDay("bridge", "fireStation"),
  },
};

// R-4.5.8: the new model starts on Thursday of last week, so that week mixes both models.
const WORK_MODEL_CHANGE = {
  worker: "stefan",
  weekdayOfLastWeek: THURSDAY,
  workModel: FOUR_DAY_WEEK,
} as const;

const FORGOTTEN_CLOCK_OUT = {
  worker: "piotr",
  project: "lindenhof",
  mondayClockIn: "07:00",
  mondayLeftSite: "15:30",
  tuesdayClockOut: "06:58",
  tuesdayFix: "07:10",
  reason: "Forgot to clock out on Monday. Left the site at 15:30.",
} as const;

type WeekChanges = Partial<Record<WorkerKey, Partial<Record<number, DayPlan>>>>;

function forgottenClockOutDays(): Partial<Record<number, DayPlan>> {
  const { project, mondayClockIn, mondayLeftSite, tuesdayClockOut } = FORGOTTEN_CLOCK_OUT;
  return {
    [MONDAY]: [
      { at: mondayClockIn, action: "clockIn" },
      { at: mondayClockIn, action: "startTimer", booking: { project } },
      { at: "12:00", action: "startBreak" },
      { at: "12:30", action: "endBreak" },
      { at: "12:30", action: "startTimer", booking: { project } },
      { at: mondayLeftSite, action: "stopTimer" },
    ],
    // updateWorkDay refuses a running work day, so Monday is closed before it can be fixed.
    [TUESDAY]: [
      { at: tuesdayClockOut, action: "clockOut" },
      ...WORKERS[FORGOTTEN_CLOCK_OUT.worker].usualDay,
    ],
  };
}

const TWO_WEEKS_AGO_CHANGES: WeekChanges = {
  jonas: { [WEDNESDAY]: longSiteDay("lindenhof") },
  lena: { [WEDNESDAY]: shortDay("kita") },
};

const LAST_WEEK_CHANGES: WeekChanges = {
  jonas: { [TUESDAY]: nightShift("bridge"), [WEDNESDAY]: DAY_OFF },
  piotr: forgottenClockOutDays(),
  kamil: { [THURSDAY]: dayWithoutTimer() },
};

const SUBMITTED_AT = "16:30";
const DECIDED_AT = "17:00";

const LAST_WEEK_SUBMITTED: WorkerKey[] = [
  "maria",
  "jonas",
  "piotr",
  "lena",
  "kamil",
  "stefan",
  "sophie",
];
const LAST_WEEK_APPROVED: WorkerKey[] = ["lena"];
const LAST_WEEK_REJECTION = {
  worker: "kamil",
  comment: "Thursday has no project booked. Please add the site you worked on.",
} as const;

const OVERTIME_CORRECTION = {
  worker: "stefan",
  minutes: 90,
  reason: "Saturday on site in October",
  mondayBookedAt: "09:00",
} as const;

type SeedClock = Clock & { moveTo(instant: Temporal.Instant): void };

type Timeline = {
  today: Temporal.PlainDate;
  thisWeek: IsoWeek;
  lastWeek: IsoWeek;
  twoWeeksAgo: IsoWeek;
};

type Seed = {
  db: Database;
  clock: SeedClock;
  timeline: Timeline;
  admin: User;
  workers: Map<WorkerKey, User>;
  projectIds: Map<ProjectKey, string>;
};

type SeedStep = { at: Temporal.Instant; run: () => Promise<unknown> };

// The clock only moves forward, so the audit log ids follow the order in which things happened.
function createSeedClock(start: Temporal.Instant, now: Temporal.Instant): SeedClock {
  let current = start;
  return {
    now: () => current,
    moveTo: (instant) => {
      if (Temporal.Instant.compare(instant, current) < 0) {
        throw new Error(`The seed clock must not go back to ${instant.toString()}`);
      }
      if (Temporal.Instant.compare(instant, now) > 0) {
        throw new Error(`The seed must not record the future: ${instant.toString()}`);
      }
      current = instant;
    },
  };
}

function timelineOf(today: Temporal.PlainDate): Timeline {
  const thisWeek = isoWeekOf(today);
  return {
    today,
    thisWeek,
    lastWeek: addIsoWeeks(thisWeek, -1),
    twoWeeksAgo: addIsoWeeks(thisWeek, -2),
  };
}

function dateInWeek(week: IsoWeek, weekday: number): Temporal.PlainDate {
  const date = weekDates(week).find((weekDate) => weekDate.dayOfWeek === weekday);
  if (date === undefined) {
    throw new Error(`Weekday ${String(weekday)} does not exist.`);
  }
  return date;
}

function historyStartOf(timeline: Timeline): Temporal.PlainDate {
  return dateInWeek(timeline.twoWeeksAgo, MONDAY);
}

function lookup<Key, Value>(map: Map<Key, Value>, key: Key): Value {
  const value = map.get(key);
  if (value === undefined) {
    throw new Error(`Nothing was seeded for ${String(key)}.`);
  }
  return value;
}

function workModelsOf(key: WorkerKey, timeline: Timeline): WorkModel[] {
  const models: WorkModel[] = [{ validFrom: historyStartOf(timeline), ...WORKERS[key].workModel }];
  if (key === WORK_MODEL_CHANGE.worker) {
    models.push({
      validFrom: dateInWeek(timeline.lastWeek, WORK_MODEL_CHANGE.weekdayOfLastWeek),
      ...WORK_MODEL_CHANGE.workModel,
    });
  }
  return models;
}

async function emptyAllTables(db: Database): Promise<void> {
  await db.execute(sql`
    truncate audit_log, overtime_corrections, timesheets, time_entries, breaks, work_days,
      work_models, project_members, projects, users
    restart identity cascade
  `);
}

async function insertProjects(db: Database): Promise<Map<ProjectKey, string>> {
  const projectIds = new Map<ProjectKey, string>();
  for (const key of PROJECT_KEYS) {
    const project = onlyRow(await db.insert(projects).values({ name: PROJECTS[key] }).returning());
    projectIds.set(key, project.id);
  }
  return projectIds;
}

async function insertUser(
  db: Database,
  values: Pick<User, "name" | "role" | "managerId">,
): Promise<User> {
  return onlyRow(await db.insert(users).values(values).returning());
}

async function insertWorkers(db: Database): Promise<Map<WorkerKey, User>> {
  const workers = new Map<WorkerKey, User>();
  for (const key of WORKER_KEYS) {
    const worker = WORKERS[key];
    const managerId = worker.role === "employee" ? lookup(workers, worker.manager).id : null;
    workers.set(key, await insertUser(db, { name: worker.name, role: worker.role, managerId }));
  }
  return workers;
}

async function insertMembershipsAndWorkModels(seed: Seed): Promise<void> {
  for (const key of WORKER_KEYS) {
    const userId = lookup(seed.workers, key).id;
    for (const project of WORKERS[key].projects) {
      await seed.db
        .insert(projectMembers)
        .values({ projectId: lookup(seed.projectIds, project), userId });
    }
    for (const model of workModelsOf(key, seed.timeline)) {
      await seed.db.insert(workModels).values({
        userId,
        validFrom: model.validFrom.toString(),
        weeklyMinutes: model.weeklyMinutes,
        workingWeekdays: [...model.workingWeekdays],
      });
    }
  }
}

function timerRequest(seed: Seed, booking: Booking): StartTimerRequest {
  if ("project" in booking) {
    return { projectId: lookup(seed.projectIds, booking.project) };
  }
  return { category: booking.category };
}

function runRecordingStep(seed: Seed, user: User, step: RecordingStep): Promise<Today> {
  const { db, clock } = seed;
  switch (step.action) {
    case "clockIn":
      return clockIn(db, clock, user);
    case "clockOut":
      return clockOut(db, clock, user);
    case "startTimer":
      return startTimer(db, clock, user, timerRequest(seed, step.booking));
    case "stopTimer":
      return stopTimer(db, clock, user);
    case "startBreak":
      return startBreak(db, clock, user);
    case "endBreak":
      return endBreak(db, clock, user);
  }
}

// People work on the days their work model gives a target, unless the week changes that day.
function planFor(
  key: WorkerKey,
  date: Temporal.PlainDate,
  models: WorkModel[],
  changes: WeekChanges,
): DayPlan {
  const changedPlan = changes[key]?.[date.dayOfWeek];
  if (changedPlan !== undefined) {
    return changedPlan;
  }
  return dailyTargetMinutes(date, models) > 0 ? WORKERS[key].usualDay : DAY_OFF;
}

function recordingSteps(seed: Seed, dates: Temporal.PlainDate[], changes: WeekChanges): SeedStep[] {
  const steps: SeedStep[] = [];
  for (const key of WORKER_KEYS) {
    const user = lookup(seed.workers, key);
    const models = workModelsOf(key, seed.timeline);
    for (const date of dates) {
      for (const step of planFor(key, date, models, changes)) {
        const stepDate = step.dayAfter === true ? dayAfter(date) : date;
        steps.push({
          at: instantAtLocalTime(stepDate, step.at),
          run: () => runRecordingStep(seed, user, step),
        });
      }
    }
  }
  return steps;
}

function weekParams(user: User, week: IsoWeek): { userId: string } & IsoWeek {
  return { userId: user.id, isoYear: week.isoYear, isoWeek: week.isoWeek };
}

function approverOf(seed: Seed, key: WorkerKey): User {
  const worker = WORKERS[key];
  return worker.role === "employee" ? lookup(seed.workers, worker.manager) : seed.admin;
}

function fridayAt(week: IsoWeek, localTime: string): Temporal.Instant {
  return instantAtLocalTime(dateInWeek(week, FRIDAY), localTime);
}

function submitStep(seed: Seed, key: WorkerKey, week: IsoWeek): SeedStep {
  const user = lookup(seed.workers, key);
  return {
    at: fridayAt(week, SUBMITTED_AT),
    run: () => submitWeek(seed.db, seed.clock, user, weekParams(user, week)),
  };
}

function approveStep(seed: Seed, key: WorkerKey, week: IsoWeek): SeedStep {
  const params = weekParams(lookup(seed.workers, key), week);
  return {
    at: fridayAt(week, DECIDED_AT),
    run: () => approveWeek(seed.db, seed.clock, approverOf(seed, key), params),
  };
}

function rejectStep(seed: Seed, key: WorkerKey, week: IsoWeek, comment: string): SeedStep {
  const params = weekParams(lookup(seed.workers, key), week);
  return {
    at: fridayAt(week, DECIDED_AT),
    run: () => rejectWeek(seed.db, seed.clock, approverOf(seed, key), params, { comment }),
  };
}

function forgottenClockOutFixStep(seed: Seed, week: IsoWeek): SeedStep {
  const user = lookup(seed.workers, FORGOTTEN_CLOCK_OUT.worker);
  const monday = dateInWeek(week, MONDAY);
  const clockedInAt = instantAtLocalTime(monday, FORGOTTEN_CLOCK_OUT.mondayClockIn);
  return {
    at: instantAtLocalTime(dateInWeek(week, TUESDAY), FORGOTTEN_CLOCK_OUT.tuesdayFix),
    run: async () => {
      const workDay = await seed.db.query.workDays.findFirst({
        where: and(
          eq(workDays.userId, user.id),
          eq(workDays.clockedInAt, toDatabaseInstant(clockedInAt)),
        ),
      });
      if (workDay === undefined) {
        throw new Error("The work day with the forgotten clock-out was not recorded.");
      }
      return updateWorkDay(seed.db, seed.clock, user, workDay.id, {
        clockedInAt: clockedInAt.toString(),
        clockedOutAt: instantAtLocalTime(monday, FORGOTTEN_CLOCK_OUT.mondayLeftSite).toString(),
        reason: FORGOTTEN_CLOCK_OUT.reason,
      });
    },
  };
}

function overtimeCorrectionStep(seed: Seed, week: IsoWeek): SeedStep {
  const ownerId = lookup(seed.workers, OVERTIME_CORRECTION.worker).id;
  const { minutes, reason } = OVERTIME_CORRECTION;
  return {
    at: instantAtLocalTime(dateInWeek(week, MONDAY), OVERTIME_CORRECTION.mondayBookedAt),
    run: () =>
      bookOvertimeCorrection(seed.db, seed.clock, seed.admin, ownerId, { minutes, reason }),
  };
}

function twoWeeksAgoSteps(seed: Seed): SeedStep[] {
  const week = seed.timeline.twoWeeksAgo;
  return [
    ...recordingSteps(seed, weekDates(week), TWO_WEEKS_AGO_CHANGES),
    ...WORKER_KEYS.map((key) => submitStep(seed, key, week)),
    ...WORKER_KEYS.map((key) => approveStep(seed, key, week)),
  ];
}

function lastWeekSteps(seed: Seed): SeedStep[] {
  const week = seed.timeline.lastWeek;
  return [
    ...recordingSteps(seed, weekDates(week), LAST_WEEK_CHANGES),
    forgottenClockOutFixStep(seed, week),
    overtimeCorrectionStep(seed, week),
    ...LAST_WEEK_SUBMITTED.map((key) => submitStep(seed, key, week)),
    ...LAST_WEEK_APPROVED.map((key) => approveStep(seed, key, week)),
    rejectStep(seed, LAST_WEEK_REJECTION.worker, week, LAST_WEEK_REJECTION.comment),
  ];
}

function thisWeekSteps(seed: Seed): SeedStep[] {
  const { thisWeek, today } = seed.timeline;
  const passedDays = weekDates(thisWeek).filter(
    (date) => Temporal.PlainDate.compare(date, today) < 0,
  );
  return recordingSteps(seed, passedDays, {});
}

// toSorted is stable, so steps at the same minute keep their order (clock-in before the timer).
function inTimeOrder(steps: SeedStep[]): SeedStep[] {
  return steps.toSorted((first, second) => Temporal.Instant.compare(first.at, second.at));
}

export async function seedDemoData(db: Database, now: Temporal.Instant): Promise<void> {
  await emptyAllTables(db);
  const timeline = timelineOf(localDateOf(now));
  const seed: Seed = {
    db,
    clock: createSeedClock(instantAtLocalTime(historyStartOf(timeline), "00:00"), now),
    timeline,
    admin: await insertUser(db, { name: ADMIN_NAME, role: "admin", managerId: null }),
    workers: await insertWorkers(db),
    projectIds: await insertProjects(db),
  };
  await insertMembershipsAndWorkModels(seed);
  const steps = [...twoWeeksAgoSteps(seed), ...lastWeekSteps(seed), ...thisWeekSteps(seed)];
  for (const step of inTimeOrder(steps)) {
    seed.clock.moveTo(step.at);
    await step.run();
  }
}

export async function printSeedSummary(db: Database): Promise<void> {
  const userRows = await db
    .select({ name: users.name, role: users.role })
    .from(users)
    .orderBy(asc(users.role), asc(users.name));
  console.log("Users:");
  for (const user of userRows) {
    console.log(`  ${user.name.padEnd(20)} ${user.role}`);
  }

  const weekRows = await db
    .select({
      isoYear: timesheets.isoYear,
      isoWeek: timesheets.isoWeek,
      name: users.name,
      status: timesheets.status,
    })
    .from(timesheets)
    .innerJoin(users, eq(users.id, timesheets.userId))
    .orderBy(asc(timesheets.isoYear), asc(timesheets.isoWeek), asc(users.name));
  console.log("Weeks (weeks without a row are open):");
  for (const week of weekRows) {
    const weekName = `${String(week.isoYear)}-W${String(week.isoWeek).padStart(2, "0")}`;
    console.log(`  ${weekName}  ${week.name.padEnd(20)} ${week.status}`);
  }
}
