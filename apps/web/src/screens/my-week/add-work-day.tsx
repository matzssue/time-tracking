import { useState, type ReactElement } from "react";
import { Button } from "../../components/button/button";
import { WorkDayForm, type DateRange } from "./work-day-form";
import "./add-work-day.scss";

type AddWorkDayProps = {
  date: string;
  dateRange: DateRange;
  onChanged: () => void;
};

export function AddWorkDay({ date, dateRange, onChanged }: AddWorkDayProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="add-work-day">
      <Button
        isFullWidth
        onClick={() => {
          setIsOpen(true);
        }}
      >
        Add work day
      </Button>
      {isOpen && (
        <WorkDayForm
          workDay={null}
          date={date}
          dateRange={dateRange}
          isDateLocked={false}
          onSaved={onChanged}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </div>
  );
}
