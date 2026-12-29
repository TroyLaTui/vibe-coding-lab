import { Prisma, Question, QuestionType } from '@prisma/client';
import { randomInt } from 'crypto';
import { hasFillBlankPolicy, isLevelAnswerCorrect, validFillBlankPolicy } from './fillBlankGrading';

export class LevelAttemptError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function validAnswer(type: QuestionType, payload: Prisma.JsonValue, answer: unknown): boolean {
  const p = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
  const index = (n: unknown, len: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < len;
  switch (type) {
    case 'MULTIPLE_CHOICE': return Array.isArray(p.options) && index(answer, p.options.length);
    case 'FILL_BLANK': return typeof answer === 'string' && answer.trim().length > 0 && answer.length <= 200;
    case 'MATCHING': return Array.isArray(p.left) && Array.isArray(p.right) && Array.isArray(answer) && answer.length === p.left.length && answer.every(n => index(n, (p.right as unknown[]).length));
    case 'CLOZE': return Array.isArray(p.segments) && Array.isArray(p.bank) && Array.isArray(answer) && answer.length === p.segments.length - 1 && new Set(answer).size === answer.length && answer.every(n => index(n, (p.bank as unknown[]).length));
    case 'TRUE_FALSE_NOT_GIVEN': return typeof p.passage === 'string' && !!p.passage.trim()
      && typeof p.statement === 'string' && !!p.statement.trim()
      && (answer === 'TRUE' || answer === 'FALSE' || answer === 'NOT_GIVEN');
  }
}

export const publicPayload = (type: QuestionType, value: Prisma.JsonValue) => {
  const p = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  switch (type) {
    case 'MULTIPLE_CHOICE': return { options: p.options };
    case 'FILL_BLANK': return { sentence: p.sentence };
    case 'MATCHING': return { left: p.left, right: p.right };
    case 'CLOZE': return { segments: p.segments, bank: p.bank };
    case 'TRUE_FALSE_NOT_GIVEN': return { passage: p.passage, statement: p.statement };
  }
};
const payloadText = (value: Prisma.JsonValue, key: 'explanation' | 'studentHint'): string | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const text = (value as Record<string, unknown>)[key];
  return typeof text === 'string' && text.trim() ? text : null;
};
export const snapshotExplanation = (value: Prisma.JsonValue) => payloadText(value, 'explanation');
export const snapshotHint = (value: Prisma.JsonValue) => payloadText(value, 'studentHint');
// Private teaching notes travel with the snapshot but never with publicPayload.
const notes = (value: Prisma.JsonValue) => {
  const explanation = snapshotExplanation(value);
  const hint = snapshotHint(value);
  return { ...(explanation ? { explanation } : {}), ...(hint ? { studentHint: hint } : {}) };
};
const shuffledIndices = (length: number) => {
  const indices = Array.from({ length }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
};

// Option order and the remapped answer are saved together when the attempt is created.
export function snapshotQuestion(question: Pick<Question, 'type' | 'payload' | 'correctAnswer'>): {
  payload: Prisma.InputJsonValue; correctAnswer: Prisma.InputJsonValue;
} {
  if (question.type === 'TRUE_FALSE_NOT_GIVEN') {
    if (!validAnswer(question.type, question.payload, question.correctAnswer)) throw new LevelAttemptError(409, 'True/False/Not Given question is invalid.');
    const p = question.payload as { passage: string; statement: string };
    return { payload: { passage: p.passage, statement: p.statement, ...notes(question.payload) }, correctAnswer: question.correctAnswer as string };
  }
  if (question.type === 'FILL_BLANK' && hasFillBlankPolicy(question.payload) &&
    !validFillBlankPolicy(question.payload, question.correctAnswer)) {
    throw new LevelAttemptError(409, 'Fill blank grading policy is invalid.');
  }
  if (question.type === 'MATCHING') {
    const p = question.payload && typeof question.payload === 'object' && !Array.isArray(question.payload)
      ? question.payload as Record<string, unknown> : {};
    const { left, right } = p;
    const answer = question.correctAnswer;
    if (!Array.isArray(left) || !left.length || !Array.isArray(right) || !right.length ||
      [...left, ...right].some(item => typeof item !== 'string' || !item.trim()) ||
      !validAnswer('MATCHING', question.payload, answer)) {
      throw new LevelAttemptError(409, 'Matching question is invalid.');
    }
    // Independent permutations; saved indices, never text equality, define the mapping.
    // Repeated right indices remain supported for historical teaching questions.
    const leftOrder = shuffledIndices(left.length);
    const rightOrder = shuffledIndices(right.length);
    return {
      payload: { left: leftOrder.map(i => left[i]), right: rightOrder.map(i => right[i]),
        ...notes(question.payload) },
      correctAnswer: leftOrder.map(i => rightOrder.indexOf((answer as number[])[i])),
    };
  }
  if (question.type === 'CLOZE') {
    const p = question.payload && typeof question.payload === 'object' && !Array.isArray(question.payload)
      ? question.payload as Record<string, unknown> : {};
    const bank = p.bank;
    const segments = p.segments;
    const answer = question.correctAnswer;
    if (!Array.isArray(bank) || !bank.length || bank.some(word => typeof word !== 'string' || !word.trim()) ||
      !Array.isArray(segments) || segments.length < 2 || segments.some(segment => typeof segment !== 'string') ||
      !Array.isArray(answer) || answer.length !== segments.length - 1 || new Set(answer).size !== answer.length ||
      answer.some(index => !Number.isInteger(index) || (index as number) < 0 || (index as number) >= bank.length)) {
      throw new LevelAttemptError(409, 'Cloze question is invalid.');
    }
    const indices = shuffledIndices(bank.length);
    return {
      payload: { segments, bank: indices.map(i => bank[i]), ...notes(question.payload) },
      correctAnswer: answer.map(index => indices.indexOf(index as number)),
    };
  }
  if (question.type !== 'MULTIPLE_CHOICE') return {
    payload: question.payload as Prisma.InputJsonValue,
    correctAnswer: question.correctAnswer as Prisma.InputJsonValue,
  };
  const p = question.payload && typeof question.payload === 'object' && !Array.isArray(question.payload)
    ? question.payload as Record<string, unknown> : {};
  const options = p.options;
  const answer = question.correctAnswer;
  if (!Array.isArray(options) || options.length < 2 || options.some(option => typeof option !== 'string' || !option.trim()) ||
    new Set(options.map(option => option.trim().toLowerCase())).size !== options.length ||
    !Number.isInteger(answer) || (answer as number) < 0 || (answer as number) >= options.length) {
    throw new LevelAttemptError(409, 'Multiple choice question is invalid.');
  }
  const indices = shuffledIndices(options.length);
  return {
    payload: { options: indices.map(i => options[i]), ...notes(question.payload) },
    correctAnswer: indices.indexOf(answer as number),
  };
}

/** A draft may be incomplete: gaps are null and count as unanswered when graded. */
export function validDraft(type: QuestionType, payload: Prisma.JsonValue, draft: unknown): boolean {
  if (draft === null) return true;
  if (type === 'FILL_BLANK') return typeof draft === 'string' && draft.length <= 200;
  if (type !== 'MATCHING' && type !== 'CLOZE') return validAnswer(type, payload, draft);
  const p = payload as Record<string, unknown[]>;
  const slots = type === 'MATCHING' ? p.left.length : p.segments.length - 1;
  const choices = type === 'MATCHING' ? p.right.length : p.bank.length;
  if (!Array.isArray(draft) || draft.length !== slots) return false;
  const used = draft.filter(value => value !== null);
  return used.every(value => Number.isInteger(value) && value >= 0 && value < choices) &&
    (type === 'MATCHING' || new Set(used).size === used.length);
}

/** True when the student has put something in, even if the answer is not complete yet. */
export function hasAnswer(answer: unknown): boolean {
  if (Array.isArray(answer)) return answer.some(value => value !== null);
  return typeof answer === 'string' ? answer.trim() !== '' : answer !== null && answer !== undefined;
}

// Historical fill-blank questions without a grading policy compare exact text. The old client
// trimmed and lower-cased before sending; doing it here keeps those scores unchanged.
export function canonicalAnswer(question: Pick<Question, 'type' | 'payload' | 'correctAnswer'>, answer: unknown): unknown {
  if (question.type !== 'FILL_BLANK' || typeof answer !== 'string') return answer;
  const trimmed = answer.trim();
  if (hasFillBlankPolicy(question.payload) || trimmed === question.correctAnswer) return trimmed;
  return trimmed.toLowerCase();
}

export function gradeAnswer(question: Pick<Question, 'type' | 'payload' | 'correctAnswer'>, answer: unknown): boolean {
  return validAnswer(question.type, question.payload, answer) &&
    isLevelAnswerCorrect({ ...question, submittedAnswer: answer as Prisma.JsonValue });
}
