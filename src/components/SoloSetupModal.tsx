import { useState } from 'react';
import { Play, X } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import {
  CategoryId,
  Difficulty,
  PoolFilter,
  QuizSettings,
  SoloConfig,
  TextSpeed,
  TimerPreset,
} from '../types/quiz';

interface SoloSetupModalProps {
  open: boolean;
  initialConfig: SoloConfig;
  settings: QuizSettings;
  countMatchingQuestions: (cfg: SoloConfig) => number;
  onUpdateSettings: (patch: Partial<QuizSettings>) => void;
  onClose: () => void;
  onStart: (cfg: SoloConfig) => void;
}

export function SoloSetupModal({
  open,
  initialConfig,
  settings,
  countMatchingQuestions,
  onUpdateSettings,
  onClose,
  onStart,
}: SoloSetupModalProps) {
  const [cfg, setCfg] = useState<SoloConfig>(initialConfig);

  if (!open) return null;

  const matchedCount = countMatchingQuestions(cfg);

  const toggleCategory = (catId: CategoryId) => {
    setCfg((prev) => {
      const exists = prev.categories.includes(catId);
      const next = exists
        ? prev.categories.filter((c) => c !== catId)
        : [...prev.categories, catId];
      return { ...prev, categories: next };
    });
  };

  const toggleDifficulty = (d: Difficulty) => {
    setCfg((prev) => {
      const exists = prev.difficulties.includes(d);
      const next = exists
        ? prev.difficulties.filter((x) => x !== d)
        : [...prev.difficulties, d];
      return { ...prev, difficulties: next };
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="ソロ演習設定">
      <div className="modal-panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 900 }}>
            ソロ早押し演習 カスタム設定
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: '0.85rem', fontWeight: 800 }}>
                出題分野（未選択＝全10分野）
              </span>
              <button
                type="button"
                className="chip"
                onClick={() => setCfg((prev) => ({ ...prev, categories: [] }))}
              >
                全分野にする
              </button>
            </div>
            <div className="pill-row">
              {CATEGORIES.map((cat) => {
                const active = cfg.categories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`chip ${active ? 'active' : ''}`}
                    onClick={() => toggleCategory(cat.id)}
                  >
                    {cat.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 800, marginBottom: 8 }}>
              難易度（未選択＝全難易度）
            </span>
            <div className="pill-row">
              {(
                [
                  [1, '★1 地方大会基礎'],
                  [2, '★2 代表選考標準'],
                  [3, '★3 全国大会上級'],
                ] as [Difficulty, string][]
              ).map(([d, label]) => (
                <button
                  key={d}
                  type="button"
                  className={`chip ${cfg.difficulties.includes(d) ? 'active' : ''}`}
                  onClick={() => toggleDifficulty(d)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 800, marginBottom: 8 }}>
              出題フィルター
            </span>
            <div className="pill-row">
              {(
                [
                  ['all', 'すべて'],
                  ['unseen', '未出題のみ'],
                  ['wrong', '誤答・苦手のみ'],
                  ['bookmarked', 'ブックマークのみ'],
                ] as [PoolFilter, string][]
              ).map(([pool, label]) => (
                <button
                  key={pool}
                  type="button"
                  className={`chip ${cfg.pool === pool ? 'active' : ''}`}
                  onClick={() => setCfg((prev) => ({ ...prev, pool }))}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div>
              <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 800, marginBottom: 8 }}>
                問題数
              </span>
              <div className="pill-row">
                {[
                  [10, '10問'],
                  [20, '20問'],
                  [50, '50問'],
                  [0, 'エンドレス'],
                ].map(([cnt, label]) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`chip ${cfg.questionCount === cnt ? 'active' : ''}`}
                    onClick={() => setCfg((prev) => ({ ...prev, questionCount: Number(cnt) }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 800, marginBottom: 8 }}>
                文字送り・制限時間
              </span>
              <div className="pill-row">
                {(
                  [
                    ['normal', '標準速度'],
                    ['fast', '速い'],
                    ['turbo', '超速'],
                  ] as [TextSpeed, string][]
                ).map(([s, label]) => (
                  <button
                    key={s}
                    type="button"
                    className={`chip ${settings.textSpeed === s ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ textSpeed: s })}
                  >
                    {label}
                  </button>
                ))}
                {(
                  [
                    ['minhaya', '5s/3s'],
                    ['relaxed', '10s/6s'],
                    ['unlimited', '無制限'],
                  ] as [TimerPreset, string][]
                ).map(([t, label]) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip ${settings.timerPreset === t ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ timerPreset: t })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '0.88rem', fontWeight: 700, color: matchedCount > 0 ? 'var(--primary)' : 'var(--danger)' }}>
              該当問題数: {matchedCount} 問
            </span>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn" onClick={onClose}>
                キャンセル
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={matchedCount === 0}
                onClick={() => onStart(cfg)}
              >
                <Play size={16} />
                演習スタート
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
