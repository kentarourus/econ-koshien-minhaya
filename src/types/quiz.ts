export type CategoryId =
  | 'monetary_boj'
  | 'macro_indicators'
  | 'micro_theory'
  | 'stocks_securities'
  | 'technical_corporate'
  | 'banking_cashless'
  | 'personal_insurance'
  | 'tax_fiscal'
  | 'consumer_law_labor'
  | 'global_esg_current';

export type Difficulty = 1 | 2 | 3;

export interface QuizQuestion {
  id: number;
  category: CategoryId;
  difficulty: Difficulty;
  question: string;
  answer: string;
  panelAnswer: string;
  answerAliases: string[];
  explanation: string;
  sourceTag: string;
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  accent: string;
  badgeBg: string;
}

export type GameMode = 'solo' | 'cpu1v1' | 'cpu4p';
export type InputMode = 'panel' | 'typing';
export type TextSpeed = 'slow' | 'normal' | 'fast' | 'turbo';
export type TimerPreset = 'minhaya' | 'relaxed' | 'unlimited';
export type CpuLevel = 'local' | 'prefecture' | 'national' | 'ieo';
export type PoolFilter = 'all' | 'unseen' | 'wrong' | 'bookmarked';

export interface QuizSettings {
  inputMode: InputMode;
  textSpeed: TextSpeed;
  timerPreset: TimerPreset;
  cpuLevel: CpuLevel;
  soundEnabled: boolean;
  theme: 'dark' | 'light';
}

export interface SoloConfig {
  categories: CategoryId[]; // empty means all
  difficulties: Difficulty[]; // empty means all
  pool: PoolFilter;
  questionCount: number; // 0 means endless
}

export interface QuestionProgress {
  attempts: number;
  correct: number;
  wrong: number;
  bestBuzzPct: number | null;
  bookmarked: boolean;
  lastAnsweredAt: string | null;
}

export interface MatchParticipant {
  id: string;
  name: string;
  isHuman: boolean;
  avatarColor: string;
  score: number;
  wrongCount: number;
  eliminated: boolean;
  correctCount: number;
  buzzPositionRatio: number; // average buzz %
  accuracy: number;
  strengths: CategoryId[];
}

export interface RoundHistoryItem {
  question: QuizQuestion;
  buzzIndex: number | null; // character index where buzz occurred
  buzzPct: number | null;
  winnerId: string | null; // participant id who got first correct
  humanResult: 'correct' | 'wrong' | 'skipped' | 'cpu_took';
  humanEntered: string;
  pointsDelta: number;
}

export interface MatchSummaryRecord {
  id: string;
  mode: GameMode;
  playedAt: string;
  won: boolean | null;
  humanScore: number;
  correctCount: number;
  totalQuestions: number;
  avgBuzzPct: number | null;
  bestStreak: number;
}

export interface UserAccount {
  id: string;
  name: string;
  normalizedName: string;
  pinHash: string;
  salt: string;
  avatarColor: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthStore {
  accounts: UserAccount[];
  activeAccountId: string | null;
}

export interface AppPersistedState {
  settings: QuizSettings;
  progressById: Record<number, QuestionProgress>;
  matchHistory: MatchSummaryRecord[];
  bestStreakEver: number;
}
