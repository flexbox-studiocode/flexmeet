ALTER TYPE "public"."account_status" ADD VALUE 'archived';--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "submitted_after_checkin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "attendance_action" "attendance_status";--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "previous_attendance_status" "attendance_status";--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "new_attendance_status" "attendance_status";--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "is_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "member_profiles" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "member_profiles" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "member_profiles" ADD CONSTRAINT "member_profiles_archived_by_user_id_fk" FOREIGN KEY ("archived_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_profiles_status_idx" ON "member_profiles" USING btree ("account_status");