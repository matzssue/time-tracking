import type { Temporal, UnassignedStretch } from "@time-tracking/shared";
import type { ReactElement } from "react";
import { durationText, timeRangeText } from "../../copy/time-text";
import "./unassigned-stretches.scss";

type UnassignedStretchesProps = {
  listedDate: Temporal.PlainDate;
  stretches: readonly UnassignedStretch[];
};

// O-3: time inside a work day that no entry covers.
export function UnassignedStretches({
  listedDate,
  stretches,
}: UnassignedStretchesProps): ReactElement | null {
  if (stretches.length === 0) {
    return null;
  }

  function stretchText(stretch: UnassignedStretch): string {
    const timeRange = timeRangeText(listedDate, stretch.startedAt, stretch.endedAt);
    return `${timeRange} (${durationText(stretch.minutes)})`;
  }

  return (
    <p className="unassigned-stretches">
      <span className="unassigned-stretches__label">Unassigned:</span>{" "}
      {stretches.map(stretchText).join(", ")}
    </p>
  );
}
