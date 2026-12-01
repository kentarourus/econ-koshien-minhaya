import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BLUEPRINT_PATH = path.join(ROOT, 'data', 'master-blueprint.json');

export const EXPECTED_CATEGORIES = [
  'monetary_boj',
  'macro_indicators',
  'micro_theory',
  'stocks_securities',
  'technical_corporate',
  'banking_cashless',
  'personal_insurance',
  'tax_fiscal',
  'consumer_law_labor',
  'global_esg_current',
];

export function toHiragana(str) {
  return str.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

export function normalizeKey(str) {
  if (typeof str !== 'string') return '';
  let s = str.normalize('NFKC').toLowerCase();
  s = toHiragana(s);
  s = s.replace(/[\s・\-−―‐()（）「」『』.,/／&＆・、。'"’”]+/g, '');
  return s;
}

export function stripParenthetical(str) {
  return str.replace(/[（(][^）)]*[）)]/g, '');
}

const PANEL_REGEX = /^[ぁ-んーァ-ヶヴーA-Z0-9]+$/;

export function validateBlueprint() {
  if (!fs.existsSync(BLUEPRINT_PATH)) {
    console.error(`Blueprint file not found: ${BLUEPRINT_PATH}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(BLUEPRINT_PATH, 'utf8');
  const items = JSON.parse(raw);

  const errors = [];
  if (!Array.isArray(items)) {
    console.error('Blueprint must be a JSON array');
    process.exit(1);
  }

  if (items.length !== 800) {
    errors.push(`Expected 800 items, got ${items.length}`);
  }

  const catCounts = Object.fromEntries(EXPECTED_CATEGORIES.map((c) => [c, 0]));
  const diffCounts = { 1: 0, 2: 0, 3: 0 };

  const seenIds = new Set();
  const normAnswerMap = new Map();
  const normPanelMap = new Map();
  const globalAliasMap = new Map(); // normalized term -> { id, raw, kind }

  items.forEach((item, idx) => {
    const label = `idx=${idx} id=${item?.id}`;
    if (!item || typeof item !== 'object') {
      errors.push(`${label}: not an object`);
      return;
    }

    if (item.id !== idx + 1) {
      errors.push(`${label}: id must equal ${idx + 1}`);
    }
    if (seenIds.has(item.id)) {
      errors.push(`${label}: duplicate id`);
    }
    seenIds.add(item.id);

    if (!EXPECTED_CATEGORIES.includes(item.category)) {
      errors.push(`${label}: invalid category "${item.category}"`);
    } else {
      catCounts[item.category] += 1;
    }

    if (![1, 2, 3].includes(item.difficulty)) {
      errors.push(`${label}: invalid difficulty "${item.difficulty}"`);
    } else {
      diffCounts[item.difficulty] += 1;
    }

    if (typeof item.answer !== 'string' || item.answer.trim().length === 0) {
      errors.push(`${label}: missing answer`);
    }
    if (typeof item.panelAnswer !== 'string' || item.panelAnswer.length < 2 || item.panelAnswer.length > 14) {
      errors.push(`${label} (${item.answer}): panelAnswer "${item.panelAnswer}" length must be 2..14 (got ${item.panelAnswer?.length})`);
    } else if (!PANEL_REGEX.test(item.panelAnswer)) {
      errors.push(`${label} (${item.answer}): panelAnswer "${item.panelAnswer}" contains invalid characters`);
    }

    if (!Array.isArray(item.answerAliases)) {
      errors.push(`${label}: answerAliases must be an array`);
    }

    if (typeof item.sourceTag !== 'string' || item.sourceTag.trim().length === 0) {
      errors.push(`${label}: missing sourceTag`);
    }

    if (typeof item.hint !== 'string' || item.hint.trim().length === 0) {
      errors.push(`${label}: missing hint`);
    }

    // Answer & panelAnswer uniqueness
    const normA = normalizeKey(item.answer || '');
    const normAStripped = normalizeKey(stripParenthetical(item.answer || ''));
    const normP = normalizeKey(item.panelAnswer || '');

    if (!normA) errors.push(`${label}: empty normalized answer`);
    if (!normP) errors.push(`${label}: empty normalized panelAnswer`);

    if (normAnswerMap.has(normA)) {
      const prev = normAnswerMap.get(normA);
      errors.push(`Duplicate normalized answer "${item.answer}" at id=${item.id} and id=${prev.id} ("${prev.answer}")`);
    } else {
      normAnswerMap.set(normA, item);
    }

    if (normPanelMap.has(normP)) {
      const prev = normPanelMap.get(normP);
      errors.push(`Duplicate normalized panelAnswer "${item.panelAnswer}" at id=${item.id} and id=${prev.id} ("${prev.panelAnswer}")`);
    } else {
      normPanelMap.set(normP, item);
    }

    // Register all keys belonging to this item into globalAliasMap
    const keysForItem = new Set([normA, normAStripped, normP]);
    for (const al of item.answerAliases || []) {
      const nk = normalizeKey(al);
      if (nk) keysForItem.add(nk);
    }

    for (const k of keysForItem) {
      if (!k) continue;
      if (globalAliasMap.has(k)) {
        const prev = globalAliasMap.get(k);
        if (prev.id !== item.id) {
          errors.push(
            `Cross-question collision on key "${k}": id=${item.id} (${item.answer}) collides with id=${prev.id} (${prev.answer})`
          );
        }
      } else {
        globalAliasMap.set(k, { id: item.id, answer: item.answer });
      }
    }
  });

  for (const cat of EXPECTED_CATEGORIES) {
    if (catCounts[cat] !== 80) {
      errors.push(`Category "${cat}" has ${catCounts[cat]} items (expected 80)`);
    }
  }

  console.log('=== Blueprint Summary ===');
  console.log(`Total items: ${items.length}`);
  console.log('Category counts:', catCounts);
  console.log('Difficulty counts:', diffCounts);
  console.log(`Unique normalized answers: ${normAnswerMap.size}`);
  console.log(`Unique normalized panelAnswers: ${normPanelMap.size}`);

  if (errors.length > 0) {
    console.error(`\nFAILED with ${errors.length} error(s):`);
    for (const err of errors.slice(0, 60)) {
      console.error(` - ${err}`);
    }
    if (errors.length > 60) {
      console.error(` ... and ${errors.length - 60} more`);
    }
    process.exit(1);
  }

  console.log('\n800/800 unique answers verified in master-blueprint.json!');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  validateBlueprint();
}
