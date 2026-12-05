import { Temporal, localDateOf, type Project } from "@time-tracking/shared";
import { useId, type ReactElement } from "react";
import { durationText } from "../../copy/time-text";
import { recordRowsOf, type WorkDayRecords } from "./record-rows";
import { UnassignedStretches } from "./unassigned-stretches";
import "./work-day-overview.scss";

type WorkDayOverviewProps = {
  records: WorkDayRecords;
  projects: readonly Project[];
};

// Shown inside a change dialog, which covers the day, so the user still sees which times are taken.
export function WorkDayOverview({ records, projects }: WorkDayOverviewProps): ReactElement {
  const titleId = useId();

  return (
    <section className="work-day-overview" aria-labelledby={titleId}>
      <h3 className="work-day-overview__title" id={titleId}>
        This work day
      </h3>
      <ul className="work-day-overview__list">
        {recordRowsOf(records, projects).map((row) => (
          <li
            key={row.key}
            className={`work-day-overview__row work-day-overview__row--${row.record.kind}`}
          >
            <span className="work-day-overview__label">{row.label}</span>
            <span className="work-day-overview__time">
              {row.timeRange}
              {row.durationMinutes !== null && ` (${durationText(row.durationMinutes)})`}
            </span>
          </li>
        ))}
      </ul>
      <UnassignedStretches
        listedDate={localDateOf(Temporal.Instant.from(records.workDay.clockedInAt))}
        stretches={records.unassignedStretches}
      />
    </section>
  );
}
