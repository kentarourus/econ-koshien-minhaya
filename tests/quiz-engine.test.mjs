import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  generateAllStepPanels,
  generatePanelOptions,
  getCharClass,
} from '../src/engine/panelGenerator.ts';
import {
  isTypingAnswerMatch,
  normalizeAnswerInput,
} from '../src/engine/answerMatcher.ts';
import {
  applyMinhayaScore,
  createParticipants,
  planCpuBuzz,
} from '../src/engine/cpuRival.ts';
import {
  changeAccountPin,
  deleteAccount,
  getActiveAccount,
  loadAuthStore,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '../src/engine/auth.ts';
import {
  createDefaultState,
  loadState,
  saveState,
  updateQuestionAttempt,
} from '../src/engine/storage.ts';
import { STUDY_CURRICULUM } from '../src/data/studyCurriculum.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTIONS_PATH = path.resolve(__dirname, '../src/data/questions.json');

const questions = JSON.parse(fs.readFileSync(QUESTIONS_PATH, 'utf8'));

test('Dataset has exactly 800 questions with 80 per category and contiguous IDs', () => {
  assert.equal(questions.length, 800);
  const catCounts = new Map();
  const seenIds = new Set();
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    assert.equal(q.id, i + 1);
    seenIds.add(q.id);
    catCounts.set(q.category, (catCounts.get(q.category) ?? 0) + 1);
  }
  assert.equal(seenIds.size, 800);
  assert.equal(catCounts.size, 10);
  for (const [cat, cnt] of catCounts.entries()) {
    assert.equal(cnt, 80, `Category ${cat} should have 80 questions`);
  }
});

test('All 800 questions have distinct answers, distinct panelAnswers, zero alias collisions, and zero spoilers', () => {
  const normAnswers = new Set();
  const normPanels = new Set();
  const globalKeys = new Map();

  for (const q of questions) {
    assert.ok(q.question.endsWith('？'), `id=${q.id} question must end with ？`);
    assert.ok(q.question.length >= 25 && q.question.length <= 150, `id=${q.id} question length out of range`);
    assert.ok(q.panelAnswer.length >= 2 && q.panelAnswer.length <= 14, `id=${q.id} panelAnswer length out of range`);
    assert.ok(q.explanation.length >= 25, `id=${q.id} explanation too short`);

    const strippedAnswer = q.answer.replace(/[（(][^）)]*[）)]/g, '').trim();
    assert.ok(!q.question.includes(q.answer), `id=${q.id} question contains answer`);
    if (strippedAnswer.length >= 2) {
      assert.ok(!q.question.includes(strippedAnswer), `id=${q.id} question contains stripped answer "${strippedAnswer}"`);
    }

    const nA = normalizeAnswerInput(q.answer);
    const nS = normalizeAnswerInput(strippedAnswer);
    const nP = normalizeAnswerInput(q.panelAnswer);

    assert.ok(!normAnswers.has(nA), `Duplicate answer at id=${q.id}: ${q.answer}`);
    normAnswers.add(nA);

    assert.ok(!normPanels.has(nP), `Duplicate panelAnswer at id=${q.id}: ${q.panelAnswer}`);
    normPanels.add(nP);

    const keys = new Set([nA, nS, nP]);
    for (const al of q.answerAliases) {
      const k = normalizeAnswerInput(al);
      if (k) keys.add(k);
    }
    for (const k of keys) {
      if (!k) continue;
      if (globalKeys.has(k)) {
        assert.equal(globalKeys.get(k), q.id, `Collision on key "${k}" at id=${q.id} vs id=${globalKeys.get(k)}`);
      } else {
        globalKeys.set(k, q.id);
      }
    }
  }
  assert.equal(normAnswers.size, 800);
  assert.equal(normPanels.size, 800);
});

test('Panel generator produces 4 unique valid same-script options for every character of all 800 questions', () => {
  const invalidStart = new Set([
    'ん', 'っ', 'ー', 'ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'を',
    'ン', 'ッ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヲ',
  ]);

  for (const q of questions) {
    const steps = generateAllStepPanels(q.panelAnswer);
    assert.equal(steps.length, q.panelAnswer.length);

    for (let idx = 0; idx < q.panelAnswer.length; idx++) {
      const target = q.panelAnswer[idx];
      const opts = steps[idx];
      assert.equal(opts.length, 4, `id=${q.id} idx=${idx} must have 4 options`);
      assert.equal(new Set(opts).size, 4, `id=${q.id} idx=${idx} options must be unique`);
      assert.ok(opts.includes(target), `id=${q.id} idx=${idx} options must include target "${target}"`);

      if (idx === 0 && !invalidStart.has(target)) {
        for (const opt of opts) {
          assert.ok(!invalidStart.has(opt), `id=${q.id} first char decoy "${opt}" should not be invalid starter`);
        }
      }

      if (target !== 'ー') {
        const targetClass = getCharClass(target);
        for (const opt of opts) {
          if (opt !== 'ー') {
            assert.equal(getCharClass(opt), targetClass, `id=${q.id} idx=${idx} class mismatch: ${opt} vs ${target}`);
          }
        }
      }
    }
  }

  // Deterministic check with custom rng
  const deterministic = generatePanelOptions('さくら', 0, () => 0.42);
  assert.equal(deterministic.length, 4);
  assert.ok(deterministic.includes('さ'));
});

test('Answer matcher normalizes kana, full-width, case, and aliases', () => {
  const sampleQ = questions.find((q) => q.panelAnswer === 'さぶろくきょうてい') ?? questions[0];
  assert.ok(isTypingAnswerMatch(sampleQ.answer, sampleQ));
  assert.ok(isTypingAnswerMatch(sampleQ.panelAnswer, sampleQ));
  for (const al of sampleQ.answerAliases) {
    assert.ok(isTypingAnswerMatch(al, sampleQ), `Should match alias ${al}`);
  }
  assert.ok(!isTypingAnswerMatch('まったくちがうこたえ', sampleQ));

  const gdpQ = questions.find((q) => q.panelAnswer === 'GDP');
  if (gdpQ) {
    assert.ok(isTypingAnswerMatch('ｇｄｐ', gdpQ));
    assert.ok(isTypingAnswerMatch('国内総生産', gdpQ));
  }
});

test('Minhaya 1v1 and 4P scoring and CPU buzz rules work accurately', () => {
  // 1v1: 50pt win, 5x disqualification
  const p1v1 = createParticipants('cpu1v1', 'national');
  assert.equal(p1v1.length, 2);
  for (let i = 0; i < 4; i++) {
    const res = applyMinhayaScore('cpu1v1', p1v1, 'human', true, true);
    assert.equal(res.matchWonById, null);
  }
  const win1v1 = applyMinhayaScore('cpu1v1', p1v1, 'human', true, true);
  assert.equal(win1v1.matchWonById, 'human');
  assert.equal(p1v1[0].score, 50);

  // 4P: +20 first / +10 second, -20 first wrong / -10 second wrong, 5x elimination
  const p4 = createParticipants('cpu4p', 'prefecture');
  assert.equal(p4.length, 4);
  const firstHit = applyMinhayaScore('cpu4p', p4, 'cpu-akira', true, true);
  assert.equal(firstHit.pointsDelta, 20);
  const secondHit = applyMinhayaScore('cpu4p', p4, 'human', true, false);
  assert.equal(secondHit.pointsDelta, 10);

  const firstErr = applyMinhayaScore('cpu4p', p4, 'cpu-misaki', false, true);
  assert.equal(firstErr.pointsDelta, -20);
  for (let i = 0; i < 4; i++) {
    applyMinhayaScore('cpu4p', p4, 'cpu-misaki', false, false);
  }
  assert.equal(p4[2].eliminated, true);

  // CPU buzz planning respects excluded IDs
  const excluded = new Set(['cpu-akira', 'cpu-misaki']);
  const buzz = planCpuBuzz(questions[0], p4, excluded, 5);
  assert.ok(buzz === null || buzz.participantId === 'cpu-sota');
});

test('Account registration, 4-digit PIN auth, PIN change, deletion, and per-user data isolation', async () => {
  const mem = new Map();
  const mockStorage = {
    get length() {
      return mem.size;
    },
    clear() {
      mem.clear();
    },
    getItem(k) {
      return mem.has(k) ? mem.get(k) : null;
    },
    key(i) {
      return Array.from(mem.keys())[i] ?? null;
    },
    removeItem(k) {
      mem.delete(k);
    },
    setItem(k, v) {
      mem.set(k, String(v));
    },
  };

  let store = loadAuthStore(mockStorage);
  assert.equal(store.accounts.length, 0);

  // Reject invalid PIN lengths / non-digits
  const badPin = await registerAccount(store, 'けんたろう', '123', mockStorage);
  assert.equal(badPin.result.ok, false);
  const badPinAlpha = await registerAccount(store, 'けんたろう', '12ab', mockStorage);
  assert.equal(badPinAlpha.result.ok, false);

  // Register account 1 with full-width digits normalized to 4 ASCII digits
  const r1 = await registerAccount(store, 'けんたろう', '１２３４', mockStorage);
  assert.equal(r1.result.ok, true);
  assert.ok(r1.result.account);
  assert.notEqual(r1.result.account.pinHash, '1234');
  assert.ok(r1.result.account.pinHash.startsWith('sha256_'));
  store = r1.store;
  const acc1 = getActiveAccount(store);
  assert.equal(acc1?.name, 'けんたろう');

  // Reject duplicate name
  const dup = await registerAccount(store, ' けんたろう ', '9999', mockStorage);
  assert.equal(dup.result.ok, false);

  // Save user 1 progress
  const st1 = updateQuestionAttempt(createDefaultState(), 1, true, 45);
  saveState(st1, acc1.id, mockStorage);

  // Logout & register user 2
  store = logoutAccount(store, mockStorage);
  assert.equal(getActiveAccount(store), null);

  const r2 = await registerAccount(store, 'はなこ', '5678', mockStorage);
  assert.equal(r2.result.ok, true);
  store = r2.store;
  const acc2 = getActiveAccount(store);

  // Verify per-user progress isolation
  assert.equal(loadState(acc2.id, mockStorage).progressById[1], undefined);
  assert.equal(loadState(acc1.id, mockStorage).progressById[1].correct, 1);

  // Login failure with wrong PIN & success with right PIN
  const badLogin = await loginAccount(store, 'けんたろう', '0000', mockStorage);
  assert.equal(badLogin.result.ok, false);
  const goodLogin = await loginAccount(store, 'けんたろう', '1234', mockStorage);
  assert.equal(goodLogin.result.ok, true);
  store = goodLogin.store;

  // Change PIN
  const chBad = await changeAccountPin(store, acc1.id, '0000', '4321', mockStorage);
  assert.equal(chBad.result.ok, false);
  const chOk = await changeAccountPin(store, acc1.id, '1234', '4321', mockStorage);
  assert.equal(chOk.result.ok, true);
  store = chOk.store;

  // Verify old PIN rejected and new PIN works
  const oldPinLogin = await loginAccount(store, 'けんたろう', '1234', mockStorage);
  assert.equal(oldPinLogin.result.ok, false);
  const newPinLogin = await loginAccount(store, 'けんたろう', '4321', mockStorage);
  assert.equal(newPinLogin.result.ok, true);
  store = newPinLogin.store;

  // Delete account 2
  const delBad = await deleteAccount(store, acc2.id, '0000', mockStorage);
  assert.equal(delBad.result.ok, false);
  const delOk = await deleteAccount(store, acc2.id, '5678', mockStorage);
  assert.equal(delOk.result.ok, true);
  assert.equal(delOk.store.accounts.length, 1);
});

test('Study curriculum partitions all 800 terms cleanly across 10 chapters with zero missing or duplicate IDs', () => {
  assert.equal(STUDY_CURRICULUM.length, 10);
  const qById = new Map(questions.map((q) => [q.id, q]));
  const seen = new Set();

  for (const ch of STUDY_CURRICULUM) {
    let count = 0;
    assert.ok(ch.units.length >= 5, `Chapter ${ch.chapterNumber} should have >=5 units`);
    assert.ok(ch.keyComparisons.length >= 2, `Chapter ${ch.chapterNumber} should have >=2 comparison tables`);
    for (const unit of ch.units) {
      for (const id of unit.questionIds) {
        count += 1;
        const q = qById.get(id);
        assert.ok(q, `Unknown question id=${id} in ${unit.id}`);
        assert.equal(q.category, ch.categoryId, `Category mismatch for id=${id}`);
        assert.ok(!seen.has(id), `Duplicate id=${id} in curriculum`);
        seen.add(id);
      }
    }
    assert.equal(count, 80, `Chapter ${ch.chapterNumber} must cover 80 terms`);
  }
  assert.equal(seen.size, 800);
});
