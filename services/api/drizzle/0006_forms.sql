CREATE TABLE "module_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"module_id" text NOT NULL,
	"collection" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "site_key" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "form_recipient" text;--> statement-breakpoint
ALTER TABLE "module_records" ADD CONSTRAINT "module_records_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "module_records_list_index" ON "module_records" USING btree ("project_id","module_id","collection","created_at");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_site_key_unique" UNIQUE("site_key");