ALTER TABLE "user_profiles" ADD COLUMN "kdf_iterations" integer DEFAULT 100000;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "kdf_salt" text;