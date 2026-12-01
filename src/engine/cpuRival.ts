import type { CategoryId, CpuLevel, GameMode, MatchParticipant, QuizQuestion } from '../types/quiz';

interface CpuProfileTemplate {
  id: string;
  name: string;
  avatarColor: string;
  strengths: CategoryId[];
}

const CPU_ROSTER: CpuProfileTemplate[] = [
  {
    id: 'cpu-akira',
    name: 'アキラ（金融政策推し）',
    avatarColor: '#38bdf8',
    strengths: ['monetary_boj', 'macro_indicators', 'tax_fiscal'],
  },
  {
    id: 'cpu-misaki',
    name: 'ミサキ（FP・家計推し）',
    avatarColor: '#fb7185',
    strengths: ['personal_insurance', 'consumer_law_labor', 'banking_cashless'],
  },
  {
    id: 'cpu-sota',
    name: 'ソウタ（投資・財務推し）',
    avatarColor: '#34d399',
    strengths: ['stocks_securities', 'technical_corporate', 'micro_theory'],
  },
];

interface LevelParams {
  buzzRatioBase: number; // fraction of question revealed before CPU buzzes
  accuracy: number;
  label: string;
}

export const CPU_LEVEL_CONFIG: Record<CpuLevel, LevelParams> = {
  local: {
    buzzRatioBase: 0.78,
    accuracy: 0.62,
    label: '地区大会レベル',
  },
  prefecture: {
    buzzRatioBase: 0.64,
    accuracy: 0.76,
    label: '代表選考レベル',
  },
  national: {
    buzzRatioBase: 0.5,
    accuracy: 0.87,
    label: '全国大会レベル',
  },
  ieo: {
    buzzRatioBase: 0.37,
    accuracy: 0.94,
    label: 'IEO代表レベル',
  },
};

export function createParticipants(
  mode: GameMode,
  cpuLevel: CpuLevel,
  humanName = 'あなた'
): MatchParticipant[] {
  const human: MatchParticipant = {
    id: 'human',
    name: humanName.trim() || 'あなた',
    isHuman: true,
    avatarColor: '#f59e0b',
    score: 0,
    wrongCount: 0,
    eliminated: false,
    correctCount: 0,
    buzzPositionRatio: 0,
    accuracy: 1,
    strengths: [],
  };

  if (mode === 'solo') {
    return [human];
  }

  const levelCfg = CPU_LEVEL_CONFIG[cpuLevel];
  const count = mode === 'cpu1v1' ? 1 : 3;
  const cpus: MatchParticipant[] = CPU_ROSTER.slice(0, count).map((tpl, idx) => ({
    id: tpl.id,
    name: tpl.name,
    isHuman: false,
    avatarColor: tpl.avatarColor,
    score: 0,
    wrongCount: 0,
    eliminated: false,
    correctCount: 0,
    buzzPositionRatio: Math.max(0.25, Math.min(0.92, levelCfg.buzzRatioBase + (idx - 1) * 0.05)),
    accuracy: Math.max(0.45, Math.min(0.96, levelCfg.accuracy - idx * 0.03)),
    strengths: tpl.strengths,
  }));

  return [human, ...cpus];
}

export interface PlannedCpuBuzz {
  participantId: string;
  buzzCharIndex: number;
  willBeCorrect: boolean;
}

export function planCpuBuzz(
  question: QuizQuestion,
  participants: MatchParticipant[],
  excludedIds: Set<string>,
  minCharIndex: number,
  rng: () => number = Math.random
): PlannedCpuBuzz | null {
  const candidates = participants.filter(
    (p) => !p.isHuman && !p.eliminated && !excludedIds.has(p.id)
  );
  if (candidates.length === 0) return null;

  const qLen = question.question.length;
  let earliest: PlannedCpuBuzz | null = null;

  for (const cpu of candidates) {
    const isStrength = cpu.strengths.includes(question.category);
    const diffPenalty = (question.difficulty - 1) * 0.08;
    const strengthBonus = isStrength ? -0.1 : 0.02;
    const jitter = (rng() - 0.5) * 0.16;

    const targetRatio = Math.max(
      0.22,
      Math.min(0.96, cpu.buzzPositionRatio + diffPenalty + strengthBonus + jitter)
    );
    const buzzCharIndex = Math.max(
      minCharIndex + 2,
      Math.min(qLen, Math.round(qLen * targetRatio))
    );

    const accModifier = (isStrength ? 0.06 : -0.02) - (question.difficulty - 1) * 0.06;
    const effectiveAcc = Math.max(0.35, Math.min(0.97, cpu.accuracy + accModifier));
    const willBeCorrect = rng() < effectiveAcc;

    if (!earliest || buzzCharIndex < earliest.buzzCharIndex) {
      earliest = {
        participantId: cpu.id,
        buzzCharIndex,
        willBeCorrect,
      };
    }
  }

  return earliest;
}

export interface ScoreOutcome {
  pointsDelta: number;
  eliminatedNow: boolean;
  matchWonById: string | null;
}

/**
 * Applies Minhaya authentic scoring rules:
 * - cpu1v1: 50pt target, +10 correct, 0pt wrong (5 wrongs = disqualified / opponent wins)
 * - cpu4p: 80pt target, 1st correct +20pt, 2nd/3rd correct +10pt; 1st wrong -20pt, 2nd+ wrong -10pt, 5 wrongs = disqualified
 * - solo: +10pt correct, 0pt wrong (no elimination)
 */
export function applyMinhayaScore(
  mode: GameMode,
  participants: MatchParticipant[],
  actorId: string,
  isCorrect: boolean,
  isFirstSolverOrFirstError: boolean
): ScoreOutcome {
  const actor = participants.find((p) => p.id === actorId);
  if (!actor) {
    return { pointsDelta: 0, eliminatedNow: false, matchWonById: null };
  }

  let pointsDelta = 0;
  let eliminatedNow = false;

  if (mode === 'solo') {
    if (isCorrect) {
      pointsDelta = 10;
      actor.score += 10;
      actor.correctCount += 1;
    } else {
      actor.wrongCount += 1;
    }
    return { pointsDelta, eliminatedNow: false, matchWonById: null };
  }

  if (mode === 'cpu1v1') {
    if (isCorrect) {
      pointsDelta = 10;
      actor.score += 10;
      actor.correctCount += 1;
      if (actor.score >= 50) {
        return { pointsDelta, eliminatedNow: false, matchWonById: actor.id };
      }
    } else {
      actor.wrongCount += 1;
      if (actor.wrongCount >= 5) {
        actor.eliminated = true;
        eliminatedNow = true;
        const survivor = participants.find((p) => !p.eliminated);
        return {
          pointsDelta: 0,
          eliminatedNow: true,
          matchWonById: survivor ? survivor.id : null,
        };
      }
    }
    return { pointsDelta, eliminatedNow, matchWonById: null };
  }

  // cpu4p: 80pt target
  if (isCorrect) {
    pointsDelta = isFirstSolverOrFirstError ? 20 : 10;
    actor.score += pointsDelta;
    actor.correctCount += 1;
    if (actor.score >= 80) {
      return { pointsDelta, eliminatedNow: false, matchWonById: actor.id };
    }
  } else {
    pointsDelta = isFirstSolverOrFirstError ? -20 : -10;
    actor.score += pointsDelta;
    actor.wrongCount += 1;
    if (actor.wrongCount >= 5) {
      actor.eliminated = true;
      eliminatedNow = true;
      const alive = participants.filter((p) => !p.eliminated);
      if (alive.length === 1) {
        return { pointsDelta, eliminatedNow: true, matchWonById: alive[0].id };
      }
    }
  }

  return { pointsDelta, eliminatedNow, matchWonById: null };
}
