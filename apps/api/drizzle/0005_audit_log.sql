CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"occurred_at" timestamp with time zone NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"subject_user_id" uuid NOT NULL,
	"iso_year" smallint,
	"iso_week" smallint,
	"old_value" jsonb,
	"new_value" jsonb,
	"reason" text,
	CONSTRAINT "audit_log_action_valid" CHECK (action in ('work_day.clocked_in', 'work_day.clocked_out', 'work_day.created', 'work_day.updated', 'work_day.deleted', 'work_day.discarded', 'break.started', 'break.ended', 'break.created', 'break.updated', 'break.deleted', 'break.discarded', 'time_entry.started', 'time_entry.stopped', 'time_entry.created', 'time_entry.updated', 'time_entry.deleted', 'time_entry.discarded', 'timesheet.submitted', 'timesheet.approved', 'timesheet.rejected', 'timesheet.reopened', 'timesheet.reopened_by_owner', 'overtime.corrected')),
	CONSTRAINT "audit_log_reason_required" CHECK (action not in ('work_day.created', 'work_day.updated', 'work_day.deleted', 'break.created', 'break.updated', 'break.deleted', 'time_entry.created', 'time_entry.updated', 'time_entry.deleted', 'timesheet.rejected', 'timesheet.reopened', 'overtime.corrected') or (reason is not null and length(trim(reason)) > 0)),
	CONSTRAINT "audit_log_week_pair" CHECK ((iso_year is null) = (iso_week is null))
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_subject_week" ON "audit_log" USING btree ("subject_user_id","iso_year","iso_week");--> statement-breakpoint
CREATE INDEX "audit_log_entity" ON "audit_log" USING btree ("entity_id");