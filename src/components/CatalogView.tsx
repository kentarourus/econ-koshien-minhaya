import { useMemo, useState } from 'react';
import { Bookmark, Eye, EyeOff, Play, Search } from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../data/categories';
import { QuestionProgress, QuizQuestion } from '../types/quiz';

interface CatalogViewProps {
  questions: QuizQuestion[];
  progressById: Record<number, QuestionProgress>;
  onToggleBookmark: (id: number) => void;
  onStartCustomDrill: (filteredQuestions: QuizQuestion[]) => void;
}

type StatusFilter = 'all' | 'unseen' | 'wrong' | 'mastered' | 'bookmarked';

const PAGE_SIZE = 40;

export function CatalogView({
  questions,
  progressById,
  onToggleBookmark,
  onStartCustomDrill,
}: CatalogViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [difficulty, setDifficulty] = useState<string>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [redSheet, setRedSheet] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (category !== 'all' && q.category !== category) return false;
      if (difficulty !== 'all' && String(q.difficulty) !== difficulty) return false;
      const p = progressById[q.id];
      if (status === 'unseen' && p && p.attempts > 0) return false;
      if (status === 'wrong' && (!p || p.wrong <= p.correct)) return false;
      if (status === 'mastered' && (!p || p.correct === 0)) return false;
      if (status === 'bookmarked' && !p?.bookmarked) return false;

      if (qLower) {
        const haystack = `${q.id} ${q.question} ${q.answer} ${q.panelAnswer} ${q.explanation} ${q.sourceTag}`.toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      return true;
    });
  }, [questions, progressById, search, category, difficulty, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleReveal = (id: number) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div>
      <div className="card filters-bar">
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 11,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            className="input-control"
            style={{ width: '100%', paddingLeft: 34 }}
            placeholder="キーワード検索（問題文・答え・解説・タグ）"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <select
          className="select-control"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">全10分野 (800問)</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          className="select-control"
          value={difficulty}
          onChange={(e) => {
            setDifficulty(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">全難易度</option>
          <option value="1">★1 地方基礎</option>
          <option value="2">★2 代表標準</option>
          <option value="3">★3 全国上級</option>
        </select>

        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as StatusFilter);
            setPage(1);
          }}
        >
          <option value="all">すべての学習状態</option>
          <option value="unseen">未出題</option>
          <option value="wrong">誤答あり</option>
          <option value="mastered">正答済み</option>
          <option value="bookmarked">ブックマーク</option>
        </select>

        <button
          type="button"
          className={`btn ${redSheet ? 'btn-accent' : ''}`}
          onClick={() => {
            setRedSheet((v) => !v);
            setRevealedIds(new Set());
          }}
        >
          {redSheet ? <EyeOff size={15} /> : <Eye size={15} />}
          赤シート {redSheet ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          className="btn btn-primary"
          disabled={filtered.length === 0}
          onClick={() => onStartCustomDrill(filtered.slice(0, 20))}
        >
          <Play size={15} />
          抽出問題で早押し（{Math.min(filtered.length, 20)}問）
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
          fontSize: '0.86rem',
          color: 'var(--text-muted)',
        }}
      >
        <span>
          該当: <strong style={{ color: 'var(--text)' }}>{filtered.length}</strong> / {questions.length} 問
          （ページ {safePage} / {totalPages}）
        </span>
        {redSheet && <span>※ ぼかし部分をタップすると答えが表示されます</span>}
      </div>

      <div className="catalog-list">
        {pageItems.map((q) => {
          const cat = CATEGORY_MAP[q.category];
          const p = progressById[q.id];
          const isMasked = redSheet && !revealedIds.has(q.id);

          return (
            <div key={q.id} className="catalog-item">
              <div className="question-meta">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="badge" style={{ background: cat.badgeBg, color: cat.accent }}>
                    #{q.id} {cat.shortName}
                  </span>
                  <span className="badge" style={{ background: 'var(--bg-subtle)' }}>
                    {'★'.repeat(q.difficulty)}
                  </span>
                  <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                    {q.sourceTag}
                  </span>
                  {p && p.attempts > 0 && (
                    <span
                      className="badge"
                      style={{
                        background:
                          p.correct > 0 ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)',
                        color: p.correct > 0 ? '#34d399' : '#f87171',
                      }}
                    >
                      正{p.correct} / 誤{p.wrong}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onToggleBookmark(q.id)}
                  title="ブックマーク"
                  style={{
                    color: p?.bookmarked ? '#fbbf24' : undefined,
                    borderColor: p?.bookmarked ? '#fbbf24' : undefined,
                  }}
                >
                  <Bookmark size={15} fill={p?.bookmarked ? '#fbbf24' : 'none'} />
                </button>
              </div>

              <div style={{ fontWeight: 700, fontSize: '0.97rem' }}>{q.question}</div>

              <div
                className={redSheet ? `red-sheet-masked ${!isMasked ? 'revealed' : ''}` : ''}
                onClick={() => redSheet && toggleReveal(q.id)}
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
                  <strong style={{ color: 'var(--success)', fontSize: '1.02rem' }}>
                    A. {q.answer}
                  </strong>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    パネル: {q.panelAnswer}（{q.panelAnswer.length}文字）
                  </span>
                </div>
                <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  {q.explanation}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 8,
            marginTop: 18,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            前へ
          </button>
          <span style={{ alignSelf: 'center', fontWeight: 700, fontSize: '0.9rem' }}>
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            className="btn"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            次へ
          </button>
        </div>
      )}
    </div>
  );
}
