DROP TABLE "user_permissions" CASCADE;--> statement-breakpoint
ALTER TABLE "roles" DROP CONSTRAINT "roles_permissions_check";--> statement-breakpoint
ALTER TABLE "roles" DROP COLUMN "permissions";