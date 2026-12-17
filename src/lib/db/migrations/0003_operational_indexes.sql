CREATE INDEX IF NOT EXISTS "attendance_sessions_status_closes_idx" ON "attendance_sessions" USING btree ("status","checkin_closes_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_logs_action_created_idx" ON "audit_logs" USING btree ("action","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meetings_status_ends_idx" ON "meetings" USING btree ("status","ends_at");