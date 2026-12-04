CREATE TABLE "breaks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"work_day_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "breaks_end_after_start" CHECK (ended_at is null or ended_at > started_at),
	CONSTRAINT "breaks_whole_minutes" CHECK (extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0))
);
--> statement-breakpoint
CREATE TABLE "time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"work_day_id" uuid NOT NULL,
	"project_id" uuid,
	"category" text,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "time_entries_category_valid" CHECK (category in ('general', 'meeting')),
	CONSTRAINT "time_entries_project_or_category" CHECK (num_nonnulls(project_id, category) = 1),
	CONSTRAINT "time_entries_end_after_start" CHECK (ended_at is null or ended_at > started_at),
	CONSTRAINT "time_entries_whole_minutes" CHECK (extract(epoch from started_at) % 60 = 0 and (ended_at is null or extract(epoch from ended_at) % 60 = 0))
);
--> statement-breakpoint
CREATE TABLE "work_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"clocked_in_at" timestamp with time zone NOT NULL,
	"clocked_out_at" timestamp with time zone,
	CONSTRAINT "work_days_id_user_unique" UNIQUE("id","user_id"),
	CONSTRAINT "work_days_out_after_in" CHECK (clocked_out_at is null or clocked_out_at > clocked_in_at),
	CONSTRAINT "work_days_whole_minutes" CHECK (extract(epoch from clocked_in_at) % 60 = 0 and (clocked_out_at is null or extract(epoch from clocked_out_at) % 60 = 0))
);
--> statement-breakpoint
ALTER TABLE "breaks" ADD CONSTRAINT "breaks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breaks" ADD CONSTRAINT "breaks_work_day_fk" FOREIGN KEY ("work_day_id","user_id") REFERENCES "public"."work_days"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_work_day_fk" FOREIGN KEY ("work_day_id","user_id") REFERENCES "public"."work_days"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_days" ADD CONSTRAINT "work_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "breaks_one_running_per_user" ON "breaks" USING btree ("user_id") WHERE ended_at is null;--> statement-breakpoint
CREATE INDEX "breaks_work_day" ON "breaks" USING btree ("work_day_id");--> statement-breakpoint
CREATE UNIQUE INDEX "time_entries_one_running_per_user" ON "time_entries" USING btree ("user_id") WHERE ended_at is null;--> statement-breakpoint
CREATE INDEX "time_entries_work_day" ON "time_entries" USING btree ("work_day_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_days_one_open_per_user" ON "work_days" USING btree ("user_id") WHERE clocked_out_at is null;--> statement-breakpoint
CREATE INDEX "work_days_user_clocked_in" ON "work_days" USING btree ("user_id","clocked_in_at");