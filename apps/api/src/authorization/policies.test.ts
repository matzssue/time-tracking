import type { UserRole } from "@time-tracking/shared";
import { describe, expect, it } from "vitest";
import {
  canBookOvertimeCorrection,
  canChangeTimeData,
  canDecideWeek,
  canExport,
  canListTeam,
  canReadFullAuditLog,
  canReadUserData,
  canRecordTime,
  canReopenApprovedWeek,
  hasOvertimeAccount,
} from "./policies";

type Actor = { id: string; role: UserRole };
type User = { id: string; role: UserRole; managerId: string | null };
type Access = "allow" | "forbidden" | "not_found";

const maria: User = { id: "maria", role: "manager", managerId: null };
const tomasz: User = { id: "tomasz", role: "manager", managerId: null };
const anna: User = { id: "anna", role: "employee", managerId: maria.id };
const piotr: User = { id: "piotr", role: "employee", managerId: tomasz.id };
const ola: User = { id: "ola", role: "admin", managerId: null };
const kasia: User = { id: "kasia", role: "employee", managerId: anna.id };

function asActor(user: User): Actor {
  return { id: user.id, role: user.role };
}

type RoleCase = [name: string, expected: Access, actor: User];
type OwnerCase = [name: string, expected: Access, actor: User, owner: User];

describe("canRecordTime, a role check", () => {
  it.each<RoleCase>([
    ["R-3.1 anna, an employee, records her own time", "allow", anna],
    ["R-3.3 maria, a manager, records her own time", "allow", maria],
    ["O-14 ola, the admin, never records time", "forbidden", ola],
  ])("%s: %s", (_name, expected, actor) => {
    expect(canRecordTime(asActor(actor))).toBe(expected);
  });
});

describe("canListTeam, a role check", () => {
  it.each<RoleCase>([
    ["R-4.7.2 anna, an employee, has no team to list", "forbidden", anna],
    ["R-3.4 maria, a manager, lists her team", "allow", maria],
    ["R-3.6 ola, the admin, lists every employee and manager", "allow", ola],
  ])("%s: %s", (_name, expected, actor) => {
    expect(canListTeam(asActor(actor))).toBe(expected);
  });
});

describe("canChangeTimeData, a role check on the owner id from the route", () => {
  it.each<OwnerCase>([
    ["R-4.4.1 R-4.5.11 O-13 anna changes, submits and reopens her week", "allow", anna, anna],
    ["R-3.3 maria, a manager, changes, submits and reopens her week", "allow", maria, maria],
    ["R-4.7.3 maria cannot change an entry of anna from her team", "not_found", maria, anna],
    ["R-4.7.2 anna cannot submit the week of piotr of another team", "not_found", anna, piotr],
    ["O-14 ola, the admin, cannot change, submit or reopen anna's week", "forbidden", ola, anna],
    ["O-14 ola, the admin, cannot change, submit or reopen her own", "forbidden", ola, ola],
  ])("%s: %s", (_name, expected, actor, owner) => {
    expect(canChangeTimeData(asActor(actor), owner.id)).toBe(expected);
  });
});

describe("canDecideWeek, a role check on the week owner id from the route", () => {
  it.each<OwnerCase>([
    ["O-5 anna, an employee, cannot decide her own week", "forbidden", anna, anna],
    ["O-5 anna, an employee, cannot decide the week of piotr", "forbidden", anna, piotr],
    ["R-4.7.5 maria, a manager, cannot decide her own week", "forbidden", maria, maria],
    ["R-4.7.5 ola, the admin, cannot decide a week of her own", "forbidden", ola, ola],
    ["R-3.5 maria passes the role check for the week of anna", "allow", maria, anna],
    ["R-4.7.3 maria passes the role check for piotr, team comes later", "allow", maria, piotr],
    ["O-2 ola, the admin, passes the role check for the week of maria", "allow", ola, maria],
  ])("%s: %s", (_name, expected, actor, weekOwner) => {
    expect(canDecideWeek(asActor(actor), weekOwner.id)).toBe(expected);
  });
});

describe("admin actions, role checks", () => {
  const adminActions = [
    { id: "R-4.5.18", action: "reopen an approved week", policy: canReopenApprovedWeek },
    { id: "R-4.6.3", action: "book an overtime correction", policy: canBookOvertimeCorrection },
    { id: "R-4.9.1", action: "export approved hours", policy: canExport },
    { id: "R-4.8.14", action: "read the full audit log", policy: canReadFullAuditLog },
  ];

  const nonAdminCases = [
    {
      id: "R-4.5.18",
      actor: anna,
      action: "reopen an approved week",
      policy: canReopenApprovedWeek,
    },
    {
      id: "R-4.5.18",
      actor: maria,
      action: "reopen an approved week",
      policy: canReopenApprovedWeek,
    },
    {
      id: "R-4.6.3",
      actor: anna,
      action: "book an overtime correction",
      policy: canBookOvertimeCorrection,
    },
    {
      id: "R-4.6.3",
      actor: maria,
      action: "book an overtime correction",
      policy: canBookOvertimeCorrection,
    },
    { id: "R-4.9.1", actor: anna, action: "export approved hours", policy: canExport },
    { id: "R-4.9.1", actor: maria, action: "export approved hours", policy: canExport },
    { id: "R-4.8.14", actor: anna, action: "read the full audit log", policy: canReadFullAuditLog },
    {
      id: "R-4.8.14",
      actor: maria,
      action: "read the full audit log",
      policy: canReadFullAuditLog,
    },
  ];

  it.each(nonAdminCases)("$id $actor.id ($actor.role) cannot $action: forbidden", (testCase) => {
    expect(testCase.policy(asActor(testCase.actor))).toBe("forbidden");
  });

  it.each(adminActions)("$id ola, the admin, can $action: allow", ({ policy }) => {
    expect(policy(asActor(ola))).toBe("allow");
  });
});

describe("canReadUserData, a target check after the owner is loaded", () => {
  it.each<OwnerCase>([
    ["R-3.2 R-4.6.6 R-4.8.15 anna reads her data, balance and history", "allow", anna, anna],
    ["R-3.3 maria, who has no manager, reads her own data", "allow", maria, maria],
    ["R-3.4 O-22 maria reads the data and entry history of anna", "allow", maria, anna],
    ["R-4.7.2 anna cannot read piotr of another team", "not_found", anna, piotr],
    ["R-4.7.2 anna cannot read kasia, whose managerId wrongly is anna", "not_found", anna, kasia],
    ["R-4.7.3 maria cannot read piotr of another team", "not_found", maria, piotr],
    ["R-4.7.3 maria cannot read tomasz, a manager of another team", "not_found", maria, tomasz],
    ["R-3.6 R-4.7.4 ola, the admin, reads anna", "allow", ola, anna],
  ])("%s: %s", (_name, expected, actor, owner) => {
    expect(canReadUserData(asActor(actor), owner)).toBe(expected);
  });
});

describe("hasOvertimeAccount, a target check after the owner is loaded", () => {
  it.each<[name: string, expected: boolean, owner: User]>([
    ["R-4.6.6 anna, an employee, has an overtime account", true, anna],
    ["R-3.3 maria, a manager, has an overtime account", true, maria],
    ["O-14 ola, the admin, has no overtime account", false, ola],
  ])("%s: %s", (_name, expected, owner) => {
    expect(hasOvertimeAccount(owner)).toBe(expected);
  });
});

describe("approving or rejecting a week: the role check, then the target check", () => {
  function decideWeek(actor: User, weekOwner: User): Access {
    const roleAccess = canDecideWeek(asActor(actor), weekOwner.id);
    if (roleAccess !== "allow") {
      return roleAccess;
    }
    return canReadUserData(asActor(actor), weekOwner);
  }

  it.each<OwnerCase>([
    ["R-3.5 maria decides the week of anna from her team", "allow", maria, anna],
    ["R-4.7.3 tomasz cannot decide the week of anna of another team", "not_found", tomasz, anna],
    ["O-22 ola, the admin, decides the week of anna", "allow", ola, anna],
  ])("%s: %s", (_name, expected, actor, weekOwner) => {
    expect(decideWeek(actor, weekOwner)).toBe(expected);
  });
});
