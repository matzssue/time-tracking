import type { ReactElement } from "react";
import "./skeleton.scss";

type SkeletonShape = "line" | "heading" | "timer" | "button" | "block";

export function Skeleton({ shapes }: { shapes: readonly SkeletonShape[] }): ReactElement {
  return (
    <div className="skeleton" aria-busy="true">
      <span className="skeleton__label">Loading…</span>
      {shapes.map((shape, index) => (
        <span
          key={`${shape}-${String(index)}`}
          className={`skeleton__shape skeleton__shape--${shape}`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
