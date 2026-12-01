import {
  Bot,
  Flame,
  Play,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { getQuestionProgress } from '../engine/storage';
import {
  AppPersistedState,
  CpuLevel,
  GameMode,
  InputMode,
  QuizQuestion,
  QuizSettings,
  SoloConfig,
  TextSpeed,
  TimerPreset,
} from '../types/quiz';

interface HomeViewProps {
  questions: QuizQuestion[];
  persisted: AppPersistedState;
  onUpdateSettings: (patch: Partial<QuizSettings>) => void;
  onStartMatch: (mode: GameMode, soloConfig?: SoloConfig) => void;
  onOpenSoloModal: () => void;
}

export function HomeView({
  questions,
  persisted,
  onUpdateSettings,
  onStartMatch,
  onOpenSoloModal,
}: HomeViewProps) {
  const { settings, progressById, bestStreakEver } = persisted;

  let masteredCount = 0;
  let totalAttempts = 0;
  let totalCorrect = 0;
  let wrongQueueCount = 0;

  for (const q of questions) {
    const p = getQuestionProgress(persisted, q.id);
    if (p.correct > 0) masteredCount += 1;
    totalAttempts += p.attempts;
    totalCorrect += p.correct;
    if (p.wrong > p.correct) wrongQueueCount += 1;
  }

  const accuracyPct =
    totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  return (
    <div>
      <section className="hero-banner">
        <div>
          <span className="hero-badge">
            <Sparkles size={13} />
            全800問・全問異解答保証 ／ 公式教材・時事準拠
          </span>
          <h1 className="hero-title">エコノミクス甲子園 早押し対策アリーナ</h1>
          <p className="hero-desc">
            金融知力普及協会の事前学習教材・マクロ/ミクロ・テクニカル分析・FP・最新時事まで800問を完全収録。
            「みんはや」式の4択文字パネル早押しで、知識の瞬発力と確定ポイントを鍛えよう。
          </p>
        </div>
        <div className="hero-kpis">
          <div className="kpi-box">
            <span className="kpi-num">{masteredCount}/800</span>
            <span className="kpi-label">習得問題数</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-num">{accuracyPct}%</span>
            <span className="kpi-label">通算正答率</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-num">{bestStreakEver}</span>
            <span className="kpi-label">最高連続正解</span>
          </div>
        </div>
      </section>

      <section className="mode-grid" aria-label="対戦・演習モード選択">
        <button
          type="button"
          className="mode-card"
          onClick={() => onStartMatch('cpu1v1')}
        >
          <div className="mode-card-head">
            <span
              className="mode-icon"
              style={{ background: 'linear-gradient(135deg, #0284c7, #2563eb)' }}
            >
              <Bot size={22} />
            </span>
            <span className="mode-tag">50pt先取 / 5×失格</span>
          </div>
          <h2 className="mode-title">CPU 1対1 早押しバトル</h2>
          <p className="mode-desc">
            みんはや1on1ルール準拠。正解+10pt、5回誤答でドボン。CPU誤答時のリバウンドも狙えるガチ対戦。
          </p>
        </button>

        <button
          type="button"
          className="mode-card"
          onClick={() => onStartMatch('cpu4p')}
        >
          <div className="mode-card-head">
            <span
              className="mode-icon"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #db2777)' }}
            >
              <Users size={22} />
            </span>
            <span className="mode-tag">80pt先取 / +20・+10</span>
          </div>
          <h2 className="mode-title">CPU 4人 早押しマッチ</h2>
          <p className="mode-desc">
            得意分野が異なる3人のAIライバルと対戦。1抜け+20pt・2〜3抜け+10pt、誤答-20/-10ptの本格ルール。
          </p>
        </button>

        <button
          type="button"
          className="mode-card"
          onClick={onOpenSoloModal}
        >
          <div className="mode-card-head">
            <span
              className="mode-icon"
              style={{ background: 'linear-gradient(135deg, #059669, #10b981)' }}
            >
              <SlidersHorizontal size={22} />
            </span>
            <span className="mode-tag">出題条件カスタム</span>
          </div>
          <h2 className="mode-title">ソロ早押し演習</h2>
          <p className="mode-desc">
            ジャンル複数選択・難易度・未出題/ブックマーク・問題数（10問〜エンドレス）を自由に組んで集中練習。
          </p>
        </button>

        <button
          type="button"
          className="mode-card"
          onClick={() =>
            onStartMatch('solo', {
              categories: [],
              difficulties: [],
              pool: wrongQueueCount > 0 ? 'wrong' : 'unseen',
              questionCount: 20,
            })
          }
        >
          <div className="mode-card-head">
            <span
              className="mode-icon"
              style={{ background: 'linear-gradient(135deg, #ea580c, #f59e0b)' }}
            >
              <Flame size={22} />
            </span>
            <span className="mode-tag">
              {wrongQueueCount > 0 ? `要復習 ${wrongQueueCount}問` : '未出題優先 20問'}
            </span>
          </div>
          <h2 className="mode-title">
            {wrongQueueCount > 0 ? '苦手問題 集中リベンジ' : '未出題20問 クイック演習'}
          </h2>
          <p className="mode-desc">
            {wrongQueueCount > 0
              ? '過去に間違えた問題を優先出題して弱点をゼロにします。'
              : 'まだ解いていない問題から20問をピックアップしてすぐ開始します。'}
          </p>
        </button>
      </section>

      <section className="card settings-bar" aria-label="クイック設定">
        <div className="setting-group">
          <label>解答方式</label>
          <div className="pill-row">
            {(
              [
                ['panel', '4択文字パネル'],
                ['typing', 'タイピング入力'],
              ] as [InputMode, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`chip ${settings.inputMode === val ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ inputMode: val })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-group">
          <label>文字送り速度</label>
          <div className="pill-row">
            {(
              [
                ['slow', '遅い'],
                ['normal', '普通'],
                ['fast', '速い'],
                ['turbo', '超速'],
              ] as [TextSpeed, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`chip ${settings.textSpeed === val ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ textSpeed: val })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-group">
          <label>文字パネル制限時間</label>
          <div className="pill-row">
            {(
              [
                ['minhaya', '公式(5s/3s)'],
                ['relaxed', '練習(10s/6s)'],
                ['unlimited', '無制限'],
              ] as [TimerPreset, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`chip ${settings.timerPreset === val ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ timerPreset: val })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-group">
          <label>CPUの強さ</label>
          <div className="pill-row">
            {(
              [
                ['local', '地区'],
                ['prefecture', '代表'],
                ['national', '全国'],
                ['ieo', 'IEO'],
              ] as [CpuLevel, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`chip ${settings.cpuLevel === val ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ cpuLevel: val })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="section-heading">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={18} color="#f59e0b" />
            分野別クイックスタート（各80問・全10分野）
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            クリックでその分野20問の早押し演習を開始
          </span>
        </div>

        <div className="cat-grid">
          {CATEGORIES.map((cat) => {
            const catQs = questions.filter((q) => q.category === cat.id);
            const mastered = catQs.filter((q) => (progressById[q.id]?.correct ?? 0) > 0).length;
            const pct = catQs.length > 0 ? Math.round((mastered / catQs.length) * 100) : 0;

            return (
              <button
                key={cat.id}
                type="button"
                className="cat-card"
                onClick={() =>
                  onStartMatch('solo', {
                    categories: [cat.id],
                    difficulties: [],
                    pool: 'all',
                    questionCount: 20,
                  })
                }
              >
                <div className="cat-top">
                  <span
                    className="cat-pill"
                    style={{ background: cat.badgeBg, color: cat.accent }}
                  >
                    {mastered}/{catQs.length} 習得
                  </span>
                  <Play size={14} color={cat.accent} />
                </div>
                <div className="cat-name">{cat.name}</div>
                <div className="cat-desc">{cat.description}</div>
                <div className="progress-track" style={{ marginTop: 4 }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${pct}%`, background: cat.accent }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
