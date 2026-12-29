-- Additive only: no existing row is rewritten. Attempts already in progress keep a null
-- deadline (untimed) and their submitted answers stay locked exactly as they were.

-- CreateEnum
CREATE TYPE "AssignmentMode" AS ENUM ('PRACTICE', 'EXAM');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED');

-- CreateEnum
CREATE TYPE "AssignmentAttemptStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ABANDONED');

-- AlterEnum
ALTER TYPE "LevelAttemptStatus" ADD VALUE 'ABANDONED';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "display_name" TEXT,
ADD COLUMN     "is_test" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "topic" TEXT;

-- AlterTable
ALTER TABLE "level_attempt_questions" ADD COLUMN     "draft_answer" JSONB,
ADD COLUMN     "flagged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "boss_checkpoints" ADD COLUMN     "duration_minutes" INTEGER;

-- AlterTable
ALTER TABLE "boss_attempts" ADD COLUMN     "deadline_at" TIMESTAMP(3),
ADD COLUMN     "end_reason" TEXT;

-- AlterTable
ALTER TABLE "boss_attempt_questions" ADD COLUMN     "draft_answer" JSONB,
ADD COLUMN     "flagged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "classrooms" (
    "id" TEXT NOT NULL,
    "teacher_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "join_code" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classroom_members" (
    "classroom_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "classroom_members_pkey" PRIMARY KEY ("classroom_id","user_id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" TEXT NOT NULL,
    "teacher_id" TEXT NOT NULL,
    "classroom_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "mode" "AssignmentMode" NOT NULL DEFAULT 'EXAM',
    "duration_minutes" INTEGER,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 0,
    "published_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_questions" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "QuestionType",
    "prompt" TEXT,
    "payload" JSONB,
    "correct_answer" JSONB,

    CONSTRAINT "assignment_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_attempts" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "mode" "AssignmentMode" NOT NULL,
    "status" "AssignmentAttemptStatus" NOT NULL DEFAULT 'ACTIVE',
    "score" INTEGER,
    "correct_count" INTEGER,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "end_reason" TEXT,

    CONSTRAINT "assignment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_attempt_questions" (
    "id" TEXT NOT NULL,
    "attempt_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "QuestionType" NOT NULL,
    "prompt" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "correct_answer" JSONB NOT NULL,
    "draft_answer" JSONB,
    "submitted_answer" JSONB,
    "is_correct" BOOLEAN,
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "assignment_attempt_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attempt_focus_events" (
    "id" UUID NOT NULL,
    "boss_attempt_id" TEXT,
    "assignment_attempt_id" TEXT,
    "type" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "away_ms" INTEGER,

    CONSTRAINT "attempt_focus_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_join_code_key" ON "classrooms"("join_code");

-- CreateIndex
CREATE INDEX "classrooms_teacher_id_idx" ON "classrooms"("teacher_id");

-- CreateIndex
CREATE INDEX "classroom_members_user_id_idx" ON "classroom_members"("user_id");

-- CreateIndex
CREATE INDEX "assignments_teacher_id_status_idx" ON "assignments"("teacher_id", "status");

-- CreateIndex
CREATE INDEX "assignments_classroom_id_status_idx" ON "assignments"("classroom_id", "status");

-- CreateIndex
CREATE INDEX "assignment_questions_assignment_id_position_idx" ON "assignment_questions"("assignment_id", "position");

-- CreateIndex
CREATE INDEX "assignment_questions_question_id_idx" ON "assignment_questions"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_questions_assignment_id_question_id_key" ON "assignment_questions"("assignment_id", "question_id");

-- CreateIndex
CREATE INDEX "assignment_attempts_user_id_assignment_id_status_idx" ON "assignment_attempts"("user_id", "assignment_id", "status");

-- CreateIndex
CREATE INDEX "assignment_attempts_assignment_id_status_idx" ON "assignment_attempts"("assignment_id", "status");

-- CreateIndex
CREATE INDEX "assignment_attempts_status_deadline_at_idx" ON "assignment_attempts"("status", "deadline_at");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_attempt_questions_attempt_id_position_key" ON "assignment_attempt_questions"("attempt_id", "position");

-- CreateIndex
CREATE INDEX "attempt_focus_events_boss_attempt_id_idx" ON "attempt_focus_events"("boss_attempt_id");

-- CreateIndex
CREATE INDEX "attempt_focus_events_assignment_attempt_id_idx" ON "attempt_focus_events"("assignment_attempt_id");

-- CreateIndex
CREATE INDEX "boss_attempts_status_deadline_at_idx" ON "boss_attempts"("status", "deadline_at");

-- AddForeignKey
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classroom_members" ADD CONSTRAINT "classroom_members_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classroom_members" ADD CONSTRAINT "classroom_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_questions" ADD CONSTRAINT "assignment_questions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_questions" ADD CONSTRAINT "assignment_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_attempts" ADD CONSTRAINT "assignment_attempts_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_attempts" ADD CONSTRAINT "assignment_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_attempt_questions" ADD CONSTRAINT "assignment_attempt_questions_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assignment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempt_focus_events" ADD CONSTRAINT "attempt_focus_events_boss_attempt_id_fkey" FOREIGN KEY ("boss_attempt_id") REFERENCES "boss_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempt_focus_events" ADD CONSTRAINT "attempt_focus_events_assignment_attempt_id_fkey" FOREIGN KEY ("assignment_attempt_id") REFERENCES "assignment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "boss_checkpoints" ADD CONSTRAINT "boss_checkpoints_duration_check"
  CHECK ("duration_minutes" IS NULL OR "duration_minutes" BETWEEN 1 AND 180);
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_duration_check"
  CHECK ("duration_minutes" IS NULL OR "duration_minutes" BETWEEN 1 AND 180);
ALTER TABLE "assignment_attempts" ADD CONSTRAINT "assignment_attempts_score_check"
  CHECK ("score" IS NULL OR "score" BETWEEN 0 AND 100);
ALTER TABLE "attempt_focus_events" ADD CONSTRAINT "attempt_focus_events_owner_check"
  CHECK (("boss_attempt_id" IS NULL) <> ("assignment_attempt_id" IS NULL));

-- One exam attempt per student and assignment; one open attempt at a time in practice.
CREATE UNIQUE INDEX "assignment_attempts_single_exam_key"
  ON "assignment_attempts"("assignment_id", "user_id") WHERE "mode" = 'EXAM';
CREATE UNIQUE INDEX "assignment_attempts_single_active_key"
  ON "assignment_attempts"("assignment_id", "user_id") WHERE "status" = 'ACTIVE';
