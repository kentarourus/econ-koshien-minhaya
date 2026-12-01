import { useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
  Zap,
} from 'lucide-react';
import type { UserAccount } from '../types/quiz';
import { normalizePinInput } from '../engine/auth';

interface AuthGateProps {
  accounts: UserAccount[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogin: (name: string, pin: string) => Promise<string | null>;
  onRegister: (name: string, pin: string) => Promise<string | null>;
}

export function AuthGate({
  accounts,
  theme,
  onToggleTheme,
  onLogin,
  onRegister,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>(
    accounts.length > 0 ? 'login' : 'register'
  );
  const [name, setName] = useState(accounts.length === 1 ? accounts[0].name : '');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pinInputRef = useRef<HTMLInputElement | null>(null);

  const sanitizePin = (raw: string) =>
    normalizePinInput(raw)
      .replace(/[^0-9]/g, '')
      .slice(0, 4);

  const handleSelectSavedAccount = (account: UserAccount) => {
    setMode('login');
    setName(account.name);
    setPin('');
    setError(null);
    window.setTimeout(() => pinInputRef.current?.focus(), 20);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && pin !== confirmPin) {
      setError('確認用の4桁PINコードが一致しません。');
      return;
    }

    setSubmitting(true);
    try {
      const errMsg =
        mode === 'register'
          ? await onRegister(name, pin)
          : await onLogin(name, pin);
      if (errMsg) {
        setError(errMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-topbar">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'ライトモードへ' : 'ダークモードへ'}
          aria-label="テーマ切替"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>

      <div className="auth-card card">
        <div className="auth-hero">
          <div className="brand-mark" style={{ width: 48, height: 48, borderRadius: 14 }}>
            <Zap size={25} />
          </div>
          <h1 className="auth-title">エコノミクス甲子園 800問アリーナ</h1>
          <p className="auth-sub">
            みんはや式4択文字パネル早押し対策 ／ 名前と4桁PINコードですぐに学習開始
          </p>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
              setPin('');
              setConfirmPin('');
            }}
          >
            <LogIn size={15} />
            ログイン
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
              setName('');
              setPin('');
              setConfirmPin('');
            }}
          >
            <UserPlus size={15} />
            新規アカウント登録
          </button>
        </div>

        {mode === 'login' && accounts.length > 0 && (
          <div className="saved-accounts-box">
            <div className="saved-accounts-label">この端末に登録済みのアカウント</div>
            <div className="pill-row">
              {accounts.map((acc) => {
                const selected = acc.name === name;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    className={`account-chip ${selected ? 'active' : ''}`}
                    onClick={() => handleSelectSavedAccount(acc)}
                  >
                    <span
                      className="avatar-dot"
                      style={{ background: acc.avatarColor }}
                    >
                      {acc.name.slice(0, 1)}
                    </span>
                    {acc.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="auth-name">プレイヤー名（20文字以内）</label>
            <input
              id="auth-name"
              type="text"
              className="input-control auth-input"
              placeholder="例：けんたろう / 経済太郎"
              maxLength={20}
              autoComplete="username"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              required
            />
          </div>

          <div className="form-field">
            <div className="pin-label-row">
              <label htmlFor="auth-pin">4桁のPINコード（数字4桁）</label>
              <button
                type="button"
                className="pin-toggle-btn"
                onClick={() => setShowPin((v) => !v)}
              >
                {showPin ? <EyeOff size={14} /> : <Eye size={14} />}
                {showPin ? '隠す' : '表示'}
              </button>
            </div>
            <input
              ref={pinInputRef}
              id="auth-pin"
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="input-control pin-input"
              placeholder="0000"
              value={pin}
              onChange={(e) => {
                setPin(sanitizePin(e.target.value));
                setError(null);
              }}
              required
            />
            <div className="pin-dots" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span key={idx} className={`pin-dot ${idx < pin.length ? 'filled' : ''}`}>
                  {idx < pin.length ? (showPin ? pin[idx] : '●') : ''}
                </span>
              ))}
            </div>
          </div>

          {mode === 'register' && (
            <div className="form-field">
              <label htmlFor="auth-pin-confirm">確認用 4桁のPINコード</label>
              <input
                id="auth-pin-confirm"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                autoComplete="new-password"
                className="input-control pin-input"
                placeholder="もう一度4桁入力"
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(sanitizePin(e.target.value));
                  setError(null);
                }}
                required
              />
            </div>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={submitting}
          >
            {mode === 'register' ? (
              <>
                <UserPlus size={17} />
                アカウント登録してスタート
              </>
            ) : (
              <>
                <KeyRound size={17} />
                4桁PINでログイン
              </>
            )}
          </button>
        </form>

        <div className="auth-footnote">
          <ShieldCheck size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            PINコードはSHA-256でハッシュ化してブラウザに安全保存され、アカウントごとに全800問の学習進捗・ブックマーク・対戦記録が個別に管理されます。別端末へ移行する際は「学習分析」のJSONバックアップ機能をご利用ください。
          </span>
        </div>
      </div>
    </div>
  );
}
