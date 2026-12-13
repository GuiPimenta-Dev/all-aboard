CREATE TABLE "chapter_citations" (
	"version_id" uuid NOT NULL,
	"snippet_id" uuid,
	"locator" text NOT NULL,
	"url" text,
	"content_hash" text NOT NULL,
	"text_at_citation" text NOT NULL,
	"is_public" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chapter_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chapter_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chapter_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chapter_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"script" jsonb NOT NULL,
	"reviews" jsonb NOT NULL,
	"attempts" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chapters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"node_id" uuid NOT NULL,
	"subject_key" text NOT NULL,
	"language" text NOT NULL,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"status_reason" text,
	"current_version_id" uuid,
	"rejections" integer DEFAULT 0 NOT NULL,
	"confused_count" integer DEFAULT 0 NOT NULL,
	"understood_count" integer DEFAULT 0 NOT NULL,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"language" text NOT NULL,
	"trail_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trail_items" (
	"trail_id" uuid NOT NULL,
	"chapter_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"reused" boolean NOT NULL,
	"reason" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"request_id" uuid,
	"language" text NOT NULL,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"status_reason" text,
	"gaps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chapter_citations" ADD CONSTRAINT "chapter_citations_version_id_chapter_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."chapter_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_citations" ADD CONSTRAINT "chapter_citations_snippet_id_snippets_id_fk" FOREIGN KEY ("snippet_id") REFERENCES "public"."snippets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_feedback" ADD CONSTRAINT "chapter_feedback_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_versions" ADD CONSTRAINT "chapter_versions_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trail_items" ADD CONSTRAINT "trail_items_trail_id_trails_id_fk" FOREIGN KEY ("trail_id") REFERENCES "public"."trails"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trail_items" ADD CONSTRAINT "trail_items_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trails" ADD CONSTRAINT "trails_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chapter_citations_version_idx" ON "chapter_citations" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "chapter_citations_snippet_idx" ON "chapter_citations" USING btree ("snippet_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_versions_chapter_number_uq" ON "chapter_versions" USING btree ("chapter_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "chapters_subject_language_uq" ON "chapters" USING btree ("subject_key","language");--> statement-breakpoint
CREATE UNIQUE INDEX "trail_items_trail_chapter_uq" ON "trail_items" USING btree ("trail_id","chapter_id");--> statement-breakpoint
CREATE INDEX "trail_items_chapter_idx" ON "trail_items" USING btree ("chapter_id");