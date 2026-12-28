CREATE TABLE "cache" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iptv_channels" (
	"id" text PRIMARY KEY NOT NULL,
	"playlist_id" text,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"logo" text,
	"group" text,
	"language" text,
	"tvg_id" text
);
--> statement-breakpoint
CREATE TABLE "iptv_playlists" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"channel_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ratings" (
	"user_id" text NOT NULL,
	"tmdb_id" integer NOT NULL,
	"rating" real NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ratings_user_id_tmdb_id_pk" PRIMARY KEY("user_id","tmdb_id")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"name" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"priority" integer DEFAULT 50 NOT NULL,
	"pinned" jsonb,
	"requests" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"avg_latency_ms" real DEFAULT 0 NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"breaker_open_until" timestamp with time zone,
	"last_failure" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watch_progress" (
	"user_id" text NOT NULL,
	"tmdb_id" integer NOT NULL,
	"media_type" text NOT NULL,
	"episode_id" text,
	"season" integer,
	"episode" integer,
	"position_sec" real DEFAULT 0 NOT NULL,
	"duration_sec" real DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watch_progress_user_id_tmdb_id_episode_id_pk" PRIMARY KEY("user_id","tmdb_id","episode_id")
);
--> statement-breakpoint
CREATE TABLE "watchlist" (
	"user_id" text NOT NULL,
	"tmdb_id" integer NOT NULL,
	"media_type" text NOT NULL,
	"title" text,
	"poster" text,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlist_user_id_tmdb_id_pk" PRIMARY KEY("user_id","tmdb_id")
);
--> statement-breakpoint
ALTER TABLE "iptv_channels" ADD CONSTRAINT "iptv_channels_playlist_id_iptv_playlists_id_fk" FOREIGN KEY ("playlist_id") REFERENCES "public"."iptv_playlists"("id") ON DELETE cascade ON UPDATE no action;