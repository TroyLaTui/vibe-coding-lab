import { z } from 'zod';
import { EXAM_MINUTES } from '../config/examConfig';

const id = z.string().trim().min(1).max(64);
const minutes = `Thời lượng phải là số phút nguyên từ ${EXAM_MINUTES.min} đến ${EXAM_MINUTES.max}.`;

export const assignmentSchema = z.object({
  title: z.string().trim().min(1, 'Hãy đặt tên bài.').max(120, 'Tên bài tối đa 120 ký tự.'),
  description: z.string().trim().max(1000, 'Lời dặn tối đa 1000 ký tự.').default(''),
  mode: z.enum(['PRACTICE', 'EXAM']),
  durationMinutes: z.number({ invalid_type_error: minutes }).int(minutes).min(EXAM_MINUTES.min, minutes).max(EXAM_MINUTES.max, minutes).nullable().default(null),
  classroomId: id.nullable().default(null),
  questionIds: z.array(id).max(50, 'Mỗi bài tối đa 50 câu.')
    .refine(ids => new Set(ids).size === ids.length, 'Mỗi câu chỉ chọn một lần.'),
}).strict();
export type AssignmentInput = z.output<typeof assignmentSchema>;

const version = z.number().int().nonnegative().max(2147483646);
export const assignmentUpdateSchema = z.object({ version, assignment: assignmentSchema }).strict();
export const assignmentVersionSchema = z.object({ version }).strict();
export const startSchema = z.object({ restart: z.boolean().default(false) }).strict();
export const className = z.string().trim().min(1, 'Hãy đặt tên lớp.').max(80, 'Tên lớp tối đa 80 ký tự.');
export const classroomSchema = z.object({ name: className }).strict();
export const classroomUpdateSchema = z.object({ name: className.optional(), newCode: z.boolean().optional() }).strict();
export const joinSchema = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/, 'Mã lớp gồm 6 chữ và số.') }).strict();
export const profileSchema = z.object({
  displayName: z.string().trim().max(30, 'Tên hiển thị tối đa 30 ký tự.')
    .refine(name => !/[@<>]|\p{Cc}/u.test(name), 'Tên hiển thị không dùng email hoặc ký tự đặc biệt.'),
}).strict();

const answer = z.union([z.string().max(200), z.number(), z.array(z.number().nullable()).max(50), z.null()]);
export const draftSchema = z.object({ questionId: id, revision: z.number().int().positive().max(2147483646), answer, flagged: z.boolean() }).strict();
export const confirmSchema = z.object({ questionId: id, answer: z.union([z.string(), z.number(), z.array(z.number())]) }).strict();
export const focusSchema = z.object({
  eventId: z.string().uuid(), type: z.enum(['TAB_HIDDEN', 'FULLSCREEN_EXIT', 'WINDOW_BLUR']),
  awayMs: z.number().int().nonnegative().max(86_400_000).optional(),
}).strict();
