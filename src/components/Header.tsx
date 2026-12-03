import {
  BarChart3,
  BookOpen,
  Download,
  GraduationCap,
  Home,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { UserAccount } from '../types/quiz';

export type ActiveTab = 'home' | 'arena' | 'study' | 'catalog' | 'stats';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  account: UserAccount;
  onLogout: () => void;
  masteredCount: number;
  totalQuestions: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onForceUpdate: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  account,
  onLogout,
  masteredCount,
  totalQuestions,
  soundEnabled,
  onToggleSound,
  theme,
  onToggleTheme,
  canInstallPwa,
  onInstallPwa,
  onForceUpdate,
}: HeaderProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={() => onSelectTab('home')} type="button">
          <span className="brand-mark">
            <Zap size={20} />
          </span>
          <span>
            <span className="brand-title">エコ甲子園 800問アリーナ</span>
            <span className="brand-sub">みんはや式 文字パネル早押し対策</span>
          </span>
        </button>

        <nav className="nav-tabs" aria-label="メインナビゲーション">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'home' ? 'active' : ''}`}
            onClick={() => onSelectTab('home')}
          >
            <Home size={15} />
            ホーム
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'arena' ? 'active' : ''}`}
            onClick={() => onSelectTab('arena')}
          >
            <Zap size={15} />
            対戦
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'study' ? 'active' : ''}`}
            onClick={() => onSelectTab('study')}
          >
            <GraduationCap size={15} />
            体系学習
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'catalog' ? 'active' : ''}`}
            onClick={() => onSelectTab('catalog')}
          >
            <BookOpen size={15} />
            図鑑
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'stats' ? 'active' : ''}`}
            onClick={() => onSelectTab('stats')}
          >
            <BarChart3 size={15} />
            分析
          </button>
        </nav>

        <div className="topbar-actions">
          <span className="mastery-pill" title="正答済み問題数">
            達成 {masteredCount} / {totalQuestions}
          </span>
          <button
            type="button"
            className="user-pill"
            onClick={() => onSelectTab('stats')}
            title="アカウント設定・学習分析"
          >
            <span className="avatar-dot" style={{ background: account.avatarColor }}>
              {account.name.slice(0, 1)}
            </span>
            <span className="user-pill-name">{account.name}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onForceUpdate}
            title="最新版へ強制アップデート"
            aria-label="強制アップデート"
          >
            <RefreshCw size={15} />
          </button>
          {canInstallPwa && (
            <button
              type="button"
              className="icon-btn"
              onClick={onInstallPwa}
              title="ホーム画面にアプリとしてインストール"
              aria-label="アプリをインストール"
              style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}
            >
              <Download size={16} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onLogout}
            title="ログアウト / アカウント切替"
            aria-label="ログアウト"
          >
            <LogOut size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleSound}
            title={soundEnabled ? '効果音ON' : '効果音OFF'}
            aria-label="効果音切替"
          >
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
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
      </div>
    </header>
  );
}
