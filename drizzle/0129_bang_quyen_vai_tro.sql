CREATE TABLE "role_field_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"table_key" text NOT NULL,
	"field_key" text NOT NULL,
	"field_access" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_field_permissions_access_check" CHECK ("role_field_permissions"."field_access" in ('hidden','view','edit'))
);
--> statement-breakpoint
ALTER TABLE "role_field_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "role_table_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"table_key" text NOT NULL,
	"table_access" text NOT NULL,
	"can_add" boolean DEFAULT false NOT NULL,
	"can_delete" boolean DEFAULT false NOT NULL,
	"edit_row_scope" text DEFAULT 'none' NOT NULL,
	"view_row_scope" text DEFAULT 'editable_only' NOT NULL,
	"include_internal" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_table_permissions_access_check" CHECK ("role_table_permissions"."table_access" in ('none','view','edit','manage')),
	CONSTRAINT "role_table_permissions_edit_scope_check" CHECK ("role_table_permissions"."edit_row_scope" in ('none','own','facilities','all')),
	CONSTRAINT "role_table_permissions_view_scope_check" CHECK ("role_table_permissions"."view_row_scope" in ('editable_only','own','facilities','all'))
);
--> statement-breakpoint
ALTER TABLE "role_table_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "role_field_permissions" ADD CONSTRAINT "role_field_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_table_permissions" ADD CONSTRAINT "role_table_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "role_field_permissions_role_table_field_idx" ON "role_field_permissions" USING btree ("role_id","table_key","field_key");--> statement-breakpoint
CREATE UNIQUE INDEX "role_table_permissions_role_table_idx" ON "role_table_permissions" USING btree ("role_id","table_key");