CREATE TABLE "approval_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"table_key" text NOT NULL,
	"field_key" text NOT NULL,
	"mode" text DEFAULT 'off' NOT NULL,
	"min_amount" integer DEFAULT 0 NOT NULL,
	"approver_role_ids" uuid[] DEFAULT '{}' NOT NULL,
	"approver_user_ids" uuid[] DEFAULT '{}' NOT NULL,
	"bypass_for_approvers" boolean DEFAULT false NOT NULL,
	"notify_telegram" boolean DEFAULT true NOT NULL,
	"telegram_group_id" uuid,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "approval_rules_mode_check" CHECK ("approval_rules"."mode" in ('off','always','amount_gte'))
);
--> statement-breakpoint
ALTER TABLE "approval_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "approval_status" text;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "approved_by" uuid;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "reject_reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "approval_rules_gate_idx" ON "approval_rules" USING btree ("table_key","field_key");