CREATE TABLE "shop_events" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"checkout_key" uuid NOT NULL,
	"access_hash" text NOT NULL,
	"session_id" text,
	"payment_id" text,
	"currency" text NOT NULL,
	"shipping_country" text,
	"shipping_amount" integer NOT NULL,
	"total" integer NOT NULL,
	"tax" integer DEFAULT 0 NOT NULL,
	"refunded" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"lines" jsonb NOT NULL,
	"address" jsonb,
	"email" text,
	"shipped_at" timestamp with time zone,
	"carrier" text,
	"tracking" text,
	"digital_terms" text,
	"receipt_sent_at" timestamp with time zone,
	"receipt_attempt_at" timestamp with time zone,
	"withdrawal_at" timestamp with time zone,
	"withdrawal_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_orders_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "shop_orders_payment_id_unique" UNIQUE("payment_id")
);
--> statement-breakpoint
CREATE TABLE "shop_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"collection" text DEFAULT '' NOT NULL,
	"variant" text DEFAULT '' NOT NULL,
	"tax_code" text DEFAULT 'txcd_99999999' NOT NULL,
	"image" text DEFAULT '' NOT NULL,
	"price" integer NOT NULL,
	"stock" integer,
	"file_key" text,
	"file_name" text,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "shop_products_price_positive" CHECK ("shop_products"."price" > 0),
	CONSTRAINT "shop_products_stock_valid" CHECK ("shop_products"."stock" >= 0)
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"account_id" text,
	"country" text NOT NULL,
	"currency" text NOT NULL,
	"shipping" jsonb NOT NULL,
	"terms" text DEFAULT '' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_products" ADD CONSTRAINT "shop_products_project_id_shops_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."shops"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shop_orders_checkout_idx" ON "shop_orders" USING btree ("project_id","checkout_key");--> statement-breakpoint
CREATE INDEX "shop_orders_project_created_idx" ON "shop_orders" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "shop_orders_receipt_idx" ON "shop_orders" USING btree ("created_at") WHERE "shop_orders"."receipt_sent_at" is null and "shop_orders"."status" = 'paid';--> statement-breakpoint
CREATE INDEX "shop_products_project_idx" ON "shop_products" USING btree ("project_id","id");