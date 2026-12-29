import { QuestionDifficulty, QuestionStatus, QuestionType } from '@prisma/client';
import { z } from 'zod';
import { FILL_BLANK_POLICY, normalizeFillBlankAnswer, validFillBlankPolicy } from '../services/fillBlankGrading';

const REQUIRED = 'Mục này không được để trống.';
const text = (max: number) => z.string({ required_error: REQUIRED, invalid_type_error: REQUIRED })
  .trim().min(1, REQUIRED).max(max, `Tối đa ${max} ký tự.`);
const id = text(64);
const explanation = text(2000);
// Named apart from the legacy, private "hint" metadata, which is never shown.
const studentHint = text(500).optional();
const index = z.number({ required_error: 'Hãy chọn đáp án đúng.', invalid_type_error: 'Hãy chọn đáp án đúng.' }).int().nonnegative();
const distinctIndices = (values: number[]) => new Set(values).size === values.length;

/** Marks every later copy, so the form can point at the exact field. */
const distinctTexts = (values: string[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  values.forEach((value, i) => {
    const key = normalizeFillBlankAnswer(value);
    if (key && seen.has(key)) ctx.addIssue({ code: 'custom', path: [i], message: 'Nội dung này bị trùng.' });
    seen.add(key);
  });
};
const texts = (min: number, max: number, what: string, size = 400) => z.array(text(size))
  .min(min, `Cần ít nhất ${min} ${what}.`).max(max, `Tối đa ${max} ${what}.`).superRefine(distinctTexts);

const topic = z.string().trim().max(80, 'Chủ đề tối đa 80 ký tự.').nullable().optional().transform(value => value || null);
const shared = { prompt: text(500), difficulty: z.nativeEnum(QuestionDifficulty), topic };

export const questionContentSchema = z.discriminatedUnion('type', [
  z.object({ ...shared, type: z.literal('MULTIPLE_CHOICE'),
    payload: z.object({ options: texts(2, 6, 'lựa chọn'), explanation, studentHint }).strict(),
    correctAnswer: index,
  }).strict(),
  z.object({ ...shared, type: z.literal('FILL_BLANK'),
    payload: z.object({ sentence: text(500), acceptedAnswers: texts(1, 8, 'đáp án', 200),
      metadata: z.object({ gradingPolicy: z.literal(FILL_BLANK_POLICY) }).strict().optional(), explanation, studentHint,
    }).strict(),
    correctAnswer: text(200),
  }).strict(),
  z.object({ ...shared, type: z.literal('MATCHING'),
    payload: z.object({ left: texts(3, 8, 'cặp'), right: texts(3, 8, 'cặp'), explanation, studentHint }).strict(),
    correctAnswer: z.array(index).refine(distinctIndices, 'Mỗi vế chỉ được nối một lần.'),
  }).strict(),
  z.object({ ...shared, type: z.literal('CLOZE'),
    payload: z.object({ segments: z.array(z.string().max(1000)).min(2, 'Đoạn văn cần ít nhất một chỗ trống.').max(9, 'Tối đa 8 chỗ trống.'),
      bank: texts(2, 16, 'từ', 200), explanation, studentHint,
    }).strict(),
    correctAnswer: z.array(index).max(8).refine(distinctIndices, 'Mỗi từ chỉ dùng cho một chỗ trống.'),
  }).strict(),
  z.object({ ...shared, type: z.literal('TRUE_FALSE_NOT_GIVEN'),
    payload: z.object({ passage: text(4000), statement: text(500), explanation, studentHint }).strict(),
    correctAnswer: z.enum(['TRUE', 'FALSE', 'NOT_GIVEN'], { errorMap: () => ({ message: 'Hãy chọn đáp án đúng.' }) }),
  }).strict(),
]).transform(question => question.type === 'FILL_BLANK'
  ? { ...question, payload: { ...question.payload, metadata: { gradingPolicy: FILL_BLANK_POLICY } } }
  : question
).superRefine((question, ctx) => {
  const issue = (path: string[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  if (question.type === 'MULTIPLE_CHOICE' && question.correctAnswer >= question.payload.options.length) {
    issue(['correctAnswer'], 'Hãy chọn đáp án đúng.');
  }
  if (question.type === 'FILL_BLANK' && !validFillBlankPolicy(question.payload, question.correctAnswer)) {
    const { sentence, acceptedAnswers } = question.payload;
    if ((sentence.match(/_+/g) ?? []).length !== 1 || !/(^|[^_])___([^_]|$)/.test(sentence)) {
      issue(['payload', 'sentence'], 'Câu cần đúng một chỗ trống, viết bằng ba dấu gạch dưới (___).');
    } else if (!acceptedAnswers.map(normalizeFillBlankAnswer).includes(normalizeFillBlankAnswer(question.correctAnswer))) {
      issue(['correctAnswer'], 'Đáp án chính phải nằm trong các cách viết được chấp nhận.');
    } else issue(['payload'], 'Kiểm tra lại câu và đáp án.');
  }
  if (question.type === 'MATCHING') {
    const { left, right } = question.payload;
    if (left.length !== right.length || question.correctAnswer.length !== left.length ||
        question.correctAnswer.some(answer => answer >= right.length)) {
      issue(['correctAnswer'], 'Mỗi vế trái cần đúng một vế phải.');
    }
  }
  if (question.type === 'CLOZE') {
    const { segments, bank } = question.payload;
    const blanks = segments.length - 1;
    if (bank.length <= blanks) issue(['payload', 'bank'], 'Cần thêm ít nhất một từ gây nhiễu.');
    if (question.correctAnswer.length !== blanks || question.correctAnswer.some(answer => answer >= bank.length)) {
      issue(['correctAnswer'], 'Hãy chọn đáp án cho từng chỗ trống.');
    }
  }
});

export type QuestionContent = z.output<typeof questionContentSchema>;

/** The shared Level bank is stricter than a teacher's own questions. */
export function levelBankProblem(question: QuestionContent): string | null {
  if (question.type === 'MULTIPLE_CHOICE' && question.payload.options.length !== 4) return 'Bài học chung cần đúng 4 lựa chọn.';
  if (question.type === 'MATCHING' && question.payload.left.length !== 4) return 'Bài học chung cần đúng 4 cặp.';
  return null;
}

// A draft is unfinished work: only the shape and the sizes are checked, so nothing typed is lost.
const loose = (max: number) => z.string().max(max, `Tối đa ${max} ký tự.`).default('');
const looseList = (count: number, max: number) => z.array(z.string().max(max, `Tối đa ${max} ký tự.`)).max(count).default([]);
const slot = z.number().int().nonnegative().max(15).nullable();
const looseShared = { prompt: loose(500), difficulty: z.nativeEnum(QuestionDifficulty), topic };
const looseNotes = { explanation: loose(2000), studentHint: loose(500) };
export const questionDraftSchema = z.discriminatedUnion('type', [
  z.object({ ...looseShared, type: z.literal('MULTIPLE_CHOICE'),
    payload: z.object({ options: looseList(6, 400), ...looseNotes }).strict(), correctAnswer: slot.default(null) }).strict(),
  z.object({ ...looseShared, type: z.literal('FILL_BLANK'),
    payload: z.object({ sentence: loose(500), acceptedAnswers: looseList(8, 200), ...looseNotes,
      metadata: z.object({ gradingPolicy: z.literal(FILL_BLANK_POLICY) }).strict().default({ gradingPolicy: FILL_BLANK_POLICY }) }).strict(),
    correctAnswer: loose(200) }).strict(),
  z.object({ ...looseShared, type: z.literal('MATCHING'),
    payload: z.object({ left: looseList(8, 400), right: looseList(8, 400), ...looseNotes }).strict(),
    correctAnswer: z.array(slot).max(8).default([]) }).strict(),
  z.object({ ...looseShared, type: z.literal('CLOZE'),
    payload: z.object({ segments: looseList(9, 1000), bank: looseList(16, 200), ...looseNotes }).strict(),
    correctAnswer: z.array(slot).max(8).default([]) }).strict(),
  z.object({ ...looseShared, type: z.literal('TRUE_FALSE_NOT_GIVEN'),
    payload: z.object({ passage: loose(4000), statement: loose(500), ...looseNotes }).strict(),
    correctAnswer: z.enum(['TRUE', 'FALSE', 'NOT_GIVEN']).nullable().default(null) }).strict(),
]).transform(question => {
  const { studentHint: draftHint, ...payload } = question.payload;
  return { ...question, payload: { ...payload, ...(draftHint.trim() ? { studentHint: draftHint.trim() } : {}) } };
});
export type QuestionDraft = z.output<typeof questionDraftSchema>;

export const questionIdSchema = z.object({ id }).strict();
export const createQuestionSchema = z.object({ levelId: id, supersedesId: id.optional(), question: questionDraftSchema }).strict();
export const versionSchema = z.object({ version: z.number().int().nonnegative().max(2147483646) }).strict();
export const editQuestionSchema = versionSchema.extend({ question: questionDraftSchema });
export const rejectQuestionSchema = versionSchema.extend({ reason: text(1000) });
export const questionListSchema = z.object({
  levelId: id.optional(),
  tenseId: id.optional(),
  topic: z.string().trim().min(1).max(80).optional(),
  type: z.nativeEnum(QuestionType).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  status: z.nativeEnum(QuestionStatus).optional(),
  before: id.optional(),
  limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().int().min(1).max(50)).default('20'),
}).strict();
