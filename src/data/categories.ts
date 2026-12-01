import type { CategoryId, CategoryMeta } from '../types/quiz';

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'monetary_boj',
    name: '金融政策・中央銀行・金利',
    shortName: '金融政策・金利',
    description: '日銀・FRB・ECB、公開市場操作、YCC、金利理論・通貨制度',
    accent: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
  },
  {
    id: 'macro_indicators',
    name: 'マクロ経済・景気・経済指標',
    shortName: 'マクロ・指標',
    description: 'GDP・CPI・日銀短観・景気動向指数・景気循環・国際収支',
    accent: '#818cf8',
    badgeBg: 'rgba(129, 140, 248, 0.16)',
  },
  {
    id: 'micro_theory',
    name: 'ミクロ経済・理論・行動経済学',
    shortName: 'ミクロ・行動経済',
    description: '需給曲線・ゲーム理論・市場の失敗・ナッジ・経済学史',
    accent: '#c084fc',
    badgeBg: 'rgba(192, 132, 252, 0.16)',
  },
  {
    id: 'stocks_securities',
    name: '株式・債券・投資信託・J-REIT',
    shortName: '株・債券・投信',
    description: '東証区分・NISA・IPO・国債・インデックス・J-REIT・分散投資',
    accent: '#34d399',
    badgeBg: 'rgba(52, 211, 153, 0.16)',
  },
  {
    id: 'technical_corporate',
    name: 'テクニカル分析・企業財務・M&A',
    shortName: 'テクニカル・財務',
    description: 'ローソク足・RSI・財務三表・PER/PBR/ROE・TOB・買収防衛策',
    accent: '#fbbf24',
    badgeBg: 'rgba(251, 191, 36, 0.16)',
  },
  {
    id: 'banking_cashless',
    name: '銀行・キャッシュレス・フィンテック',
    shortName: '銀行・決済・Web3',
    description: 'ペイオフ・資金決済法・クレカ・QR決済・暗号資産・CBDC',
    accent: '#2dd4bf',
    badgeBg: 'rgba(45, 212, 191, 0.16)',
  },
  {
    id: 'personal_insurance',
    name: '家計管理・保険・年金・ライフプラン',
    shortName: 'FP・保険・年金',
    description: '6つの係数・JASSO奨学金・住宅ローン・損保生保・iDeCo・公的年金',
    accent: '#fb7185',
    badgeBg: 'rgba(251, 113, 133, 0.16)',
  },
  {
    id: 'tax_fiscal',
    name: '税金・財政・国家予算・社会制度',
    shortName: '税金・国家財政',
    description: '所得税・消費税・インボイス・控除・一般会計・国債・PB',
    accent: '#f97316',
    badgeBg: 'rgba(249, 115, 22, 0.16)',
  },
  {
    id: 'consumer_law_labor',
    name: '消費者保護・契約・法律・労働経済',
    shortName: '消費者・法・労働',
    description: '18歳成人・クーリングオフ・PL法・独禁法・36協定・春闘',
    accent: '#a3e635',
    badgeBg: 'rgba(163, 230, 53, 0.16)',
  },
  {
    id: 'global_esg_current',
    name: '国際経済・為替・ESG・時事',
    shortName: '国際・ESG・時事',
    description: '為替介入・WTO/IMF・21世紀金融行動原則・TCFD・新紙幣・J-FLEC',
    accent: '#60a5fa',
    badgeBg: 'rgba(96, 165, 250, 0.16)',
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
) as Record<CategoryId, CategoryMeta>;
