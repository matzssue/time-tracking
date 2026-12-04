create function reject_audit_log_change() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only: % is not allowed', tg_op;
end;
$$;
--> statement-breakpoint
create trigger audit_log_append_only
  before update or delete on audit_log
  for each row execute function reject_audit_log_change();
