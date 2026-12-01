import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  FastForward,
  Keyboard,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { CATEGORY_MAP } from '../data/categories';
import { isTypingAnswerMatch } from '../engine/answerMatcher';
import {
  applyMinhayaScore,
  CPU_LEVEL_CONFIG,
  createParticipants,
  planCpuBuzz,
  PlannedCpuBuzz,
} from '../engine/cpuRival';
import { generateAllStepPanels } from '../engine/panelGenerator';
import { soundEngine } from '../engine/sound';
import type {
  GameMode,
  MatchParticipant,
  QuestionProgress,
  QuizQuestion,
  QuizSettings,
  RoundHistoryItem,
} from '../types/quiz';

interface QuizArenaProps {
  mode: GameMode;
  playerName: string;
  questions: QuizQuestion[];
  settings: QuizSettings;
  progressById: Record<number, QuestionProgress>;
  onToggleBookmark: (id: number) => void;
  onRecordAttempt: (questionId: number, isCorrect: boolean, buzzPct: number | null) => void;
  onFinishMatch: (
    participants: MatchParticipant[],
    history: RoundHistoryItem[],
    bestStreak: number
  ) => void;
  onExit: () => void;
}

type RoundPhase = 'ready' | 'streaming' | 'human_answering' | 'cpu_answering' | 'round_end';

const SPEED_MS: Record<QuizSettings['textSpeed'], number> = {
  slow: 110,
  normal: 75,
  fast: 45,
  turbo: 28,
};

function getStepDurationMs(preset: QuizSettings['timerPreset'], stepIndex: number): number | null {
  if (preset === 'unlimited') return null;
  if (preset === 'relaxed') return stepIndex === 0 ? 10000 : 6000;
  return stepIndex === 0 ? 5000 : 3000;
}

function getTypingDurationMs(preset: QuizSettings['timerPreset']): number | null {
  if (preset === 'unlimited') return null;
  return preset === 'relaxed' ? 20000 : 12000;
}

export function QuizArena({
  mode,
  playerName,
  questions,
  settings,
  progressById,
  onToggleBookmark,
  onRecordAttempt,
  onFinishMatch,
  onExit,
}: QuizArenaProps) {
  const [participants, setParticipants] = useState<MatchParticipant[]>(() =>
    createParticipants(mode, settings.cpuLevel, playerName)
  );
  const [qIndex, setQIndex] = useState(0);
  const [phase, setPhase] = useState<RoundPhase>('ready');
  const [visibleChars, setVisibleChars] = useState(0);

  // Per-round actors & buzz tracking
  const [actedIds, setActedIds] = useState<string[]>([]);
  const [correctCountThisRound, setCorrectCountThisRound] = useState(0);
  const [wrongCountThisRound, setWrongCountThisRound] = useState(0);
  const [firstSolverLabel, setFirstSolverLabel] = useState<string | null>(null);
  const [humanBuzzIndex, setHumanBuzzIndex] = useState<number | null>(null);
  const [humanBuzzPct, setHumanBuzzPct] = useState<number | null>(null);
  const [humanResultThisRound, setHumanResultThisRound] = useState<
    'correct' | 'wrong' | 'skipped' | 'cpu_took' | null
  >(null);
  const [humanPointsDelta, setHumanPointsDelta] = useState(0);

  // Panel mode state
  const [stepPanels, setStepPanels] = useState<string[][]>([]);
  const [charStep, setCharStep] = useState(0);
  const [enteredChars, setEnteredChars] = useState<string[]>([]);
  const [flashTile, setFlashTile] = useState<{ idx: number; kind: 'correct' | 'wrong' } | null>(
    null
  );
  const [typingInput, setTypingInput] = useState('');

  // Timer state (deadline-driven to avoid interval churn & drift)
  const [timerRemainingMs, setTimerRemainingMs] = useState<number | null>(null);
  const [timerTotalMs, setTimerTotalMs] = useState<number | null>(null);
  const [timerCycle, setTimerCycle] = useState(0);

  // CPU live animation state
  const [activeCpuId, setActiveCpuId] = useState<string | null>(null);
  const [cpuDisplayChars, setCpuDisplayChars] = useState('');
  const [plannedCpu, setPlannedCpu] = useState<PlannedCpuBuzz | null>(() => {
    if (mode === 'solo' || !questions[0]) return null;
    const initParts = createParticipants(mode, settings.cpuLevel, playerName);
    return planCpuBuzz(questions[0], initParts, new Set(), 0);
  });
  const [bannerText, setBannerText] = useState<string>(
    mode === 'solo' ? '問題文が流れたら早押し！' : '第1問：早押し勝負！'
  );

  // Match summary accumulation
  const [history, setHistory] = useState<RoundHistoryItem[]>([]);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [matchWinnerId, setMatchWinnerId] = useState<string | null>(null);

  const typingRef = useRef<HTMLInputElement | null>(null);
  const lastTickSecondRef = useRef<number>(-1);
  const roundFinalizedRef = useRef(false);
  const answeringLockedRef = useRef(false);
  const throughTimerRef = useRef<number | null>(null);
  const timerDeadlineRef = useRef<number | null>(null);
  const timerExpiredRef = useRef(false);
  const handleHumanWrongRef = useRef<(reasonText: string) => void>(() => {});

  const currentQuestion = questions[qIndex];
  const human = participants.find((p) => p.isHuman)!;
  const catMeta = currentQuestion ? CATEGORY_MAP[currentQuestion.category] : null;

  const clearThroughTimer = useCallback(() => {
    if (throughTimerRef.current !== null) {
      window.clearTimeout(throughTimerRef.current);
      throughTimerRef.current = null;
    }
  }, []);

  const startAnswerTimer = useCallback((durationMs: number | null) => {
    lastTickSecondRef.current = -1;
    timerExpiredRef.current = false;
    if (durationMs === null) {
      timerDeadlineRef.current = null;
      setTimerTotalMs(null);
      setTimerRemainingMs(null);
    } else {
      timerDeadlineRef.current = Date.now() + durationMs;
      setTimerTotalMs(durationMs);
      setTimerRemainingMs(durationMs);
    }
    setTimerCycle((c) => c + 1);
  }, []);

  const stopAnswerTimer = useCallback(() => {
    timerDeadlineRef.current = null;
    timerExpiredRef.current = false;
    setTimerRemainingMs(null);
    setTimerTotalMs(null);
  }, []);

  const initRound = useCallback(
    (nextIndex: number, currentParts: MatchParticipant[]) => {
      const q = questions[nextIndex];
      if (!q) return;
      clearThroughTimer();
      stopAnswerTimer();
      roundFinalizedRef.current = false;
      answeringLockedRef.current = false;
      setQIndex(nextIndex);
      setVisibleChars(0);
      setActedIds([]);
      setCorrectCountThisRound(0);
      setWrongCountThisRound(0);
      setFirstSolverLabel(null);
      setHumanBuzzIndex(null);
      setHumanBuzzPct(null);
      setHumanResultThisRound(null);
      setHumanPointsDelta(0);
      setStepPanels([]);
      setCharStep(0);
      setEnteredChars([]);
      setFlashTile(null);
      setTypingInput('');
      setActiveCpuId(null);
      setCpuDisplayChars('');
      setBannerText(
        mode === 'solo'
          ? '問題文が流れたら早押し！'
          : `第${nextIndex + 1}問：早押し勝負！`
      );

      const planned =
        mode === 'solo' ? null : planCpuBuzz(q, currentParts, new Set(), 0);
      setPlannedCpu(planned);
      setPhase('ready');
    },
    [clearThroughTimer, mode, questions, stopAnswerTimer]
  );

  // Ready -> Streaming transition
  useEffect(() => {
    if (phase !== 'ready' || !currentQuestion) return;
    if (qIndex === 0) soundEngine.playCountdown();
    const delay = qIndex === 0 ? 550 : 280;
    const t = window.setTimeout(() => {
      setPhase('streaming');
    }, delay);
    return () => window.clearTimeout(t);
  }, [phase, qIndex, currentQuestion]);

  const concludeRound = useCallback(
    (
      finalParts: MatchParticipant[],
      resultKind: 'correct' | 'wrong' | 'skipped' | 'cpu_took',
      buzzIdx: number | null,
      buzzPctVal: number | null,
      delta: number,
      winnerId: string | null,
      entered: string
    ) => {
      if (!currentQuestion || roundFinalizedRef.current) return;
      roundFinalizedRef.current = true;
      answeringLockedRef.current = true;
      clearThroughTimer();
      stopAnswerTimer();

      setHumanResultThisRound(resultKind);
      setHumanPointsDelta(delta);
      setPhase('round_end');

      let nextBest = bestStreak;
      if (resultKind === 'correct') {
        const ns = currentStreak + 1;
        setCurrentStreak(ns);
        if (ns > nextBest) {
          nextBest = ns;
          setBestStreak(ns);
        }
      } else {
        setCurrentStreak(0);
      }

      const item: RoundHistoryItem = {
        question: currentQuestion,
        buzzIndex: buzzIdx,
        buzzPct: buzzPctVal,
        winnerId,
        humanResult: resultKind,
        humanEntered: entered,
        pointsDelta: delta,
      };
      setHistory((prev) => [...prev, item]);
      if (winnerId && mode !== 'solo') {
        setMatchWinnerId(winnerId);
      }
      setParticipants([...finalParts]);
    },
    [bestStreak, clearThroughTimer, currentQuestion, currentStreak, mode, stopAnswerTimer]
  );

  // Streaming question reveal & CPU trigger
  useEffect(() => {
    if (phase !== 'streaming' || !currentQuestion || roundFinalizedRef.current) return;
    const qLen = currentQuestion.question.length;

    if (visibleChars >= qLen) {
      // In Solo mode, do not auto-skip while the student is reading/thinking.
      // In CPU competitive modes, give a 5-second window after full reveal before marking through.
      if (mode === 'solo') {
        setBannerText('全文表示完了！わかったら早押し（またはスルー）');
        return;
      }

      clearThroughTimer();
      throughTimerRef.current = window.setTimeout(() => {
        throughTimerRef.current = null;
        if (roundFinalizedRef.current) return;
        const resKind =
          humanResultThisRound ??
          (correctCountThisRound > 0 ? 'cpu_took' : 'skipped');
        concludeRound(
          participants,
          resKind,
          humanBuzzIndex,
          humanBuzzPct,
          humanPointsDelta,
          matchWinnerId,
          enteredChars.join('')
        );
      }, 5000);
      return () => clearThroughTimer();
    }

    const tickMs = SPEED_MS[settings.textSpeed];
    const t = window.setTimeout(() => {
      if (roundFinalizedRef.current) return;
      const nextChars = visibleChars + 1;
      setVisibleChars(nextChars);

      if (
        mode !== 'solo' &&
        plannedCpu &&
        nextChars >= plannedCpu.buzzCharIndex &&
        !actedIds.includes(plannedCpu.participantId)
      ) {
        const cpuActor = participants.find((p) => p.id === plannedCpu.participantId);
        if (cpuActor && !cpuActor.eliminated) {
          clearThroughTimer();
          soundEngine.playBuzz();
          setActiveCpuId(cpuActor.id);
          setCpuDisplayChars('');
          setBannerText(`${cpuActor.name} が早押し！`);
          setPhase('cpu_answering');
        }
      }
    }, tickMs);

    return () => window.clearTimeout(t);
  }, [
    phase,
    currentQuestion,
    visibleChars,
    settings.textSpeed,
    mode,
    plannedCpu,
    actedIds,
    participants,
    humanResultThisRound,
    correctCountThisRound,
    humanBuzzIndex,
    humanBuzzPct,
    humanPointsDelta,
    matchWinnerId,
    enteredChars,
    clearThroughTimer,
    concludeRound,
  ]);

  // CPU answering simulation
  useEffect(() => {
    if (
      phase !== 'cpu_answering' ||
      !currentQuestion ||
      !activeCpuId ||
      !plannedCpu ||
      roundFinalizedRef.current
    ) {
      return;
    }

    const target = currentQuestion.panelAnswer;
    const failCut = Math.max(1, Math.min(target.length, Math.ceil(target.length * 0.65)));
    const goalLen = plannedCpu.willBeCorrect ? target.length : failCut;

    if (cpuDisplayChars.length < goalLen) {
      const stepDelay =
        settings.cpuLevel === 'ieo'
          ? 220
          : settings.cpuLevel === 'national'
            ? 290
            : settings.cpuLevel === 'prefecture'
              ? 360
              : 430;

      const t = window.setTimeout(() => {
        if (plannedCpu.willBeCorrect) {
          setCpuDisplayChars(target.slice(0, cpuDisplayChars.length + 1));
        } else if (cpuDisplayChars.length + 1 < goalLen) {
          setCpuDisplayChars(target.slice(0, cpuDisplayChars.length + 1));
        } else {
          setCpuDisplayChars(`${target.slice(0, cpuDisplayChars.length)}×`);
        }
      }, stepDelay);
      return () => window.clearTimeout(t);
    }

    // CPU finishes answering
    const resolveT = window.setTimeout(() => {
      if (roundFinalizedRef.current) return;
      const cloned = participants.map((p) => ({ ...p }));
      const cpuObj = cloned.find((p) => p.id === activeCpuId)!;
      const nextActed = [...actedIds, activeCpuId];
      setActedIds(nextActed);

      if (plannedCpu.willBeCorrect) {
        soundEngine.playCorrect();
        const isFirstSolver = correctCountThisRound === 0;
        const outcome = applyMinhayaScore(mode, cloned, activeCpuId, true, isFirstSolver);
        setParticipants(cloned);
        setCorrectCountThisRound((c) => c + 1);
        if (isFirstSolver) {
          setFirstSolverLabel(`${cpuObj.name} が正解 (+${outcome.pointsDelta}pt)`);
        }
        setActiveCpuId(null);

        if (
          mode === 'cpu1v1' ||
          outcome.matchWonById ||
          nextActed.includes('human') ||
          human.eliminated
        ) {
          concludeRound(
            cloned,
            humanResultThisRound ?? 'cpu_took',
            humanBuzzIndex,
            humanBuzzPct,
            humanPointsDelta,
            outcome.matchWonById,
            enteredChars.join('')
          );
        } else {
          setBannerText('CPUが1抜け！残り文で押せば+10ptのチャンス！');
          const nextCpu = planCpuBuzz(
            currentQuestion,
            cloned,
            new Set(nextActed),
            visibleChars
          );
          setPlannedCpu(nextCpu);
          setPhase('streaming');
        }
      } else {
        soundEngine.playWrong();
        const isFirstErr = wrongCountThisRound === 0;
        const outcome = applyMinhayaScore(mode, cloned, activeCpuId, false, isFirstErr);
        setParticipants(cloned);
        setWrongCountThisRound((c) => c + 1);
        setActiveCpuId(null);
        setBannerText(
          `${cpuObj.name} が誤答！${outcome.eliminatedNow ? '（5×失格）' : 'リバウンドチャンス！'}`
        );

        const remainingEligible = cloned.filter(
          (p) => !p.eliminated && !nextActed.includes(p.id)
        );
        if (outcome.matchWonById || remainingEligible.length === 0) {
          concludeRound(
            cloned,
            humanResultThisRound ?? 'skipped',
            humanBuzzIndex,
            humanBuzzPct,
            humanPointsDelta,
            outcome.matchWonById,
            enteredChars.join('')
          );
        } else {
          const nextCpu = planCpuBuzz(
            currentQuestion,
            cloned,
            new Set(nextActed),
            visibleChars
          );
          setPlannedCpu(nextCpu);
          setPhase('streaming');
        }
      }
    }, 360);

    return () => window.clearTimeout(resolveT);
  }, [
    phase,
    currentQuestion,
    activeCpuId,
    plannedCpu,
    cpuDisplayChars,
    settings.cpuLevel,
    participants,
    actedIds,
    correctCountThisRound,
    wrongCountThisRound,
    mode,
    human.eliminated,
    humanResultThisRound,
    humanBuzzIndex,
    humanBuzzPct,
    humanPointsDelta,
    enteredChars,
    visibleChars,
    concludeRound,
  ]);

  const handleHumanWrong = useCallback(
    (reasonText: string) => {
      if (!currentQuestion || roundFinalizedRef.current || answeringLockedRef.current) return;
      answeringLockedRef.current = true;
      stopAnswerTimer();
      soundEngine.playWrong();

      const cloned = participants.map((p) => ({ ...p }));
      const isFirstErr = wrongCountThisRound === 0;
      const outcome = applyMinhayaScore(mode, cloned, 'human', false, isFirstErr);
      setParticipants(cloned);
      setWrongCountThisRound((c) => c + 1);

      onRecordAttempt(currentQuestion.id, false, humanBuzzPct);

      const nextActed = [...actedIds, 'human'];
      setActedIds(nextActed);
      setHumanResultThisRound('wrong');
      setHumanPointsDelta(outcome.pointsDelta);

      const remainingEligible = cloned.filter(
        (p) => !p.eliminated && !nextActed.includes(p.id)
      );

      if (mode === 'solo' || outcome.matchWonById || remainingEligible.length === 0) {
        concludeRound(
          cloned,
          'wrong',
          humanBuzzIndex,
          humanBuzzPct,
          outcome.pointsDelta,
          outcome.matchWonById,
          enteredChars.join('')
        );
      } else {
        setBannerText(
          `${reasonText}${outcome.pointsDelta < 0 ? ` (${outcome.pointsDelta}pt)` : ''} — CPUに解答権が移ります`
        );
        const nextCpu = planCpuBuzz(
          currentQuestion,
          cloned,
          new Set(nextActed),
          visibleChars
        );
        setPlannedCpu(nextCpu);
        setPhase('streaming');
      }
    },
    [
      actedIds,
      concludeRound,
      currentQuestion,
      enteredChars,
      humanBuzzIndex,
      humanBuzzPct,
      mode,
      onRecordAttempt,
      participants,
      stopAnswerTimer,
      visibleChars,
      wrongCountThisRound,
    ]
  );

  useEffect(() => {
    handleHumanWrongRef.current = handleHumanWrong;
  }, [handleHumanWrong]);

  // Deadline-based countdown timer (stable interval, fires expiration strictly once)
  useEffect(() => {
    if (phase !== 'human_answering' || timerDeadlineRef.current === null) return;
    if (flashTile?.kind === 'wrong') return;

    const tick = () => {
      const deadline = timerDeadlineRef.current;
      if (deadline === null || roundFinalizedRef.current || answeringLockedRef.current) return;
      const left = Math.max(0, deadline - Date.now());
      setTimerRemainingMs(left);

      if (left <= 0) {
        if (!timerExpiredRef.current) {
          timerExpiredRef.current = true;
          handleHumanWrongRef.current('時間切れ！');
        }
        return;
      }

      const secLeft = Math.ceil(left / 1000);
      if (secLeft <= 2 && secLeft !== lastTickSecondRef.current) {
        lastTickSecondRef.current = secLeft;
        soundEngine.playTick(secLeft === 1);
      }
    };

    const id = window.setInterval(tick, 50);
    return () => window.clearInterval(id);
  }, [phase, timerCycle, flashTile]);

  const handleHumanBuzz = useCallback(() => {
    if (roundFinalizedRef.current || phase !== 'streaming' || !currentQuestion) return;
    if (actedIds.includes('human') || human.eliminated) return;

    // Synchronously cancel any pending through-timeout so it can never race with buzz
    clearThroughTimer();
    answeringLockedRef.current = false;

    soundEngine.playBuzz();
    const buzzIdx = Math.max(1, visibleChars);
    const pct = Math.min(100, Math.round((buzzIdx / currentQuestion.question.length) * 100));
    setHumanBuzzIndex(buzzIdx);
    setHumanBuzzPct(pct);
    setBannerText(
      settings.inputMode === 'panel'
        ? '文字パネルから1文字ずつ選んでください！'
        : '答えを入力して確定してください！'
    );

    if (settings.inputMode === 'panel') {
      const panels = generateAllStepPanels(currentQuestion.panelAnswer);
      setStepPanels(panels);
      setCharStep(0);
      setEnteredChars([]);
      setFlashTile(null);
      startAnswerTimer(getStepDurationMs(settings.timerPreset, 0));
    } else {
      setTypingInput('');
      startAnswerTimer(getTypingDurationMs(settings.timerPreset));
      window.setTimeout(() => typingRef.current?.focus(), 30);
    }

    setPhase('human_answering');
  }, [
    actedIds,
    clearThroughTimer,
    currentQuestion,
    human.eliminated,
    phase,
    settings.inputMode,
    settings.timerPreset,
    startAnswerTimer,
    visibleChars,
  ]);

  const handlePanelSelect = useCallback(
    (optionIdx: number) => {
      if (
        roundFinalizedRef.current ||
        answeringLockedRef.current ||
        phase !== 'human_answering' ||
        !currentQuestion ||
        flashTile
      ) {
        return;
      }
      if (charStep >= currentQuestion.panelAnswer.length) return;

      const options = stepPanels[charStep];
      if (!options) return;
      const chosen = options[optionIdx];
      const expected = currentQuestion.panelAnswer[charStep];

      if (chosen === expected) {
        soundEngine.playPanelHit(charStep);
        const nextEntered = [...enteredChars, chosen];
        setEnteredChars(nextEntered);

        if (charStep + 1 >= currentQuestion.panelAnswer.length) {
          // Completed full answer! Lock synchronously before concluding.
          answeringLockedRef.current = true;
          stopAnswerTimer();
          soundEngine.playCorrect();
          const cloned = participants.map((p) => ({ ...p }));
          const isFirstSolver = correctCountThisRound === 0;
          const outcome = applyMinhayaScore(mode, cloned, 'human', true, isFirstSolver);
          setParticipants(cloned);
          onRecordAttempt(currentQuestion.id, true, humanBuzzPct);
          concludeRound(
            cloned,
            'correct',
            humanBuzzIndex,
            humanBuzzPct,
            outcome.pointsDelta,
            outcome.matchWonById,
            nextEntered.join('')
          );
        } else {
          const nextStep = charStep + 1;
          setCharStep(nextStep);
          startAnswerTimer(getStepDurationMs(settings.timerPreset, nextStep));
        }
      } else {
        stopAnswerTimer();
        setFlashTile({ idx: optionIdx, kind: 'wrong' });
        window.setTimeout(() => {
          setFlashTile(null);
          handleHumanWrongRef.current('誤答！');
        }, 320);
      }
    },
    [
      charStep,
      concludeRound,
      correctCountThisRound,
      currentQuestion,
      enteredChars,
      flashTile,
      humanBuzzIndex,
      humanBuzzPct,
      mode,
      onRecordAttempt,
      participants,
      phase,
      settings.timerPreset,
      startAnswerTimer,
      stepPanels,
      stopAnswerTimer,
    ]
  );

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      roundFinalizedRef.current ||
      answeringLockedRef.current ||
      phase !== 'human_answering' ||
      !currentQuestion
    ) {
      return;
    }
    if (isTypingAnswerMatch(typingInput, currentQuestion)) {
      answeringLockedRef.current = true;
      stopAnswerTimer();
      soundEngine.playCorrect();
      const cloned = participants.map((p) => ({ ...p }));
      const isFirstSolver = correctCountThisRound === 0;
      const outcome = applyMinhayaScore(mode, cloned, 'human', true, isFirstSolver);
      setParticipants(cloned);
      onRecordAttempt(currentQuestion.id, true, humanBuzzPct);
      concludeRound(
        cloned,
        'correct',
        humanBuzzIndex,
        humanBuzzPct,
        outcome.pointsDelta,
        outcome.matchWonById,
        typingInput.trim()
      );
    } else {
      handleHumanWrong('不正解！');
    }
  };

  const handleNext = useCallback(() => {
    const isMatchEnded = matchWinnerId !== null || qIndex + 1 >= questions.length;
    if (isMatchEnded) {
      onFinishMatch(participants, history, bestStreak);
      return;
    }
    initRound(qIndex + 1, participants);
  }, [bestStreak, history, initRound, matchWinnerId, onFinishMatch, participants, qIndex, questions.length]);

  const handleSkipRound = () => {
    if (roundFinalizedRef.current || phase !== 'streaming' || !currentQuestion) return;
    concludeRound(
      participants,
      correctCountThisRound > 0 ? 'cpu_took' : 'skipped',
      humanBuzzIndex,
      humanBuzzPct,
      humanPointsDelta,
      matchWinnerId,
      enteredChars.join('')
    );
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const inInput =
        targetEl?.tagName === 'INPUT' || targetEl?.tagName === 'TEXTAREA';
      if (inInput) return;

      if (phase === 'streaming' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleHumanBuzz();
        return;
      }

      if (phase === 'human_answering' && settings.inputMode === 'panel') {
        const keyMap: Record<string, number> = {
          Digit1: 0,
          Numpad1: 0,
          KeyA: 0,
          Digit2: 1,
          Numpad2: 1,
          KeyS: 1,
          Digit3: 2,
          Numpad3: 2,
          KeyD: 2,
          Digit4: 3,
          Numpad4: 3,
          KeyF: 3,
        };
        if (e.code in keyMap) {
          e.preventDefault();
          handlePanelSelect(keyMap[e.code]);
        }
        return;
      }

      if (phase === 'round_end' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHumanBuzz, handleNext, handlePanelSelect, phase, settings.inputMode]);

  const isBookmarked = currentQuestion
    ? progressById[currentQuestion.id]?.bookmarked ?? false
    : false;

  const timerRatio = useMemo(() => {
    if (timerRemainingMs === null || timerTotalMs === null || timerTotalMs === 0) {
      return 100;
    }
    return Math.max(0, Math.min(100, (timerRemainingMs / timerTotalMs) * 100));
  }, [timerRemainingMs, timerTotalMs]);

  if (!currentQuestion || !catMeta) {
    return (
      <div className="arena-wrap">
        <div className="card" style={{ padding: 24, textAlign: 'center' }}>
          <p>該当する問題がありません。</p>
          <button type="button" className="btn btn-primary" onClick={onExit}>
            ホームへ戻る
          </button>
        </div>
      </div>
    );
  }

  const displayedQuestion =
    phase === 'round_end'
      ? currentQuestion.question
      : currentQuestion.question.slice(0, visibleChars);

  const canHumanBuzz =
    phase === 'streaming' && !actedIds.includes('human') && !human.eliminated;

  const isMatchEnded = matchWinnerId !== null || qIndex + 1 >= questions.length;

  return (
    <div className="arena-wrap">
      <div className="arena-top">
        <button type="button" className="btn" onClick={() => onFinishMatch(participants, history, bestStreak)}>
          <ArrowLeft size={16} />
          終了して結果を見る
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            {mode === 'cpu1v1'
              ? `1対1 (50pt先取 / ${CPU_LEVEL_CONFIG[settings.cpuLevel].label})`
              : mode === 'cpu4p'
                ? `4人対戦 (80pt先取 / ${CPU_LEVEL_CONFIG[settings.cpuLevel].label})`
                : `ソロ演習 (${qIndex + 1}/${questions.length}問)`}
          </span>
          <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24' }}>
            連続正解 {currentStreak}
          </span>
        </div>
      </div>

      {mode !== 'solo' && (
        <div className="scoreboard">
          {participants.map((p) => {
            const isBuzzing =
              (p.isHuman && phase === 'human_answering') ||
              (!p.isHuman && activeCpuId === p.id && phase === 'cpu_answering');
            return (
              <div
                key={p.id}
                className={`player-tile ${isBuzzing ? 'active-buzz' : ''} ${
                  p.eliminated ? 'eliminated' : ''
                }`}
              >
                <div className="player-row">
                  <span className="player-name" style={{ color: p.isHuman ? 'var(--primary)' : undefined }}>
                    {p.name}
                  </span>
                  <span className="player-score">{p.score}pt</span>
                </div>
                <div className="strikes-row">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <span
                      key={idx}
                      className={`strike-dot ${idx < p.wrongCount ? 'used' : ''}`}
                    >
                      ×
                    </span>
                  ))}
                  {p.eliminated && (
                    <span style={{ color: '#f87171', fontWeight: 800, marginLeft: 4 }}>
                      失格
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="card question-stage">
        <div>
          <div className="question-meta" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="badge" style={{ background: 'var(--bg-subtle)' }}>
                第{qIndex + 1}問 (#{currentQuestion.id})
              </span>
              <span className="badge" style={{ background: catMeta.badgeBg, color: catMeta.accent }}>
                {catMeta.shortName}
              </span>
              <span className="badge" style={{ background: 'var(--bg-subtle)' }}>
                {'★'.repeat(currentQuestion.difficulty)}
              </span>
              <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                {currentQuestion.sourceTag}
              </span>
            </div>
            <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent)' }}>
              {bannerText}
            </span>
          </div>

          <div className="question-text">
            {phase === 'round_end' &&
            humanBuzzIndex !== null &&
            humanBuzzIndex > 0 &&
            humanBuzzIndex < currentQuestion.question.length ? (
              <>
                {currentQuestion.question.slice(0, humanBuzzIndex)}
                <span className="slash-mark">/</span>
                {currentQuestion.question.slice(humanBuzzIndex)}
              </>
            ) : (
              displayedQuestion
            )}
          </div>
        </div>

        {firstSolverLabel && phase !== 'round_end' && (
          <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--success)' }}>
            {firstSolverLabel}
          </div>
        )}
      </div>

      {phase === 'human_answering' && (
        <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {timerRemainingMs !== null && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  marginBottom: 6,
                }}
              >
                <span>
                  {settings.inputMode === 'panel'
                    ? `${charStep + 1}文字目 選択中`
                    : '解答を入力'}
                </span>
                <span style={{ color: timerRemainingMs <= 1500 ? '#f87171' : 'var(--primary)' }}>
                  残り {(timerRemainingMs / 1000).toFixed(1)} 秒
                </span>
              </div>
              <div className="timer-bar-wrap">
                <div
                  className={`timer-bar-fill ${timerRemainingMs <= 1500 ? 'urgent' : ''}`}
                  style={{ width: `${timerRatio}%` }}
                />
              </div>
            </div>
          )}

          {settings.inputMode === 'panel' ? (
            <>
              <div className="answer-strip" aria-label="入力済み文字">
                {enteredChars.map((ch, idx) => (
                  <span key={idx} className="char-slot">
                    {ch}
                  </span>
                ))}
                <span className="char-slot cursor">？</span>
              </div>

              <div className="panel-grid">
                {(stepPanels[charStep] ?? []).map((opt, idx) => {
                  const isFlashedWrong = flashTile?.idx === idx && flashTile.kind === 'wrong';
                  return (
                    <button
                      key={`${charStep}-${opt}-${idx}`}
                      type="button"
                      className={`panel-tile ${isFlashedWrong ? 'wrong' : ''}`}
                      onClick={() => handlePanelSelect(idx)}
                      disabled={Boolean(flashTile)}
                    >
                      <span className="panel-hotkey">{idx + 1}</span>
                      {opt}
                    </button>
                  );
                })}
              </div>
              <div className="desktop-kbd-hint">
                キーボードの <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd>（または A/S/D/F）でも選択できます
              </div>
            </>
          ) : (
            <form className="typing-form" onSubmit={handleTypingSubmit}>
              <input
                ref={typingRef}
                type="text"
                className="typing-input"
                placeholder="漢字・ひらがな・カタカナ・英字で解答を入力..."
                value={typingInput}
                onChange={(e) => setTypingInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <Keyboard size={16} />
                解答する
              </button>
            </form>
          )}
        </div>
      )}

      {phase === 'cpu_answering' && (
        <div className="card" style={{ padding: 18 }}>
          <div className="answer-strip">
            {[...cpuDisplayChars].map((ch, i) => (
              <span
                key={i}
                className="char-slot"
                style={{
                  borderColor: ch === '×' ? 'var(--danger)' : 'var(--accent)',
                  color: ch === '×' ? 'var(--danger)' : 'var(--accent)',
                }}
              >
                {ch}
              </span>
            ))}
            <span className="char-slot cursor">…</span>
          </div>
        </div>
      )}

      {(phase === 'ready' || phase === 'streaming') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="buzzer-btn"
            disabled={!canHumanBuzz}
            onClick={handleHumanBuzz}
          >
            <span>
              <Zap size={24} style={{ verticalAlign: '-4px', marginRight: 6 }} />
              早押し！（PUSH）
            </span>
            <span className="buzzer-sub">
              {canHumanBuzz
                ? 'タップ または Space / Enter キーで解答権獲得'
                : actedIds.includes('human')
                  ? 'この問題は解答済みです'
                  : '待機中...'}
            </span>
          </button>

          {phase === 'streaming' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={handleSkipRound}>
                <FastForward size={15} />
                スルーして解説を見る
              </button>
            </div>
          )}
        </div>
      )}

      {phase === 'round_end' && (
        <div className="reveal-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {humanResultThisRound === 'correct' ? (
                <CheckCircle2 size={22} color="#10b981" />
              ) : humanResultThisRound === 'wrong' ? (
                <XCircle size={22} color="#ef4444" />
              ) : (
                <Sparkles size={22} color="#f59e0b" />
              )}
              <strong style={{ fontSize: '1rem' }}>
                {humanResultThisRound === 'correct'
                  ? `正解！ ${humanPointsDelta > 0 ? `+${humanPointsDelta}pt` : ''} ${
                      humanBuzzPct !== null ? `（押し位置 ${humanBuzzPct}%）` : ''
                    }`
                  : humanResultThisRound === 'wrong'
                    ? `誤答 ${humanPointsDelta < 0 ? `${humanPointsDelta}pt` : ''}`
                    : humanResultThisRound === 'cpu_took'
                      ? 'CPUが先取しました'
                      : 'スルー（誰も解答しませんでした）'}
              </strong>
            </div>

            <button
              type="button"
              className="btn"
              onClick={() => onToggleBookmark(currentQuestion.id)}
              style={{
                borderColor: isBookmarked ? '#fbbf24' : undefined,
                color: isBookmarked ? '#fbbf24' : undefined,
              }}
            >
              <Bookmark size={15} fill={isBookmarked ? '#fbbf24' : 'none'} />
              {isBookmarked ? 'ブックマーク済み' : '復習用に保存'}
            </button>
          </div>

          <div className="reveal-answer">A. {currentQuestion.answer}</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            パネル表記: <strong>{currentQuestion.panelAnswer}</strong>
            {currentQuestion.answerAliases.length > 0 &&
              ` ／ 別解: ${currentQuestion.answerAliases.join('・')}`}
          </div>
          <div style={{ fontSize: '0.93rem', lineHeight: 1.65 }}>
            {currentQuestion.explanation}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={handleNext}>
              {isMatchEnded ? '対戦結果を見る (Space / Enter)' : '次の問題へ (Space / Enter)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
