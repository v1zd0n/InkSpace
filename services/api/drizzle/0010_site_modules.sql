CREATE TABLE "site_modules" (
	"project_id" uuid NOT NULL,
	"module_id" text NOT NULL,
	"enabled" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_modules_project_id_module_id_pk" PRIMARY KEY("project_id","module_id")
);
--> statement-breakpoint
ALTER TABLE "site_modules" ADD CONSTRAINT "site_modules_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;