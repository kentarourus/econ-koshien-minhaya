import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPECTED_CATEGORIES, validateBlueprint } from './validate-blueprint.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BP_DIR = path.join(ROOT, 'data', 'blueprint');
const OUT_PATH = path.join(ROOT, 'data', 'master-blueprint.json');

const FILES = [
  'cat01_02.json',
  'cat03_04.json',
  'cat05_06.json',
  'cat07_08.json',
  'cat09_10.json',
];

const all = [];
for (const f of FILES) {
  const full = path.join(BP_DIR, f);
  const data = JSON.parse(fs.readFileSync(full, 'utf8'));
  for (const [cat, items] of Object.entries(data)) {
    if (!EXPECTED_CATEGORIES.includes(cat)) {
      throw new Error(`Unknown category ${cat} in ${f}`);
    }
    console.log(`${f} -> ${cat}: ${items.length} items`);
    for (const item of items) {
      all.push({ category: cat, ...item });
    }
  }
}

const numbered = all.map((item, idx) => ({
  id: idx + 1,
  category: item.category,
  answer: item.answer,
  panelAnswer: item.panelAnswer,
  answerAliases: item.answerAliases ?? [],
  difficulty: item.difficulty,
  sourceTag: item.sourceTag,
  hint: item.hint,
}));

fs.writeFileSync(OUT_PATH, JSON.stringify(numbered, null, 2) + '\n', 'utf8');
console.log(`Assembled ${numbered.length} items -> ${OUT_PATH}`);
validateBlueprint();
