import type { QuizQuestion } from '../types/quiz';

export function toHiragana(str: string): string {
  return str.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

export function stripParenthetical(str: string): string {
  return str.replace(/[（(][^）)]*[）)]/g, '');
}

export function normalizeAnswerInput(str: string): string {
  if (!str) return '';
  let s = str.normalize('NFKC').toLowerCase();
  s = toHiragana(s);
  s = s.replace(/[\s・\-−―‐()（）「」『』.,/／&＆、。'"’”]+/g, '');
  return s;
}

export function isTypingAnswerMatch(input: string, question: QuizQuestion): boolean {
  const normInput = normalizeAnswerInput(input);
  if (!normInput) return false;

  const candidates = [
    question.answer,
    stripParenthetical(question.answer),
    question.panelAnswer,
    ...question.answerAliases,
  ];

  return candidates.some((cand) => normalizeAnswerInput(cand) === normInput);
}
