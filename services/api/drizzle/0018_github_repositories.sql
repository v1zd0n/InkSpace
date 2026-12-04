CREATE TABLE "github_repositories" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"url" text NOT NULL,
	"branch" text NOT NULL,
	"private" boolean NOT NULL,
	"pages_url" text,
	"licence" text NOT NULL,
	"push" text DEFAULT 'auto' NOT NULL,
	"last_commit" text NOT NULL,
	"pushed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "github_repositories" ADD CONSTRAINT "github_repositories_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;