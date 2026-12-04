CREATE TABLE "overtime_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"minutes" integer NOT NULL,
	"reason" text NOT NULL,
	"booked_by" uuid NOT NULL,
	"booked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "overtime_corrections_not_zero" CHECK (minutes <> 0),
	CONSTRAINT "overtime_corrections_reason_present" CHECK (length(trim(reason)) > 0),
	CONSTRAINT "overtime_corrections_not_own" CHECK (booked_by <> user_id)
);
--> statement-breakpoint
CREATE TABLE "timesheets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"iso_year" smallint NOT NULL,
	"iso_week" smallint NOT NULL,
	"status" text NOT NULL,
	"submitted_at" timestamp with time zone,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"rejection_comment" text,
	"target_minutes" integer,
	"actual_minutes" integer,
	CONSTRAINT "timesheets_one_per_user_week" UNIQUE("user_id","iso_year","iso_week"),
	CONSTRAINT "timesheets_iso_week_range" CHECK (iso_week between 1 and 53),
	CONSTRAINT "timesheets_fields_match_status" CHECK ((status = 'open'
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
            and rejection_comment is not null and length(trim(rejection_comment)) > 0)),
	CONSTRAINT "timesheets_not_own_decision" CHECK (decided_by is null or decided_by <> user_id)
);
--> statement-breakpoint
ALTER TABLE "overtime_corrections" ADD CONSTRAINT "overtime_corrections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "overtime_corrections" ADD CONSTRAINT "overtime_corrections_booked_by_users_id_fk" FOREIGN KEY ("booked_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "overtime_corrections_user" ON "overtime_corrections" USING btree ("user_id");