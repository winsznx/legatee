CREATE TABLE "baselines" (
	"repo" text NOT NULL,
	"model" text NOT NULL,
	"case_hash" text NOT NULL,
	"run_id" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	"answer" jsonb NOT NULL,
	CONSTRAINT "baselines_repo_model_case_hash_pk" PRIMARY KEY("repo","model","case_hash")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"event" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "heirs" (
	"slug" text PRIMARY KEY NOT NULL,
	"owner" text,
	"created_at" timestamp with time zone NOT NULL,
	"key_hash" text,
	"heir" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_keys" (
	"run_id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"sealed" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rejected_params" (
	"model" text NOT NULL,
	"param" text NOT NULL,
	"status" integer NOT NULL,
	"message" text NOT NULL,
	"learned_at" timestamp with time zone NOT NULL,
	"run_id" text NOT NULL,
	CONSTRAINT "rejected_params_model_param_pk" PRIMARY KEY("model","param")
);
--> statement-breakpoint
CREATE TABLE "reroutes" (
	"asked" text NOT NULL,
	"answered_by" text NOT NULL,
	"provider" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	"request_id" text,
	"run_id" text
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"status" text NOT NULL,
	"owner" text,
	"workflow_id" text,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	"summary" jsonb NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "shadow_pairs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"heir" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"pair" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"provider" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"sha256" text NOT NULL,
	"blob_path" text,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "snapshots_provider_fetched_at_pk" PRIMARY KEY("provider","fetched_at")
);
--> statement-breakpoint
CREATE TABLE "spend" (
	"day" date PRIMARY KEY NOT NULL,
	"usd" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_counts" (
	"bucket" text NOT NULL,
	"window" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "usage_counts_bucket_window_pk" PRIMARY KEY("bucket","window")
);
--> statement-breakpoint
CREATE INDEX "events_run" ON "events" USING btree ("run_id","id");--> statement-breakpoint
CREATE INDEX "events_kind" ON "events" USING btree ("kind","id");--> statement-breakpoint
CREATE UNIQUE INDEX "reroutes_pair" ON "reroutes" USING btree ("asked","answered_by");--> statement-breakpoint
CREATE INDEX "runs_subject" ON "runs" USING btree ("subject","started_at");--> statement-breakpoint
CREATE INDEX "runs_kind" ON "runs" USING btree ("kind","started_at");--> statement-breakpoint
CREATE INDEX "shadow_heir" ON "shadow_pairs" USING btree ("heir","id");