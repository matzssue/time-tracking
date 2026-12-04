import type { TimesheetStatus } from "@time-tracking/shared";
import type { ReactElement } from "react";
import "./status-badge.scss";

const statusLabels: Record<TimesheetStatus, string> = {
  open: "Open",
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
};

export function StatusBadge({ status }: { status: TimesheetStatus }): ReactElement {
  return <span className={`status-badge status-badge--${status}`}>{statusLabels[status]}</span>;
}
