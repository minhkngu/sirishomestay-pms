ALTER TABLE "record_approvals" ADD COLUMN "request_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "record_approvals" ADD COLUMN "internal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "record_approvals_request_idx" ON "record_approvals" USING btree ("request_id");