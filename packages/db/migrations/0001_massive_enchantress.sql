ALTER TABLE "unknowns" ADD COLUMN "area" text NOT NULL;--> statement-breakpoint
CREATE INDEX "evidence_snapshot_area" ON "evidence" USING btree ("snapshot_id","area");