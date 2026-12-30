-- Additive only: no existing row is rewritten. Level attempts already in progress keep a
-- null deadline (untimed), like Boss attempts started before timed exams existed.

-- AlterTable
ALTER TABLE "level_attempts" ADD COLUMN     "deadline_at" TIMESTAMP(3),
ADD COLUMN     "end_reason" TEXT;

-- AlterTable
ALTER TABLE "attempt_focus_events" ADD COLUMN     "level_attempt_id" TEXT;

-- CreateIndex
CREATE INDEX "level_attempts_status_deadline_at_idx" ON "level_attempts"("status", "deadline_at");

-- CreateIndex
CREATE INDEX "attempt_focus_events_level_attempt_id_idx" ON "attempt_focus_events"("level_attempt_id");

-- AddForeignKey
ALTER TABLE "attempt_focus_events" ADD CONSTRAINT "attempt_focus_events_level_attempt_id_fkey" FOREIGN KEY ("level_attempt_id") REFERENCES "level_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every event still belongs to exactly one attempt.
ALTER TABLE "attempt_focus_events" DROP CONSTRAINT "attempt_focus_events_owner_check";
ALTER TABLE "attempt_focus_events" ADD CONSTRAINT "attempt_focus_events_owner_check"
  CHECK (num_nonnulls("level_attempt_id", "boss_attempt_id", "assignment_attempt_id") = 1);
