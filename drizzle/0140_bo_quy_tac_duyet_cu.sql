DROP TABLE "approval_rules" CASCADE;--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "approval_status";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "approved_by";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "approved_at";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "reject_reason";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "telegram_messages";