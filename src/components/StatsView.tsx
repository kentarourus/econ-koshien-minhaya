import { useMemo, useRef, useState } from 'react';
import {
  Download,
  KeyRound,
  LogOut,
  Play,
  RefreshCw,
  Smartphone,
  Trash2,
  Trophy,
  Upload,
  UserX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { normalizePinInput } from '../engine/auth';
import { getAppVersion, isIosSafari, isRunningStandalone } from '../engine/pwa';
import { getQuestionProgress, loadState } from '../engine/storage';
import type {
  AppPersistedState,
  CategoryId,
  PoolFilter,
  QuizQuestion,
  UserAccount,
} from '../types/quiz';

interface StatsViewProps {
  account: UserAccount;
  accounts: UserAccount[];
  questions: QuizQuestion[];
  persisted: AppPersistedState;
  onStartCategoryDrill: (catId: CategoryId) => void;
  onStartPoolDrill: (pool: PoolFilter) => void;
  onImportJson: (jsonText: string) => boolean;
  onResetAll: () => void;
  onLogout: () => void;
  onChangePin: (currentPin: string, newPin: string) => Promise<string | null>;
  onDeleteAccount: (pin: string) => Promise<string | null>;
  isOnline: boolean;
  offlineReady: boolean;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onForceUpdate: () => void;
}

export function StatsView({
  account,
  accounts,
  questions,
  persisted,
  onStartCategoryDrill,
  onStartPoolDrill,
  onImportJson,
  onResetAll,
  onLogout,
  onChangePin,
  onDeleteAccount,
  isOnline,
  offlineReady,
  canInstallPwa,
  onInstallPwa,
  onForceUpdate,
}: StatsViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pinMsg, setPinMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [delPin, setDelPin] = useState('');
  const [showDeleteForm, setShowDeleteForm] = useState(false);

  const sanitizePin = (raw: string) =>
    normalizePinInput(raw)
      .replace(/[^0-9]/g, '')
      .slice(0, 4);

  let mastered = 0;
  let seen = 0;
  let attempts = 0;
  let correct = 0;
  let buzzSum = 0;
  let buzzCount = 0;
  let bookmarked = 0;
  let wrongCount = 0;

  for (const q of questions) {
    const p = getQuestionProgress(persisted, q.id);
    if (p.attempts > 0) seen += 1;
    if (p.correct > 0) mastered += 1;
    if (p.wrong > p.correct) wrongCount += 1;
    if (p.bookmarked) bookmarked += 1;
    attempts += p.attempts;
    correct += p.correct;
    if (p.bestBuzzPct !== null) {
      buzzSum += p.bestBuzzPct;
      buzzCount += 1;
    }
  }

  const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
  const avgBestBuzz = buzzCount > 0 ? Math.round(buzzSum / buzzCount) : null;

  const deviceRanking = useMemo(() => {
    if (accounts.length <= 1) return [];
    return accounts
      .map((acc) => {
        const st = acc.id === account.id ? persisted : loadState(acc.id);
        let accMastered = 0;
        let accAttempts = 0;
        let accCorrect = 0;
        for (const q of questions) {
          const pr = st.progressById[q.id];
          if (pr) {
            if (pr.correct > 0) accMastered += 1;
            accAttempts += pr.attempts;
            accCorrect += pr.correct;
          }
        }
        return {
          account: acc,
          mastered: accMastered,
          accuracy: accAttempts > 0 ? Math.round((accCorrect / accAttempts) * 100) : 0,
          bestStreak: st.bestStreakEver,
        };
      })
      .sort((a, b) => b.mastered - a.mastered || b.bestStreak - a.bestStreak);
  }, [account.id, accounts, persisted, questions]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(persisted, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `econ-koshien-${account.name}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('学習データをエクスポートしました。');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = onImportJson(text);
    setNotice(ok ? '学習データをインポートしました。' : 'JSONの形式が不正でした。');
    e.target.value = '';
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    const err = await onChangePin(curPin, newPin);
    if (err) {
      setPinMsg({ kind: 'err', text: err });
    } else {
      setPinMsg({ kind: 'ok', text: '4桁のPINコードを変更しました。' });
      setCurPin('');
      setNewPin('');
    }
  };

  const handleDeleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    const err = await onDeleteAccount(delPin);
    if (err) {
      setPinMsg({ kind: 'err', text: err });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="hero-kpis">
        <div className="kpi-box" style={{ flex: '1 1 150px' }}>
          <span className="kpi-num">
            {mastered} / {questions.length}
          </span>
          <span className="kpi-label">習得済み問題数（未挑戦 {questions.length - seen}問）</span>
        </div>
        <div className="kpi-box" style={{ flex: '1 1 150px' }}>
          <span className="kpi-num">{accuracy}%</span>
          <span className="kpi-label">通算正答率（{correct}/{attempts}）</span>
        </div>
        <div className="kpi-box" style={{ flex: '1 1 150px' }}>
          <span className="kpi-num">{avgBestBuzz !== null ? `${avgBestBuzz}%` : '--'}</span>
          <span className="kpi-label">平均最速押し位置</span>
        </div>
        <div className="kpi-box" style={{ flex: '1 1 150px' }}>
          <span className="kpi-num">{persisted.bestStreakEver}</span>
          <span className="kpi-label">歴代最高連続正解</span>
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="section-heading">
          <span>分野別マスター進捗（全10分野 × 80問）</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {wrongCount > 0 && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => onStartPoolDrill('wrong')}
              >
                誤答リベンジ（{wrongCount}問）
              </button>
            )}
            {bookmarked > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => onStartPoolDrill('bookmarked')}
              >
                ブックマーク演習（{bookmarked}問）
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {CATEGORIES.map((cat) => {
            const catQs = questions.filter((q) => q.category === cat.id);
            let catMastered = 0;
            let catAttempts = 0;
            let catCorrect = 0;
            for (const q of catQs) {
              const p = getQuestionProgress(persisted, q.id);
              if (p.correct > 0) catMastered += 1;
              catAttempts += p.attempts;
              catCorrect += p.correct;
            }
            const pct = Math.round((catMastered / catQs.length) * 100);
            const catAcc = catAttempts > 0 ? Math.round((catCorrect / catAttempts) * 100) : null;

            return (
              <div
                key={cat.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(180px, 260px) 1fr auto',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{cat.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    習得 {catMastered}/{catQs.length} ({pct}%)
                    {catAcc !== null ? ` ・ 正答率 ${catAcc}%` : ''}
                  </div>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${pct}%`, background: cat.accent }}
                  />
                </div>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={() => onStartCategoryDrill(cat.id)}
                >
                  <Play size={13} />
                  特訓
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {deviceRanking.length > 1 && (
        <div className="card" style={{ padding: 18 }}>
          <h3
            style={{
              margin: '0 0 12px',
              fontSize: '1.02rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Trophy size={17} color="#f59e0b" />
            この端末の登録アカウントランキング
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {deviceRanking.map((row, idx) => (
              <div
                key={row.account.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  border:
                    row.account.id === account.id
                      ? '1px solid var(--primary)'
                      : '1px solid var(--border)',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 800 }}>
                  <span style={{ color: 'var(--accent)', minWidth: 24 }}>#{idx + 1}</span>
                  <span className="avatar-dot" style={{ background: row.account.avatarColor }}>
                    {row.account.name.slice(0, 1)}
                  </span>
                  <span>
                    {row.account.name}
                    {row.account.id === account.id ? '（ログイン中）' : ''}
                  </span>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  習得 <strong style={{ color: 'var(--text)' }}>{row.mastered}/800</strong> ・ 正答率{' '}
                  {row.accuracy}% ・ 最高連勝 {row.bestStreak}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {persisted.matchHistory.length > 0 && (
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1.02rem', fontWeight: 800 }}>
            最近のプレイ履歴
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {persisted.matchHistory.slice(0, 10).map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  fontSize: '0.85rem',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontWeight: 800 }}>
                  {m.mode === 'cpu1v1'
                    ? 'CPU 1対1'
                    : m.mode === 'cpu4p'
                      ? 'CPU 4人マッチ'
                      : 'ソロ演習'}
                  {m.won === true ? '（勝利）' : m.won === false ? '（敗北）' : ''}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {m.humanScore}pt ・ 正解 {m.correctCount}/{m.totalQuestions}
                  {m.avgBuzzPct !== null ? ` ・ 押し${m.avgBuzzPct}%` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="avatar-dot"
              style={{ background: account.avatarColor, width: 34, height: 34, fontSize: '0.95rem' }}
            >
              {account.name.slice(0, 1)}
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800 }}>
                アカウント管理：{account.name}
              </h3>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                登録日: {new Date(account.createdAt).toLocaleDateString('ja-JP')}
              </span>
            </div>
          </div>

          <button type="button" className="btn" onClick={onLogout}>
            <LogOut size={15} />
            ログアウト / アカウント切替
          </button>
        </div>

        <form
          onSubmit={handlePinSubmit}
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            className="input-control"
            style={{ width: 150 }}
            placeholder="現在の4桁PIN"
            value={curPin}
            onChange={(e) => setCurPin(sanitizePin(e.target.value))}
            required
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            className="input-control"
            style={{ width: 150 }}
            placeholder="新しい4桁PIN"
            value={newPin}
            onChange={(e) => setNewPin(sanitizePin(e.target.value))}
            required
          />
          <button type="submit" className="btn">
            <KeyRound size={15} />
            PINコードを変更
          </button>
        </form>

        {pinMsg && (
          <div className={pinMsg.kind === 'ok' ? 'auth-success' : 'auth-error'}>
            {pinMsg.text}
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <h4 style={{ margin: '0 0 10px', fontSize: '0.92rem', fontWeight: 800 }}>
            データ管理（バックアップ・復元・削除）
          </h4>
          {notice && (
            <div style={{ marginBottom: 10, color: 'var(--primary)', fontWeight: 700, fontSize: '0.88rem' }}>
              {notice}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={handleExport}>
              <Download size={15} />
              学習データを書き出す (JSON)
            </button>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              <Upload size={15} />
              バックアップから復元
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm('このアカウントの学習記録・ブックマークをすべてリセットしますか？')) {
                  onResetAll();
                  setNotice('学習記録をリセットしました。');
                }
              }}
            >
              <Trash2 size={15} />
              記録をリセット
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setShowDeleteForm((v) => !v)}
            >
              <UserX size={15} />
              アカウント削除
            </button>
          </div>

          {showDeleteForm && (
            <form
              onSubmit={handleDeleteSubmit}
              style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}
            >
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                className="input-control"
                style={{ width: 170 }}
                placeholder="削除確認：4桁PIN"
                value={delPin}
                onChange={(e) => setDelPin(sanitizePin(e.target.value))}
                required
              />
              <button type="submit" className="btn btn-danger">
                このアカウントを完全に削除する
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Smartphone size={17} color="var(--primary)" />
            PWA・オフライン・アップデート管理
          </h3>
          <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
            ビルド v{getAppVersion()}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <span
            className="badge"
            style={{
              background: isOnline ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.18)',
              color: isOnline ? '#34d399' : '#fbbf24',
            }}
          >
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            {isOnline ? 'オンライン接続中' : 'オフライン動作中（全800問利用可能）'}
          </span>
          <span
            className="badge"
            style={{
              background: offlineReady ? 'rgba(56, 189, 248, 0.16)' : 'var(--bg-subtle)',
              color: offlineReady ? 'var(--primary)' : 'var(--text-muted)',
            }}
          >
            {offlineReady ? 'オフラインキャッシュ保存済み' : 'キャッシュ準備中'}
          </span>
          {isRunningStandalone() && (
            <span className="badge" style={{ background: 'rgba(129, 140, 248, 0.18)', color: '#818cf8' }}>
              PWAアプリモード起動中
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {canInstallPwa && (
            <button type="button" className="btn btn-primary" onClick={onInstallPwa}>
              <Download size={15} />
              ホーム画面にアプリをインストール
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={!isOnline}
            onClick={onForceUpdate}
          >
            <RefreshCw size={15} />
            キャッシュ削除して最新版へ強制アップデート
          </button>
        </div>

        {!isRunningStandalone() && !canInstallPwa && isIosSafari() && (
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            ※ iPhone / iPad では Safari 下部の「共有」ボタン →「ホーム画面に追加」からオフライン対応アプリとしてインストールできます。
          </div>
        )}
      </div>
    </div>
  );
}
