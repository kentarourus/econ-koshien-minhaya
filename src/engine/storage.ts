import type {
  AppPersistedState,
  MatchSummaryRecord,
  QuestionProgress,
  QuizSettings,
} from '../types/quiz';

const LEGACY_STORAGE_KEY = 'econ_koshien_minhaya_v1';
const USER_STORAGE_PREFIX = 'econ_koshien_minhaya_user_';

export const DEFAULT_SETTINGS: QuizSettings = {
  inputMode: 'panel',
  textSpeed: 'normal',
  timerPreset: 'minhaya',
  cpuLevel: 'prefecture',
  soundEnabled: true,
  theme: 'dark',
};

export function createDefaultState(): AppPersistedState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    progressById: {},
    matchHistory: [],
    bestStreakEver: 0,
  };
}

function getStorageKey(accountId?: string | null): string {
  return accountId ? `${USER_STORAGE_PREFIX}${accountId}` : LEGACY_STORAGE_KEY;
}

export function loadState(accountId?: string | null, storage?: Storage): AppPersistedState {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) {
    return createDefaultState();
  }
  try {
    const raw = target.getItem(getStorageKey(accountId));
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppPersistedState>;
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      progressById: parsed.progressById ?? {},
      matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory : [],
      bestStreakEver: typeof parsed.bestStreakEver === 'number' ? parsed.bestStreakEver : 0,
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(
  state: AppPersistedState,
  accountId?: string | null,
  storage?: Storage
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(getStorageKey(accountId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function migrateLegacyStateToUser(accountId: string, storage?: Storage): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    const legacy = target.getItem(LEGACY_STORAGE_KEY);
    if (!legacy) return;
    const userKey = getStorageKey(accountId);
    if (!target.getItem(userKey)) {
      target.setItem(userKey, legacy);
    }
    target.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function removeUserState(accountId: string, storage?: Storage): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.removeItem(getStorageKey(accountId));
  } catch {
    // ignore storage errors
  }
}

export function getQuestionProgress(
  state: AppPersistedState,
  questionId: number
): QuestionProgress {
  return (
    state.progressById[questionId] ?? {
      attempts: 0,
      correct: 0,
      wrong: 0,
      bestBuzzPct: null,
      bookmarked: false,
      lastAnsweredAt: null,
    }
  );
}

export function updateQuestionAttempt(
  state: AppPersistedState,
  questionId: number,
  isCorrect: boolean,
  buzzPct: number | null
): AppPersistedState {
  const prev = getQuestionProgress(state, questionId);
  const nextBestBuzz =
    isCorrect && buzzPct !== null
      ? prev.bestBuzzPct === null
        ? buzzPct
        : Math.min(prev.bestBuzzPct, buzzPct)
      : prev.bestBuzzPct;

  return {
    ...state,
    progressById: {
      ...state.progressById,
      [questionId]: {
        ...prev,
        attempts: prev.attempts + 1,
        correct: prev.correct + (isCorrect ? 1 : 0),
        wrong: prev.wrong + (isCorrect ? 0 : 1),
        bestBuzzPct: nextBestBuzz,
        lastAnsweredAt: new Date().toISOString(),
      },
    },
  };
}

export function toggleQuestionBookmark(
  state: AppPersistedState,
  questionId: number
): AppPersistedState {
  const prev = getQuestionProgress(state, questionId);
  return {
    ...state,
    progressById: {
      ...state.progressById,
      [questionId]: {
        ...prev,
        bookmarked: !prev.bookmarked,
      },
    },
  };
}

export function appendMatchHistory(
  state: AppPersistedState,
  record: MatchSummaryRecord
): AppPersistedState {
  return {
    ...state,
    bestStreakEver: Math.max(state.bestStreakEver, record.bestStreak),
    matchHistory: [record, ...state.matchHistory].slice(0, 30),
  };
}
