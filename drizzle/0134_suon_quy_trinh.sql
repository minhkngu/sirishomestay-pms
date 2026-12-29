CREATE TABLE "record_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"table_key" text NOT NULL,
	"action_key" text NOT NULL,
	"effect_type" text NOT NULL,
	"record_id" uuid,
	"facility_id" uuid,
	"amount" bigint,
	"rule_id" uuid,
	"step_order" integer NOT NULL,
	"step_name" text NOT NULL,
	"title" text NOT NULL,
	"code" text DEFAULT '' NOT NULL,
	"summary" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"payload" jsonb,
	"status" text DEFAULT 'pending' NOT NULL,
	"requester_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"reject_reason" text,
	"telegram_messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "record_approvals_status_check" CHECK ("record_approvals"."status" in ('pending','approved','rejected','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "record_approvals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workflow_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"table_key" text NOT NULL,
	"action_key" text NOT NULL,
	"effect_type" text NOT NULL,
	"step_order" integer DEFAULT 1 NOT NULL,
	"step_name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"min_amount" bigint DEFAULT 0 NOT NULL,
	"facility_ids" uuid[] DEFAULT '{}' NOT NULL,
	"only_non_internal" boolean DEFAULT false NOT NULL,
	"bypass_for_approvers" boolean DEFAULT false NOT NULL,
	"approver_role_ids" uuid[] DEFAULT '{}' NOT NULL,
	"approver_user_ids" uuid[] DEFAULT '{}' NOT NULL,
	"notify_approvers" boolean DEFAULT true NOT NULL,
	"notify_next_actor" boolean DEFAULT false NOT NULL,
	"telegram_group_id" uuid,
	"telegram_template" text DEFAULT '' NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workflow_rules_effect_check" CHECK ("workflow_rules"."effect_type" in ('enter_table','unlock_action')),
	CONSTRAINT "workflow_rules_step_check" CHECK ("workflow_rules"."step_order" between 1 and 3),
	CONSTRAINT "workflow_rules_amount_check" CHECK ("workflow_rules"."min_amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "workflow_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "record_approvals" ADD CONSTRAINT "record_approvals_rule_id_workflow_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."workflow_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "record_approvals_record_idx" ON "record_approvals" USING btree ("table_key","record_id");--> statement-breakpoint
CREATE INDEX "record_approvals_status_idx" ON "record_approvals" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "record_approvals_one_pending_idx" ON "record_approvals" USING btree ("table_key","action_key","record_id") WHERE "record_approvals"."status" = 'pending' and "record_approvals"."record_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_rules_step_idx" ON "workflow_rules" USING btree ("table_key","action_key","step_order");