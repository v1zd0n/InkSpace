CREATE TABLE "custom_domains" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"token" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "custom_domains" ADD CONSTRAINT "custom_domains_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_domains_active_name_unique" ON "custom_domains" USING btree ("name") WHERE "custom_domains"."status" = 'active';--> statement-breakpoint
CREATE INDEX "custom_domains_name_index" ON "custom_domains" USING btree ("name");