import { Bookmark, Home, RotateCcw, Trophy } from 'lucide-react';
import { CATEGORY_MAP } from '../data/categories';
import {
  GameMode,
  MatchParticipant,
  QuestionProgress,
  QuizQuestion,
  RoundHistoryItem,
} from '../types/quiz';

interface MatchSummaryProps {
  mode: GameMode;
  participants: MatchParticipant[];
  history: RoundHistoryItem[];
  bestStreak: number;
  progressById: Record<number, QuestionProgress>;
  onToggleBookmark: (id: number) => void;
  onRetryWrong: (wrongQuestions: QuizQuestion[]) => void;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

function renderQuestionWithSlash(text: string, buzzIndex: number | null) {
  if (buzzIndex === null || buzzIndex <= 0 || buzzIndex >= text.length) {
    return text;
  }
  return (
    <>
      {text.slice(0, buzzIndex)}
      <span className="slash-mark" title="押しポイント">
        /
      </span>
      {text.slice(buzzIndex)}
    </>
  );
}

export function MatchSummary({
  mode,
  participants,
  history,
  bestStreak,
  progressById,
  onToggleBookmark,
  onRetryWrong,
  onPlayAgain,
  onBackHome,
}: MatchSummaryProps) {
  const sorted = [...participants].sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    return b.score - a.score;
  });
  const human = participants.find((p) => p.isHuman);
  const humanRank = sorted.findIndex((p) => p.isHuman) + 1;
  const humanCorrect = history.filter((h) => h.humanResult === 'correct').length;
  const humanAttempted = history.filter(
    (h) => h.humanResult === 'correct' || h.humanResult === 'wrong'
  ).length;
  const accuracy =
    humanAttempted > 0 ? Math.round((humanCorrect / humanAttempted) * 100) : 0;

  const buzzRatios = history
    .filter((h) => h.humanResult === 'correct' && h.buzzPct !== null)
    .map((h) => h.buzzPct as number);
  const avgBuzzPct =
    buzzRatios.length > 0
      ? Math.round(buzzRatios.reduce((a, b) => a + b, 0) / buzzRatios.length)
      : null;

  const wrongQuestions = history
    .filter((h) => h.humanResult === 'wrong' || h.humanResult === 'cpu_took')
    .map((h) => h.question);

  return (
    <div className="arena-wrap">
      <div className="card" style={{ padding: 24, textAlign: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 14px',
            borderRadius: 999,
            background:
              mode === 'solo' || humanRank === 1
                ? 'rgba(16, 185, 129, 0.16)'
                : 'rgba(245, 158, 11, 0.16)',
            color: mode === 'solo' || humanRank === 1 ? '#34d399' : '#fbbf24',
            fontWeight: 800,
            fontSize: '0.86rem',
            marginBottom: 10,
          }}
        >
          <Trophy size={16} />
          {mode === 'solo'
            ? 'ソロ演習完了！'
            : humanRank === 1
              ? 'WIN! 対戦勝利！'
              : `第${humanRank}位でフィニッシュ`}
        </div>

        <h2 style={{ margin: '0 0 16px', fontSize: '1.5rem', fontWeight: 900 }}>
          {mode === 'solo'
            ? `${history.length}問中 ${humanCorrect}問正解`
            : `${human?.score ?? 0} pt（順位 ${humanRank}/${participants.length}）`}
        </h2>

        <div className="hero-kpis" style={{ justifyContent: 'center', marginBottom: 18 }}>
          <div className="kpi-box">
            <span className="kpi-num">{accuracy}%</span>
            <span className="kpi-label">解答正答率</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-num">{avgBuzzPct !== null ? `${avgBuzzPct}%` : '--'}</span>
            <span className="kpi-label">平均押し位置</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-num">{bestStreak}</span>
            <span className="kpi-label">セッション最高連勝</span>
          </div>
        </div>

        {mode !== 'solo' && (
          <div className="scoreboard" style={{ marginBottom: 18, textAlign: 'left' }}>
            {sorted.map((p, idx) => (
              <div
                key={p.id}
                className={`player-tile ${p.eliminated ? 'eliminated' : ''}`}
                style={{
                  borderColor: p.isHuman ? 'var(--primary)' : undefined,
                }}
              >
                <div className="player-row">
                  <span className="player-name">
                    #{idx + 1} {p.name}
                  </span>
                  <span className="player-score">{p.score}pt</span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  正解 {p.correctCount} / 誤答 {p.wrongCount}
                  {p.eliminated ? '（失格）' : ''}
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={onPlayAgain}>
            <RotateCcw size={16} />
            同じルールでもう一度
          </button>
          {wrongQuestions.length > 0 && (
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => onRetryWrong(wrongQuestions)}
            >
              取れなかった問題だけ復習（{wrongQuestions.length}問）
            </button>
          )}
          <button type="button" className="btn" onClick={onBackHome}>
            <Home size={16} />
            ホームへ戻る
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1.05rem', fontWeight: 800 }}>
          出題振り返り（スラッシュ / は早押しポイント）
        </h3>
        <div className="catalog-list">
          {history.map((item, idx) => {
            const cat = CATEGORY_MAP[item.question.category];
            const bookmarked = progressById[item.question.id]?.bookmarked ?? false;
            const statusLabel =
              item.humanResult === 'correct'
                ? '正解'
                : item.humanResult === 'wrong'
                  ? '誤答'
                  : item.humanResult === 'cpu_took'
                    ? 'CPU先取'
                    : 'スルー';
            const statusColor =
              item.humanResult === 'correct'
                ? '#34d399'
                : item.humanResult === 'wrong'
                  ? '#f87171'
                  : '#94a3b8';

            return (
              <div key={`${item.question.id}-${idx}`} className="catalog-item">
                <div className="question-meta">
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="badge" style={{ background: cat.badgeBg, color: cat.accent }}>
                      #{item.question.id} {cat.shortName}
                    </span>
                    <span
                      className="badge"
                      style={{ background: 'rgba(148,163,184,0.14)', color: statusColor }}
                    >
                      {statusLabel}
                      {item.buzzPct !== null ? ` (${item.buzzPct}%)` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onToggleBookmark(item.question.id)}
                    title="ブックマーク切替"
                    style={{
                      color: bookmarked ? '#fbbf24' : undefined,
                      borderColor: bookmarked ? '#fbbf24' : undefined,
                    }}
                  >
                    <Bookmark size={15} fill={bookmarked ? '#fbbf24' : 'none'} />
                  </button>
                </div>

                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                  {renderQuestionWithSlash(item.question.question, item.buzzIndex)}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 900, color: 'var(--success)' }}>
                    A. {item.question.answer}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    （パネル表記: {item.question.panelAnswer}）
                  </span>
                </div>

                <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                  {item.question.explanation}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
