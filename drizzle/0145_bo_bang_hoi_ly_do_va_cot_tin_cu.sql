DROP TABLE "hr_attendance_request_prompts" CASCADE;--> statement-breakpoint
DROP TABLE "hr_salary_advance_prompts" CASCADE;--> statement-breakpoint
DROP TABLE "payment_telegram_prompts" CASCADE;--> statement-breakpoint
ALTER TABLE "hr_attendance_requests" DROP COLUMN "telegram_messages";--> statement-breakpoint
ALTER TABLE "hr_salary_advances" DROP COLUMN "telegram_messages";