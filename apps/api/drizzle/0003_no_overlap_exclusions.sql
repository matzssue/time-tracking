alter table work_days add constraint work_days_no_overlap
  exclude using gist (user_id with =, tstzrange(clocked_in_at, clocked_out_at) with &&);
--> statement-breakpoint
alter table breaks add constraint breaks_no_overlap
  exclude using gist (user_id with =, tstzrange(started_at, ended_at) with &&);
--> statement-breakpoint
alter table time_entries add constraint time_entries_no_overlap
  exclude using gist (user_id with =, tstzrange(started_at, ended_at) with &&);
