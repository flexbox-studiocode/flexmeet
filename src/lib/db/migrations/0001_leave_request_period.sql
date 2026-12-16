CREATE TYPE "public"."leave_request_type" AS ENUM('meeting', 'period');--> statement-breakpoint
ALTER TABLE "leave_requests" ALTER COLUMN "meeting_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "request_type" "leave_request_type" DEFAULT 'meeting' NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD COLUMN "end_date" date;--> statement-breakpoint
CREATE INDEX "leave_request_period_idx" ON "leave_requests" USING btree ("user_id","start_date","end_date");--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_request_target_valid" CHECK (("leave_requests"."request_type" = 'meeting' AND "leave_requests"."meeting_id" IS NOT NULL) OR ("leave_requests"."request_type" = 'period' AND "leave_requests"."meeting_id" IS NULL AND "leave_requests"."start_date" IS NOT NULL AND "leave_requests"."end_date" IS NOT NULL AND "leave_requests"."end_date" >= "leave_requests"."start_date"));