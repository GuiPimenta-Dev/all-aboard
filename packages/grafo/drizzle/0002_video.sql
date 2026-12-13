CREATE TABLE "chapter_videos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chapter_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"language" text NOT NULL,
	"status" text NOT NULL,
	"status_reason" text,
	"scenes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"video_key" text,
	"duration_ms" integer,
	"cost" jsonb DEFAULT '{"narrationChars":0,"llmUsd":0,"renderSeconds":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scene_assets" (
	"hash" text PRIMARY KEY NOT NULL,
	"audio_key" text,
	"video_key" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chapter_videos" ADD CONSTRAINT "chapter_videos_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_videos" ADD CONSTRAINT "chapter_videos_version_id_chapter_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."chapter_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_videos_version_uq" ON "chapter_videos" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "chapter_videos_chapter_idx" ON "chapter_videos" USING btree ("chapter_id");