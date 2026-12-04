CREATE TABLE "project_members" (
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "project_members_pkey" PRIMARY KEY("project_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "projects_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"manager_id" uuid,
	CONSTRAINT "users_role_valid" CHECK (role in ('employee', 'manager', 'admin')),
	CONSTRAINT "users_manager_only_for_employees" CHECK ((role = 'employee') = (manager_id is not null)),
	CONSTRAINT "users_not_own_manager" CHECK (manager_id is null or manager_id <> id)
);
--> statement-breakpoint
CREATE TABLE "work_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"valid_from" date NOT NULL,
	"weekly_minutes" integer NOT NULL,
	"working_weekdays" smallint[] NOT NULL,
	CONSTRAINT "work_models_one_per_start_date" UNIQUE("user_id","valid_from"),
	CONSTRAINT "work_models_weekly_minutes_range" CHECK (weekly_minutes between 1 and 10080),
	CONSTRAINT "work_models_weekdays_valid" CHECK (array_ndims(working_weekdays) = 1 and cardinality(working_weekdays) between 1 and 7 and working_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[])
);
--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_manager_id_users_id_fk" FOREIGN KEY ("manager_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_models" ADD CONSTRAINT "work_models_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;