CREATE TABLE "scene_usage" (
	"video_id" uuid NOT NULL,
	"scene_index" integer NOT NULL,
	"reached" integer DEFAULT 0 NOT NULL,
	"pause" integer DEFAULT 0 NOT NULL,
	"rewind" integer DEFAULT 0 NOT NULL,
	"question" integer DEFAULT 0 NOT NULL,
	"unsure" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "scene_usage_video_id_scene_index_pk" PRIMARY KEY("video_id","scene_index")
);
--> statement-breakpoint
ALTER TABLE "scene_usage" ADD CONSTRAINT "scene_usage_video_id_chapter_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."chapter_videos"("id") ON DELETE cascade ON UPDATE no action;