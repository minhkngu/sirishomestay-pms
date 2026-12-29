CREATE TABLE "user_field_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"table_key" text NOT NULL,
	"field_key" text NOT NULL,
	"field_access" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_field_permissions_access_check" CHECK ("user_field_permissions"."field_access" in ('hidden','view','edit'))
);
--> statement-breakpoint
ALTER TABLE "user_field_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user_table_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"table_key" text NOT NULL,
	"table_access" text NOT NULL,
	"can_add" boolean DEFAULT false NOT NULL,
	"can_delete" boolean DEFAULT false NOT NULL,
	"edit_row_scope" text DEFAULT 'none' NOT NULL,
	"view_row_scope" text DEFAULT 'editable_only' NOT NULL,
	"include_internal" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_table_permissions_access_check" CHECK ("user_table_permissions"."table_access" in ('none','view','edit','manage')),
	CONSTRAINT "user_table_permissions_edit_scope_check" CHECK ("user_table_permissions"."edit_row_scope" in ('none','own','facilities','all')),
	CONSTRAINT "user_table_permissions_view_scope_check" CHECK ("user_table_permissions"."view_row_scope" in ('editable_only','own','facilities','all'))
);
--> statement-breakpoint
ALTER TABLE "user_table_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "user_field_permissions" ADD CONSTRAINT "user_field_permissions_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_table_permissions" ADD CONSTRAINT "user_table_permissions_user_id_user_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_field_permissions_user_table_field_idx" ON "user_field_permissions" USING btree ("user_id","table_key","field_key");--> statement-breakpoint
CREATE UNIQUE INDEX "user_table_permissions_user_table_idx" ON "user_table_permissions" USING btree ("user_id","table_key");