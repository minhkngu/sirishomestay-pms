ALTER TABLE "telegram_notification_rules" DROP CONSTRAINT "telegram_notification_rules_group_id_telegram_groups_id_fk";
--> statement-breakpoint
ALTER TABLE "telegram_notification_rules" ADD CONSTRAINT "telegram_notification_rules_group_id_telegram_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."telegram_groups"("id") ON DELETE set null ON UPDATE no action;