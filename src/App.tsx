import { useCallback, useEffect, useMemo, useState } from 'react';
import rawQuestions from './data/questions.json';
import { AuthGate } from './components/AuthGate';
import { ActiveTab, Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { SoloSetupModal } from './components/SoloSetupModal';
import { QuizArena } from './components/QuizArena';
import { MatchSummary } from './components/MatchSummary';
import { CatalogView } from './components/CatalogView';
import { StudyGuideView } from './components/StudyGuideView';
import { StatsView } from './components/StatsView';
import {
  changeAccountPin,
  deleteAccount,
  getActiveAccount,
  loadAuthStore,
  loginAccount,
  logoutAccount,
  registerAccount,
} from './engine/auth';
import {
  BeforeInstallPromptEvent,
  hardResetCachesAndReload,
  initPwaForceUpdater,
} from './engine/pwa';
import { shuffleArray } from './engine/panelGenerator';
import { soundEngine } from './engine/sound';
import {
  appendMatchHistory,
  createDefaultState,
  getQuestionProgress,
  loadState,
  saveState,
  toggleQuestionBookmark,
  updateQuestionAttempt,
} from './engine/storage';
import type {
  AppPersistedState,
  AuthStore,
  CategoryId,
  GameMode,
  MatchParticipant,
  PoolFilter,
  QuizQuestion,
  QuizSettings,
  RoundHistoryItem,
  SoloConfig,
} from './types/quiz';

const QUESTIONS = rawQuestions as QuizQuestion[];

const DEFAULT_SOLO_CONFIG: SoloConfig = {
  categories: [],
  difficulties: [],
  pool: 'all',
  questionCount: 20,
};

interface ActiveSession {
  key: number;
  mode: GameMode;
  questions: QuizQuestion[];
  soloConfig?: SoloConfig;
}

interface FinishedSession {
  mode: GameMode;
  participants: MatchParticipant[];
  history: RoundHistoryItem[];
  bestStreak: number;
  soloConfig?: SoloConfig;
}

const PRE_LOGIN_THEME_KEY = 'econ_koshien_theme_v1';

function loadPreLoginTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined' || !window.localStorage) return 'dark';
  return window.localStorage.getItem(PRE_LOGIN_THEME_KEY) === 'light' ? 'light' : 'dark';
}

export function App() {
  const [authStore, setAuthStore] = useState<AuthStore>(() => loadAuthStore());
  const activeAccount = useMemo(() => getActiveAccount(authStore), [authStore]);

  const [preLoginTheme, setPreLoginTheme] = useState<'dark' | 'light'>(() => loadPreLoginTheme());
  const [persisted, setPersisted] = useState<AppPersistedState>(() =>
    activeAccount ? loadState(activeAccount.id) : createDefaultState()
  );
  const [tab, setTab] = useState<ActiveTab>('home');
  const [soloModalOpen, setSoloModalOpen] = useState(false);
  const [lastSoloConfig, setLastSoloConfig] = useState<SoloConfig>(DEFAULT_SOLO_CONFIG);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [finishedSession, setFinishedSession] = useState<FinishedSession | null>(null);

  // PWA offline & force-update state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineReady, setOfflineReady] = useState(false);
  const [updatingBanner, setUpdatingBanner] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    return initPwaForceUpdater({
      onOnlineChange: setIsOnline,
      onOfflineReady: setOfflineReady,
      onUpdating: (msg) => setUpdatingBanner(msg),
      onInstallAvailable: setInstallPrompt,
    });
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }, [installPrompt]);

  const handleForceUpdate = useCallback(() => {
    void hardResetCachesAndReload((msg) => setUpdatingBanner(msg));
  }, []);

  // Sync theme when logged out
  useEffect(() => {
    if (!activeAccount) {
      document.documentElement.setAttribute('data-theme', preLoginTheme);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(PRE_LOGIN_THEME_KEY, preLoginTheme);
      }
    }
  }, [activeAccount, preLoginTheme]);

  // Persist user state when logged in
  useEffect(() => {
    if (!activeAccount) return;
    saveState(persisted, activeAccount.id);
    soundEngine.setEnabled(persisted.settings.soundEnabled);
    document.documentElement.setAttribute('data-theme', persisted.settings.theme);
  }, [activeAccount, persisted]);

  const handleLogin = useCallback(
    async (name: string, pin: string): Promise<string | null> => {
      const { store, result } = await loginAccount(authStore, name, pin);
      if (!result.ok || !result.account) {
        return result.error ?? 'ログインに失敗しました。';
      }
      setAuthStore(store);
      setPersisted(loadState(result.account.id));
      setActiveSession(null);
      setFinishedSession(null);
      setTab('home');
      return null;
    },
    [authStore]
  );

  const handleRegister = useCallback(
    async (name: string, pin: string): Promise<string | null> => {
      const { store, result } = await registerAccount(authStore, name, pin);
      if (!result.ok || !result.account) {
        return result.error ?? 'アカウント登録に失敗しました。';
      }
      setAuthStore(store);
      const loaded = loadState(result.account.id);
      setPersisted({
        ...loaded,
        settings: { ...loaded.settings, theme: preLoginTheme },
      });
      setActiveSession(null);
      setFinishedSession(null);
      setTab('home');
      return null;
    },
    [authStore, preLoginTheme]
  );

  const handleLogout = useCallback(() => {
    setPreLoginTheme(persisted.settings.theme);
    setAuthStore((prev) => logoutAccount(prev));
    setActiveSession(null);
    setFinishedSession(null);
    setSoloModalOpen(false);
    setTab('home');
  }, [persisted.settings.theme]);

  const handleChangePin = useCallback(
    async (currentPin: string, newPin: string): Promise<string | null> => {
      if (!activeAccount) return 'ログインしていません。';
      const { store, result } = await changeAccountPin(
        authStore,
        activeAccount.id,
        currentPin,
        newPin
      );
      if (!result.ok) return result.error ?? 'PIN変更に失敗しました。';
      setAuthStore(store);
      return null;
    },
    [activeAccount, authStore]
  );

  const handleDeleteAccount = useCallback(
    async (pin: string): Promise<string | null> => {
      if (!activeAccount) return 'ログインしていません。';
      const { store, result } = await deleteAccount(authStore, activeAccount.id, pin);
      if (!result.ok) return result.error ?? 'アカウント削除に失敗しました。';
      setAuthStore(store);
      setActiveSession(null);
      setFinishedSession(null);
      setTab('home');
      return null;
    },
    [activeAccount, authStore]
  );

  const masteredCount = useMemo(
    () =>
      QUESTIONS.filter((q) => (persisted.progressById[q.id]?.correct ?? 0) > 0).length,
    [persisted.progressById]
  );

  const handleUpdateSettings = useCallback((patch: Partial<QuizSettings>) => {
    setPersisted((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const selectSoloPool = useCallback(
    (cfg: SoloConfig): QuizQuestion[] => {
      const matched = QUESTIONS.filter((q) => {
        if (cfg.categories.length > 0 && !cfg.categories.includes(q.category)) {
          return false;
        }
        if (cfg.difficulties.length > 0 && !cfg.difficulties.includes(q.difficulty)) {
          return false;
        }
        const p = getQuestionProgress(persisted, q.id);
        if (cfg.pool === 'unseen' && p.attempts > 0) return false;
        if (cfg.pool === 'wrong' && p.wrong <= p.correct) return false;
        if (cfg.pool === 'bookmarked' && !p.bookmarked) return false;
        return true;
      });
      const shuffled = shuffleArray(matched);
      if (cfg.questionCount > 0) {
        return shuffled.slice(0, cfg.questionCount);
      }
      return shuffled;
    },
    [persisted]
  );

  const countMatchingQuestions = useCallback(
    (cfg: SoloConfig) => {
      return QUESTIONS.filter((q) => {
        if (cfg.categories.length > 0 && !cfg.categories.includes(q.category)) return false;
        if (cfg.difficulties.length > 0 && !cfg.difficulties.includes(q.difficulty)) return false;
        const p = getQuestionProgress(persisted, q.id);
        if (cfg.pool === 'unseen' && p.attempts > 0) return false;
        if (cfg.pool === 'wrong' && p.wrong <= p.correct) return false;
        if (cfg.pool === 'bookmarked' && !p.bookmarked) return false;
        return true;
      }).length;
    },
    [persisted]
  );

  const startMatch = useCallback(
    (mode: GameMode, soloCfg?: SoloConfig, explicitQuestions?: QuizQuestion[]) => {
      let deck: QuizQuestion[];
      if (explicitQuestions && explicitQuestions.length > 0) {
        deck = shuffleArray(explicitQuestions);
      } else if (mode === 'solo') {
        const cfg = soloCfg ?? lastSoloConfig;
        setLastSoloConfig(cfg);
        deck = selectSoloPool(cfg);
      } else {
        deck = shuffleArray(QUESTIONS);
      }

      if (deck.length === 0) {
        deck = shuffleArray(QUESTIONS).slice(0, 20);
      }

      setFinishedSession(null);
      setActiveSession({
        key: Date.now(),
        mode,
        questions: deck,
        soloConfig: soloCfg,
      });
      setSoloModalOpen(false);
      setTab('arena');
    },
    [lastSoloConfig, selectSoloPool]
  );

  const handleRecordAttempt = useCallback(
    (questionId: number, isCorrect: boolean, buzzPct: number | null) => {
      setPersisted((prev) => updateQuestionAttempt(prev, questionId, isCorrect, buzzPct));
    },
    []
  );

  const handleToggleBookmark = useCallback((questionId: number) => {
    setPersisted((prev) => toggleQuestionBookmark(prev, questionId));
  }, []);

  const handleFinishMatch = useCallback(
    (
      participants: MatchParticipant[],
      history: RoundHistoryItem[],
      bestStreak: number
    ) => {
      const mode = activeSession?.mode ?? 'solo';
      const sorted = [...participants].sort((a, b) => {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        return b.score - a.score;
      });
      const human = participants.find((p) => p.isHuman);
      const humanWon = mode === 'solo' ? null : sorted[0]?.isHuman === true;
      const correctCount = history.filter((h) => h.humanResult === 'correct').length;
      const buzzPcts = history
        .filter((h) => h.humanResult === 'correct' && h.buzzPct !== null)
        .map((h) => h.buzzPct as number);
      const avgBuzzPct =
        buzzPcts.length > 0
          ? Math.round(buzzPcts.reduce((a, b) => a + b, 0) / buzzPcts.length)
          : null;

      if (history.length > 0) {
        setPersisted((prev) =>
          appendMatchHistory(prev, {
            id: String(Date.now()),
            mode,
            playedAt: new Date().toISOString(),
            won: humanWon,
            humanScore: human?.score ?? 0,
            correctCount,
            totalQuestions: history.length,
            avgBuzzPct,
            bestStreak,
          })
        );
      }

      setFinishedSession({
        mode,
        participants,
        history,
        bestStreak,
        soloConfig: activeSession?.soloConfig,
      });
      setActiveSession(null);
      setTab('arena');
    },
    [activeSession]
  );

  const handleImportJson = (jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as AppPersistedState;
      if (!parsed || typeof parsed !== 'object' || !parsed.progressById) {
        return false;
      }
      setPersisted({
        ...createDefaultState(),
        ...parsed,
        settings: { ...createDefaultState().settings, ...(parsed.settings ?? {}) },
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleResetAll = () => {
    setPersisted((prev) => ({
      ...createDefaultState(),
      settings: prev.settings,
    }));
  };

  const handleCategoryDrill = (catId: CategoryId) => {
    startMatch('solo', {
      categories: [catId],
      difficulties: [],
      pool: 'all',
      questionCount: 20,
    });
  };

  const handlePoolDrill = (pool: PoolFilter) => {
    startMatch('solo', {
      categories: [],
      difficulties: [],
      pool,
      questionCount: 20,
    });
  };

  const pwaBanner = (
    <>
      {updatingBanner && (
        <div className="pwa-banner pwa-banner-update" role="status">
          {updatingBanner}
        </div>
      )}
      {!isOnline && (
        <div className="pwa-banner pwa-banner-offline" role="status">
          オフラインモード動作中 — 全800問・早押し・記録保存がそのまま利用できます
        </div>
      )}
    </>
  );

  if (!activeAccount) {
    return (
      <>
        {pwaBanner}
        <AuthGate
          accounts={authStore.accounts}
          theme={preLoginTheme}
          onToggleTheme={() => setPreLoginTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      </>
    );
  }

  return (
    <div className="app-shell">
      {pwaBanner}
      <Header
        activeTab={tab}
        onSelectTab={(nextTab) => {
          if (nextTab === 'arena' && !activeSession && !finishedSession) {
            setSoloModalOpen(true);
            return;
          }
          setTab(nextTab);
        }}
        account={activeAccount}
        onLogout={handleLogout}
        masteredCount={masteredCount}
        totalQuestions={QUESTIONS.length}
        soundEnabled={persisted.settings.soundEnabled}
        onToggleSound={() =>
          handleUpdateSettings({ soundEnabled: !persisted.settings.soundEnabled })
        }
        theme={persisted.settings.theme}
        onToggleTheme={() =>
          handleUpdateSettings({
            theme: persisted.settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={() => void handleInstallPwa()}
        onForceUpdate={handleForceUpdate}
      />

      <main className="main-container">
        {tab === 'home' && (
          <HomeView
            questions={QUESTIONS}
            persisted={persisted}
            onUpdateSettings={handleUpdateSettings}
            onStartMatch={(mode, cfg) => startMatch(mode, cfg)}
            onOpenSoloModal={() => setSoloModalOpen(true)}
          />
        )}

        {tab === 'arena' && activeSession && (
          <QuizArena
            key={activeSession.key}
            mode={activeSession.mode}
            playerName={activeAccount.name}
            questions={activeSession.questions}
            settings={persisted.settings}
            progressById={persisted.progressById}
            onToggleBookmark={handleToggleBookmark}
            onRecordAttempt={handleRecordAttempt}
            onFinishMatch={handleFinishMatch}
            onExit={() => {
              setActiveSession(null);
              setTab('home');
            }}
          />
        )}

        {tab === 'arena' && !activeSession && finishedSession && (
          <MatchSummary
            mode={finishedSession.mode}
            participants={finishedSession.participants}
            history={finishedSession.history}
            bestStreak={finishedSession.bestStreak}
            progressById={persisted.progressById}
            onToggleBookmark={handleToggleBookmark}
            onRetryWrong={(qs) => startMatch('solo', undefined, qs)}
            onPlayAgain={() => startMatch(finishedSession.mode, finishedSession.soloConfig)}
            onBackHome={() => {
              setFinishedSession(null);
              setTab('home');
            }}
          />
        )}

        {tab === 'study' && (
          <StudyGuideView
            questions={QUESTIONS}
            progressById={persisted.progressById}
            onToggleBookmark={handleToggleBookmark}
            onStartUnitDrill={(qs) => startMatch('solo', undefined, qs)}
          />
        )}

        {tab === 'catalog' && (
          <CatalogView
            questions={QUESTIONS}
            progressById={persisted.progressById}
            onToggleBookmark={handleToggleBookmark}
            onStartCustomDrill={(qs) => startMatch('solo', undefined, qs)}
          />
        )}

        {tab === 'stats' && (
          <StatsView
            account={activeAccount}
            accounts={authStore.accounts}
            questions={QUESTIONS}
            persisted={persisted}
            onStartCategoryDrill={handleCategoryDrill}
            onStartPoolDrill={handlePoolDrill}
            onImportJson={handleImportJson}
            onResetAll={handleResetAll}
            onLogout={handleLogout}
            onChangePin={handleChangePin}
            onDeleteAccount={handleDeleteAccount}
            isOnline={isOnline}
            offlineReady={offlineReady}
            canInstallPwa={Boolean(installPrompt)}
            onInstallPwa={() => void handleInstallPwa()}
            onForceUpdate={handleForceUpdate}
          />
        )}
      </main>

      <SoloSetupModal
        open={soloModalOpen}
        initialConfig={lastSoloConfig}
        settings={persisted.settings}
        countMatchingQuestions={countMatchingQuestions}
        onUpdateSettings={handleUpdateSettings}
        onClose={() => setSoloModalOpen(false)}
        onStart={(cfg) => startMatch('solo', cfg)}
      />
    </div>
  );
}

export default App;
