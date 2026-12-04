import type { ReactElement } from "react";
import { ADMIN_SECTIONS, adminSectionHash, type AdminSection } from "../../navigation/route";
import { AdminExport } from "./admin-export";
import { AdminOvertime } from "./admin-overtime";
import { AdminWeeks } from "./admin-weeks";
import { AuditLog } from "./audit-log";
import "./admin-screen.scss";

const sectionLabels: Record<AdminSection, string> = {
  weeks: "Weeks",
  overtime: "Overtime",
  export: "Export",
  "audit-log": "Audit log",
};

function renderSection(section: AdminSection): ReactElement {
  switch (section) {
    case "weeks":
      return <AdminWeeks />;
    case "overtime":
      return <AdminOvertime />;
    case "export":
      return <AdminExport />;
    case "audit-log":
      return <AuditLog />;
  }
}

export function AdminScreen({ section }: { section: AdminSection }): ReactElement {
  return (
    <div className="admin-screen">
      <h1 className="admin-screen__title">Admin</h1>
      <nav className="admin-screen__sections" aria-label="Admin sections">
        {ADMIN_SECTIONS.map((candidate) => (
          <a
            key={candidate}
            className="admin-screen__section-link"
            href={adminSectionHash(candidate)}
            aria-current={candidate === section ? "page" : undefined}
          >
            {sectionLabels[candidate]}
          </a>
        ))}
      </nav>
      {renderSection(section)}
    </div>
  );
}
