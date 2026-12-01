import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXPECTED_CATEGORIES,
  normalizeKey,
  stripParenthetical,
} from './validate-blueprint.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'data', 'raw');
const BLUEPRINT_PATH = path.join(ROOT, 'data', 'master-blueprint.json');
const OUT_PATH = path.join(ROOT, 'src', 'data', 'questions.json');

const PANEL_REGEX = /^[ぁ-んーァ-ヶヴーA-Z0-9]+$/;

function checkSpoiler(question, answer, panelAnswer) {
  const qNorm = normalizeKey(question);
  const aBase = stripParenthetical(answer).trim();
  const aNorm = normalizeKey(aBase);
  const pNorm = normalizeKey(panelAnswer);

  // Check exact literal inclusion for answers >= 2 chars (or acronyms >= 2 chars)
  if (aBase.length >= 2 && question.includes(aBase)) {
    return `question contains answer "${aBase}"`;
  }
  if (answer.length >= 2 && question.includes(answer)) {
    return `question contains full answer "${answer}"`;
  }
  if (panelAnswer.length >= 3 && question.includes(panelAnswer)) {
    return `question contains panelAnswer "${panelAnswer}"`;
  }
  if (aNorm.length >= 4 && qNorm.includes(aNorm)) {
    return `normalized question contains normalized answer "${aBase}"`;
  }
  if (pNorm.length >= 4 && qNorm.includes(pNorm)) {
    return `normalized question contains normalized panelAnswer "${panelAnswer}"`;
  }
  return null;
}

function main() {
  if (!fs.existsSync(BLUEPRINT_PATH)) {
    console.error(`Missing blueprint: ${BLUEPRINT_PATH}`);
    process.exit(1);
  }
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8'));
  const blueprintById = new Map(blueprint.map((b) => [b.id, b]));

  const expectedFiles = [];
  for (let i = 1; i <= 10; i++) {
    const num = String(i).padStart(2, '0');
    expectedFiles.push(`cat${num}_a.json`);
    expectedFiles.push(`cat${num}_b.json`);
  }

  const allQuestions = [];
  const errors = [];

  for (const filename of expectedFiles) {
    const filePath = path.join(RAW_DIR, filename);
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing raw batch file: ${filePath}`);
      continue;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!Array.isArray(parsed)) {
        errors.push(`${filename}: must be a JSON array`);
        continue;
      }
      if (parsed.length !== 40) {
        errors.push(`${filename}: expected 40 questions, got ${parsed.length}`);
      }
      allQuestions.push(...parsed);
    } catch (e) {
      errors.push(`${filename}: JSON parse error: ${e.message}`);
    }
  }

  if (allQuestions.length !== 800) {
    errors.push(`Total loaded questions = ${allQuestions.length}, expected 800`);
  }

  allQuestions.sort((a, b) => (a?.id ?? 0) - (b?.id ?? 0));

  const catCounts = Object.fromEntries(EXPECTED_CATEGORIES.map((c) => [c, 0]));
  const diffCounts = { 1: 0, 2: 0, 3: 0 };

  const seenIds = new Set();
  const normAnswerMap = new Map();
  const normPanelMap = new Map();
  const globalAliasMap = new Map();
  const questionTextMap = new Map();

  for (let idx = 0; idx < allQuestions.length; idx++) {
    const q = allQuestions[idx];
    const label = `id=${q?.id} (index=${idx})`;

    if (!q || typeof q !== 'object') {
      errors.push(`${label}: invalid entry`);
      continue;
    }

    if (typeof q.id !== 'number' || q.id < 1 || q.id > 800) {
      errors.push(`${label}: id must be 1..800`);
    } else if (seenIds.has(q.id)) {
      errors.push(`${label}: duplicate id`);
    } else {
      seenIds.add(q.id);
    }

    if (!EXPECTED_CATEGORIES.includes(q.category)) {
      errors.push(`${label}: invalid category "${q.category}"`);
    } else {
      catCounts[q.category] += 1;
    }

    if (![1, 2, 3].includes(q.difficulty)) {
      errors.push(`${label}: invalid difficulty "${q.difficulty}"`);
    } else {
      diffCounts[q.difficulty] += 1;
    }

    // Verify match with blueprint
    const bp = blueprintById.get(q.id);
    if (!bp) {
      errors.push(`${label}: id not found in blueprint`);
    } else {
      if (bp.category !== q.category) {
        errors.push(`${label}: category "${q.category}" != blueprint "${bp.category}"`);
      }
      if (bp.answer !== q.answer) {
        errors.push(`${label}: answer "${q.answer}" != blueprint "${bp.answer}"`);
      }
      if (bp.panelAnswer !== q.panelAnswer) {
        errors.push(`${label}: panelAnswer "${q.panelAnswer}" != blueprint "${bp.panelAnswer}"`);
      }
    }

    if (typeof q.question !== 'string') {
      errors.push(`${label}: missing question`);
    } else {
      const qLen = q.question.length;
      if (qLen < 25 || qLen > 150) {
        errors.push(`${label} (${q.answer}): question length ${qLen} out of range 25..150`);
      }
      if (!q.question.endsWith('？')) {
        errors.push(`${label} (${q.answer}): question must end with "？"`);
      }
      const spoiler = checkSpoiler(q.question, q.answer || '', q.panelAnswer || '');
      if (spoiler) {
        errors.push(`${label} (${q.answer}): SPOILER - ${spoiler}`);
      }
      if (questionTextMap.has(q.question)) {
        errors.push(`${label}: duplicate question text with id=${questionTextMap.get(q.question)}`);
      } else {
        questionTextMap.set(q.question, q.id);
      }
    }

    if (typeof q.answer !== 'string' || !q.answer.trim()) {
      errors.push(`${label}: missing answer`);
    }
    if (
      typeof q.panelAnswer !== 'string' ||
      q.panelAnswer.length < 2 ||
      q.panelAnswer.length > 14 ||
      !PANEL_REGEX.test(q.panelAnswer)
    ) {
      errors.push(`${label}: invalid panelAnswer "${q.panelAnswer}"`);
    }

    if (!Array.isArray(q.answerAliases)) {
      errors.push(`${label}: answerAliases must be array`);
    }

    if (typeof q.explanation !== 'string' || q.explanation.trim().length < 25) {
      errors.push(`${label} (${q.answer}): explanation too short (<25 chars)`);
    }

    if (typeof q.sourceTag !== 'string' || !q.sourceTag.trim()) {
      errors.push(`${label}: missing sourceTag`);
    }

    const normA = normalizeKey(q.answer || '');
    const normAStripped = normalizeKey(stripParenthetical(q.answer || ''));
    const normP = normalizeKey(q.panelAnswer || '');

    if (normAnswerMap.has(normA)) {
      const prev = normAnswerMap.get(normA);
      errors.push(`Duplicate answer "${q.answer}" (id=${q.id}) vs "${prev.answer}" (id=${prev.id})`);
    } else {
      normAnswerMap.set(normA, q);
    }

    if (normPanelMap.has(normP)) {
      const prev = normPanelMap.get(normPanelMap.get(normP) ? normP : '');
      errors.push(`Duplicate panelAnswer "${q.panelAnswer}" (id=${q.id}) vs "${prev?.panelAnswer}" (id=${prev?.id})`);
    } else {
      normPanelMap.set(normP, q);
    }

    const keysForItem = new Set([normA, normAStripped, normP]);
    for (const al of q.answerAliases || []) {
      const nk = normalizeKey(al);
      if (nk) keysForItem.add(nk);
    }
    for (const k of keysForItem) {
      if (!k) continue;
      if (globalAliasMap.has(k)) {
        const prev = globalAliasMap.get(k);
        if (prev.id !== q.id) {
          errors.push(`Alias collision "${k}": id=${q.id} (${q.answer}) vs id=${prev.id} (${prev.answer})`);
        }
      } else {
        globalAliasMap.set(k, { id: q.id, answer: q.answer });
      }
    }
  }

  for (let i = 1; i <= 800; i++) {
    if (!seenIds.has(i)) {
      errors.push(`Missing id=${i}`);
    }
  }
  for (const cat of EXPECTED_CATEGORIES) {
    if (catCounts[cat] !== 80) {
      errors.push(`Category ${cat}: count=${catCounts[cat]} (expected 80)`);
    }
  }

  console.log('=== Dataset Build & Validation Summary ===');
  console.log(`Loaded: ${allQuestions.length}/800`);
  console.log('Categories:', catCounts);
  console.log('Difficulty:', diffCounts);
  console.log(`Unique normalized answers: ${normAnswerMap.size}`);
  console.log(`Unique normalized panelAnswers: ${normPanelMap.size}`);

  if (errors.length > 0) {
    console.error(`\nVALIDATION FAILED (${errors.length} errors):`);
    for (const err of errors.slice(0, 80)) {
      console.error(` - ${err}`);
    }
    if (errors.length > 80) {
      console.error(` ... and ${errors.length - 80} more`);
    }
    process.exit(1);
  }

  // Normalize output shape cleanly
  const cleanOutput = allQuestions.map((q) => ({
    id: q.id,
    category: q.category,
    difficulty: q.difficulty,
    question: q.question.trim(),
    answer: q.answer.trim(),
    panelAnswer: q.panelAnswer.trim(),
    answerAliases: Array.from(new Set((q.answerAliases || []).map((s) => s.trim()).filter(Boolean))),
    explanation: q.explanation.trim(),
    sourceTag: q.sourceTag.trim(),
  }));

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(cleanOutput, null, 2) + '\n', 'utf8');
  console.log(`\nSUCCESS: 800/800 unique answers verified -> wrote ${OUT_PATH}`);
}

main();
