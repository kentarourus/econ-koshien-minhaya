import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GraduationCap,
  Lightbulb,
  Play,
  Table2,
} from 'lucide-react';
import { CATEGORY_MAP } from '../data/categories';
import { STUDY_CURRICULUM } from '../data/studyCurriculum';
import type { CategoryId, QuestionProgress, QuizQuestion } from '../types/quiz';

interface StudyGuideViewProps {
  questions: QuizQuestion[];
  progressById: Record<number, QuestionProgress>;
  onToggleBookmark: (id: number) => void;
  onStartUnitDrill: (unitQuestions: QuizQuestion[]) => void;
}

export function StudyGuideView({
  questions,
  progressById,
  onToggleBookmark,
  onStartUnitDrill,
}: StudyGuideViewProps) {
  const [selectedCat, setSelectedCat] = useState<CategoryId>('monetary_boj');
  const [redSheet, setRedSheet] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set());
  const [collapsedUnits, setCollapsedUnits] = useState<Set<string>>(new Set());

  const qById = useMemo(
    () => new Map<number, QuizQuestion>(questions.map((q) => [q.id, q])),
    [questions]
  );

  const activeChapter = useMemo(
    () =>
      STUDY_CURRICULUM.find((ch) => ch.categoryId === selectedCat) ??
      STUDY_CURRICULUM[0],
    [selectedCat]
  );

  const catMeta = CATEGORY_MAP[activeChapter.categoryId];

  const chapterQuestions = useMemo(
    () =>
      activeChapter.units.flatMap((u) =>
        u.questionIds
          .map((id) => qById.get(id))
          .filter((q): q is QuizQuestion => Boolean(q))
      ),
    [activeChapter, qById]
  );

  const unmasteredChapterQuestions = useMemo(
    () => chapterQuestions.filter((q) => (progressById[q.id]?.correct ?? 0) === 0),
    [chapterQuestions, progressById]
  );

  const toggleReveal = (id: number) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleUnitCollapse = (unitId: string) => {
    setCollapsedUnits((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="card" style={{ padding: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <GraduationCap size={20} color="var(--primary)" />
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900 }}>
              全800語 体系学習テキスト（全10章・57単元）
            </h2>
          </div>

          <button
            type="button"
            className={`btn ${redSheet ? 'btn-accent' : ''}`}
            style={{ padding: '7px 12px', fontSize: '0.82rem' }}
            onClick={() => {
              setRedSheet((v) => !v);
              setRevealedIds(new Set());
            }}
          >
            {redSheet ? <EyeOff size={15} /> : <Eye size={15} />}
            用語赤シート {redSheet ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="chapter-selector-grid">
          {STUDY_CURRICULUM.map((ch) => {
            const meta = CATEGORY_MAP[ch.categoryId];
            const isSelected = ch.categoryId === activeChapter.categoryId;
            const total = ch.units.reduce((sum, u) => sum + u.questionIds.length, 0);
            const mastered = ch.units.reduce(
              (sum, u) =>
                sum +
                u.questionIds.filter((id) => (progressById[id]?.correct ?? 0) > 0).length,
              0
            );
            const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

            return (
              <button
                key={ch.categoryId}
                type="button"
                className={`chapter-pill-btn ${isSelected ? 'active' : ''}`}
                style={{
                  borderColor: isSelected ? meta.accent : undefined,
                }}
                onClick={() => {
                  setSelectedCat(ch.categoryId);
                  setCollapsedUnits(new Set());
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, width: '100%' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: meta.accent }}>
                    第{ch.chapterNumber}章
                  </span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                    {mastered}/{total}
                  </span>
                </div>
                <div style={{ fontWeight: 800, fontSize: '0.82rem', textAlign: 'left' }}>
                  {meta.shortName}
                </div>
                <div className="progress-track" style={{ height: 5 }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${pct}%`, background: meta.accent }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <span
              className="badge"
              style={{ background: catMeta.badgeBg, color: catMeta.accent, marginBottom: 6 }}
            >
              全80語 ・ {activeChapter.units.length}単元
            </span>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.3rem', fontWeight: 900 }}>
              {activeChapter.title}
            </h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              {activeChapter.subtitle}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                onStartUnitDrill(
                  unmasteredChapterQuestions.length > 0
                    ? unmasteredChapterQuestions.slice(0, 20)
                    : chapterQuestions.slice(0, 20)
                )
              }
            >
              <Play size={15} />
              {unmasteredChapterQuestions.length > 0
                ? `この章の未習得を早押し（最大20/${unmasteredChapterQuestions.length}問）`
                : 'この章を総復習（20問）'}
            </button>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.72 }}>
          {activeChapter.overview}
        </p>

        <div className="study-flow-box">
          <div style={{ fontSize: '0.8rem', fontWeight: 800, color: catMeta.accent, marginBottom: 8 }}>
            この章の体系フロー（学ぶ順番）
          </div>
          <ol className="study-flow-list">
            {activeChapter.flowSteps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>

        {activeChapter.keyComparisons.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.9rem', fontWeight: 800 }}>
              <Table2 size={16} color={catMeta.accent} />
              重要対比・公式まとめ
            </div>
            {activeChapter.keyComparisons.map((tbl, tIdx) => (
              <div key={tIdx} className="study-table-wrap">
                <div className="study-table-title">{tbl.title}</div>
                <table className="study-table">
                  <thead>
                    <tr>
                      {tbl.headers.map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tbl.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        <div className="study-tips-box">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: '0.86rem', color: '#fbbf24', marginBottom: 6 }}>
            <Lightbulb size={16} />
            エコノミクス甲子園 攻略ポイント
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.86rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {activeChapter.examTips.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {activeChapter.units.map((unit) => {
          const unitQuestions = unit.questionIds
            .map((id) => qById.get(id))
            .filter((q): q is QuizQuestion => Boolean(q));
          const unitMastered = unitQuestions.filter(
            (q) => (progressById[q.id]?.correct ?? 0) > 0
          ).length;
          const isCollapsed = collapsedUnits.has(unit.id);

          return (
            <div key={unit.id} className="card" style={{ padding: 18 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginBottom: 8,
                }}
              >
                <div style={{ flex: '1 1 260px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: '1.03rem', fontWeight: 900 }}>
                      {unit.title}
                    </h3>
                    <span
                      className="badge"
                      style={{
                        background:
                          unitMastered === unitQuestions.length
                            ? 'rgba(16, 185, 129, 0.16)'
                            : 'var(--bg-subtle)',
                        color:
                          unitMastered === unitQuestions.length
                            ? '#34d399'
                            : 'var(--text-muted)',
                      }}
                    >
                      習得 {unitMastered}/{unitQuestions.length}語
                    </span>
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.65 }}>
                    {unit.summary}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                    onClick={() => onStartUnitDrill(unitQuestions)}
                  >
                    <Play size={14} />
                    この単元を早押し（{unitQuestions.length}問）
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => toggleUnitCollapse(unit.id)}
                    aria-label={isCollapsed ? '単元を開く' : '単元を折りたたむ'}
                  >
                    {isCollapsed ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div className="study-term-grid" style={{ marginTop: 12 }}>
                  {unitQuestions.map((q) => {
                    const p = progressById[q.id];
                    const mastered = (p?.correct ?? 0) > 0;
                    const isMasked = redSheet && !revealedIds.has(q.id);

                    return (
                      <div key={q.id} className="study-term-card">
                        <div className="question-meta">
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span className="badge" style={{ background: 'var(--bg-subtle)' }}>
                              #{q.id}
                            </span>
                            <span className="badge" style={{ background: 'var(--bg-subtle)' }}>
                              {'★'.repeat(q.difficulty)}
                            </span>
                            {mastered && (
                              <span
                                className="badge"
                                style={{ background: 'rgba(16,185,129,0.16)', color: '#34d399' }}
                              >
                                <CheckCircle2 size={12} />
                                習得済
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{
                              width: 30,
                              height: 30,
                              color: p?.bookmarked ? '#fbbf24' : undefined,
                              borderColor: p?.bookmarked ? '#fbbf24' : undefined,
                            }}
                            onClick={() => onToggleBookmark(q.id)}
                            title="ブックマーク"
                          >
                            <Bookmark size={14} fill={p?.bookmarked ? '#fbbf24' : 'none'} />
                          </button>
                        </div>

                        <div
                          className={redSheet ? `red-sheet-masked ${!isMasked ? 'revealed' : ''}` : ''}
                          onClick={() => redSheet && toggleReveal(q.id)}
                        >
                          <div style={{ fontWeight: 900, fontSize: '1.02rem', color: 'var(--primary)' }}>
                            {q.answer}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            パネル: <code>{q.panelAnswer}</code>
                            {q.answerAliases.length > 0 && ` ／ 別称: ${q.answerAliases.join('・')}`}
                          </div>
                        </div>

                        <div style={{ fontSize: '0.84rem', lineHeight: 1.6 }}>
                          {q.explanation}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px dashed var(--border)', paddingTop: 6 }}>
                          早押し問題例：{q.question}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
