ALTER TABLE "payment_requests" DROP CONSTRAINT "payment_requests_status_check";--> statement-breakpoint
ALTER TABLE "payment_requests" ALTER COLUMN "status" SET DEFAULT 'open';--> statement-breakpoint
ALTER TABLE "payment_requests" DROP COLUMN "return_reason";--> statement-breakpoint
ALTER TABLE "payment_requests" DROP COLUMN "approved_by";--> statement-breakpoint
ALTER TABLE "payment_requests" DROP COLUMN "approved_at";--> statement-breakpoint
ALTER TABLE "payment_requests" DROP COLUMN "telegram_messages";--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_status_check" CHECK ("payment_requests"."status" in ('open','paid'));