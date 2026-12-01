export type CharClass = 'hiragana' | 'katakana' | 'upper' | 'digit';

const HIRAGANA_FIRST_POOL =
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわがぎぐげござじずぜぞだでどばびぶべぼぱぴぷぺぽ';

const HIRAGANA_FULL_POOL =
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽぁぃぅぇぉっゃゅょー';

const KATAKANA_FIRST_POOL =
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワガギグゲゴザジズゼゾダデドバビブベボパピプペポ';

const KATAKANA_FULL_POOL =
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポァィゥェォッャュョーヴ';

const UPPER_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGIT_POOL = '0123456789';

const INVALID_START_KANA = new Set([
  'ん', 'っ', 'ー', 'ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'を',
  'ン', 'ッ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヲ',
]);

// Phonetic & visual neighbor groups for realistic Minhaya decoys
const NEIGHBOR_GROUPS: string[] = [
  'あかさたなはまやらわ',
  'いきしちにひみり',
  'うくすつぬふむゆる',
  'えけせてねへめれ',
  'おこそとのほもよろを',
  'かがきぎくぐけげこご',
  'さざしじすずせぜそぞ',
  'ただちぢつづてでとど',
  'はばぱひびぴふぶぷへべぺほぼぽ',
  'つっやゃゆゅよょあぁいぃうぅえぇおぉ',
  'アカサタナハマヤラワ',
  'イキシチニヒミリ',
  'ウクスツヌフムユルヴ',
  'エケセテネヘメレ',
  'オコソトノホモヨロヲ',
  'カガキギクグケゲコゴ',
  'サザシジスズセゼソゾ',
  'タダチヂツヅテデトド',
  'ハバパヒビピフブプヘベペホボポ',
  'ツッヤャユュヨョアァイィウゥエェオォ',
  'んーっ',
  'ンーッ',
  'ABPR',
  'CGOQ',
  'EF',
  'IJLT',
  'MNW',
  'UVY',
  'SZ',
  'KX',
  'DH',
  '0179',
  '2358',
  '4689',
];

const NEIGHBOR_MAP = new Map<string, string[]>();
for (const group of NEIGHBOR_GROUPS) {
  const chars = [...group];
  for (const ch of chars) {
    const existing = NEIGHBOR_MAP.get(ch) ?? [];
    for (const other of chars) {
      if (other !== ch && !existing.includes(other)) {
        existing.push(other);
      }
    }
    NEIGHBOR_MAP.set(ch, existing);
  }
}

export function getCharClass(ch: string): CharClass {
  if (/^[A-Z]$/.test(ch)) return 'upper';
  if (/^[0-9]$/.test(ch)) return 'digit';
  if (/^[ァ-ヶヴ]$/.test(ch)) return 'katakana';
  if (ch === 'ー') return 'katakana';
  return 'hiragana';
}

function getCharClassWithContext(panelAnswer: string, index: number): CharClass {
  const ch = panelAnswer[index];
  if (ch === 'ー') {
    const prev = index > 0 ? panelAnswer[index - 1] : '';
    if (prev && /^[ぁ-ん]$/.test(prev)) return 'hiragana';
    if (prev && /^[ァ-ヶヴ]$/.test(prev)) return 'katakana';
    const hasHiragana = /[ぁ-ん]/.test(panelAnswer);
    return hasHiragana ? 'hiragana' : 'katakana';
  }
  return getCharClass(ch);
}

function getPool(charClass: CharClass, isFirst: boolean): string[] {
  switch (charClass) {
    case 'hiragana':
      return [...(isFirst ? HIRAGANA_FIRST_POOL : HIRAGANA_FULL_POOL)];
    case 'katakana':
      return [...(isFirst ? KATAKANA_FIRST_POOL : KATAKANA_FULL_POOL)];
    case 'upper':
      return [...UPPER_POOL];
    case 'digit':
      return [...DIGIT_POOL];
  }
}

function isBadTransition(prevChar: string, candidate: string, isFirst: boolean): boolean {
  if (isFirst && INVALID_START_KANA.has(candidate)) return true;
  if (!prevChar) return false;
  if ((prevChar === 'っ' || prevChar === 'ッ') && (candidate === 'っ' || candidate === 'ッ' || candidate === 'ー' || candidate === 'ん' || candidate === 'ン')) {
    return true;
  }
  if ((prevChar === 'ん' || prevChar === 'ン') && (candidate === 'っ' || candidate === 'ッ' || candidate === 'ー' || candidate === 'ん' || candidate === 'ン')) {
    return true;
  }
  if (prevChar === 'ー' && candidate === 'ー') return true;
  return false;
}

export function shuffleArray<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generatePanelOptions(
  panelAnswer: string,
  charIndex: number,
  rng: () => number = Math.random
): string[] {
  const target = panelAnswer[charIndex];
  if (!target) {
    throw new Error(`Invalid charIndex ${charIndex} for panelAnswer "${panelAnswer}"`);
  }

  const charClass = getCharClassWithContext(panelAnswer, charIndex);
  const isFirst = charIndex === 0;
  const prevChar = charIndex > 0 ? panelAnswer[charIndex - 1] : '';

  const basePool = getPool(charClass, isFirst);
  const poolSet = new Set(basePool);
  const neighbors = (NEIGHBOR_MAP.get(target) ?? []).filter(
    (c) => c !== target && poolSet.has(c) && !isBadTransition(prevChar, c, isFirst)
  );

  const selected = new Set<string>([target]);

  // Prefer up to 2 plausible phonetic/visual neighbors so panels aren't trivially guessable
  const shuffledNeighbors = shuffleArray(neighbors, rng);
  for (const cand of shuffledNeighbors) {
    if (selected.size >= 3) break;
    selected.add(cand);
  }

  // Fill remaining slots from same script pool
  const remainingPool = shuffleArray(
    basePool.filter((c) => !selected.has(c) && !isBadTransition(prevChar, c, isFirst)),
    rng
  );
  for (const cand of remainingPool) {
    if (selected.size >= 4) break;
    selected.add(cand);
  }

  // Fallback without transition filter if pool was tight (e.g. small edge cases)
  if (selected.size < 4) {
    for (const cand of shuffleArray(basePool, rng)) {
      if (selected.size >= 4) break;
      selected.add(cand);
    }
  }

  return shuffleArray([...selected], rng);
}

export function generateAllStepPanels(
  panelAnswer: string,
  rng: () => number = Math.random
): string[][] {
  const steps: string[][] = [];
  for (let i = 0; i < panelAnswer.length; i++) {
    steps.push(generatePanelOptions(panelAnswer, i, rng));
  }
  return steps;
}
