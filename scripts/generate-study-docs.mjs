import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STUDY_CURRICULUM } from '../src/data/studyCurriculum.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const QUESTIONS_PATH = path.join(ROOT, 'src', 'data', 'questions.json');
const GUIDE_DIR = path.join(ROOT, 'docs', 'study-guide');
const COMBINED_PATH = path.join(ROOT, 'docs', 'エコノミクス甲子園_800語体系学習テキスト.md');

const questions = JSON.parse(fs.readFileSync(QUESTIONS_PATH, 'utf8'));
const qById = new Map(questions.map((q) => [q.id, q]));

// 1. Validate 100% exact partition of all 800 IDs
const seenIds = new Map();
const errors = [];

if (STUDY_CURRICULUM.length !== 10) {
  errors.push(`Expected 10 chapters, got ${STUDY_CURRICULUM.length}`);
}

for (const ch of STUDY_CURRICULUM) {
  let chCount = 0;
  for (const unit of ch.units) {
    for (const id of unit.questionIds) {
      chCount += 1;
      const q = qById.get(id);
      if (!q) {
        errors.push(`Unknown question id ${id} in ${unit.id}`);
        continue;
      }
      if (q.category !== ch.categoryId) {
        errors.push(`Category mismatch: id=${id} (${q.category}) placed in chapter ${ch.categoryId}`);
      }
      if (seenIds.has(id)) {
        errors.push(`Duplicate id ${id} in ${unit.id} and ${seenIds.get(id)}`);
      } else {
        seenIds.set(id, unit.id);
      }
    }
  }
  if (chCount !== 80) {
    errors.push(`Chapter ${ch.chapterNumber} (${ch.categoryId}) has ${chCount} terms (expected 80)`);
  }
}

for (const q of questions) {
  if (!seenIds.has(q.id)) {
    errors.push(`Missing question id=${q.id} (${q.answer}) from studyCurriculum`);
  }
}

if (errors.length > 0) {
  console.error(`CURRICULUM VALIDATION FAILED (${errors.length} errors):`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}

console.log(`Curriculum validated: 10 chapters, ${STUDY_CURRICULUM.reduce((a, c) => a + c.units.length, 0)} units, ${seenIds.size}/800 terms covered!`);

function stars(diff) {
  return '★'.repeat(diff) + '☆'.repeat(3 - diff);
}

function escapeMdCell(str) {
  return String(str).replace(/\|/g, '｜').replace(/\n/g, ' ');
}

function renderChapterMarkdown(ch, standalone = true) {
  const lines = [];
  if (standalone) {
    lines.push(`# ${ch.title}`);
    lines.push('');
    lines.push(`> **${ch.subtitle}**  `);
    lines.push(`> 収録語数：**80語**（${ch.units.length}単元）／ 推奨：単元ごとに仕組みを読んでからアプリの早押し演習で定着させよう`);
    lines.push('');
    lines.push('[← 全体ロードマップへ戻る](./00_全体ロードマップ・体系図.md)');
    lines.push('');
  } else {
    lines.push(`## ${ch.title}`);
    lines.push('');
    lines.push(`> **${ch.subtitle}**（全80語・${ch.units.length}単元）`);
    lines.push('');
  }

  lines.push('### この章の全体像');
  lines.push('');
  lines.push(ch.overview);
  lines.push('');
  lines.push('```mermaid');
  lines.push(ch.mermaidDiagram);
  lines.push('```');
  lines.push('');

  lines.push('### 学習ステップ（読む順番）');
  lines.push('');
  ch.flowSteps.forEach((step, idx) => {
    lines.push(`${idx + 1}. ${step}`);
  });
  lines.push('');

  if (ch.keyComparisons.length > 0) {
    lines.push('### 重要対比・公式まとめ');
    lines.push('');
    for (const tbl of ch.keyComparisons) {
      lines.push(`#### ${tbl.title}`);
      lines.push('');
      lines.push(`| ${tbl.headers.map(escapeMdCell).join(' | ')} |`);
      lines.push(`| ${tbl.headers.map(() => '---').join(' | ')} |`);
      for (const row of tbl.rows) {
        lines.push(`| ${row.map(escapeMdCell).join(' | ')} |`);
      }
      lines.push('');
    }
  }

  lines.push('### エコノミクス甲子園 攻略ポイント');
  lines.push('');
  for (const tip of ch.examTips) {
    lines.push(`- ${tip}`);
  }
  lines.push('');

  lines.push('---');
  lines.push('');

  for (const unit of ch.units) {
    lines.push(`### ${unit.title}（${unit.questionIds.length}語）`);
    lines.push('');
    lines.push(unit.summary);
    lines.push('');
    lines.push('| # | 用語（パネル読み） | 難度 | 体系解説・ポイント | 早押し確定ヒント |');
    lines.push('| --- | --- | :---: | --- | --- |');

    for (const id of unit.questionIds) {
      const q = qById.get(id);
      const aliasNote = q.answerAliases.length > 0 ? ` 〔別称: ${q.answerAliases.join('・')}〕` : '';
      const termCell = `**${q.answer}**<br>\`${q.panelAnswer}\`${aliasNote}`;
      const clue = q.question.replace(/は何でしょう？$|を何というでしょう？$|を何と呼ぶでしょう？$|は誰でしょう？$/, '');
      lines.push(
        `| ${q.id} | ${escapeMdCell(termCell)} | ${stars(q.difficulty)} | ${escapeMdCell(q.explanation)} | ${escapeMdCell(clue)} |`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

const CHAPTER_FILENAMES = [
  '01_金融政策・中央銀行・金利.md',
  '02_マクロ経済・景気・経済指標.md',
  '03_ミクロ経済・理論・行動経済学.md',
  '04_株式・債券・投資信託・J-REIT.md',
  '05_テクニカル分析・企業財務・M&A.md',
  '06_銀行・キャッシュレス・フィンテック.md',
  '07_家計管理・保険・年金・ライフプラン.md',
  '08_税金・財政・国家予算・社会制度.md',
  '09_消費者保護・契約・法律・労働経済.md',
  '10_国際経済・為替・ESG・時事.md',
];

fs.mkdirSync(GUIDE_DIR, { recursive: true });

// 2. Write individual chapter files
for (let i = 0; i < STUDY_CURRICULUM.length; i++) {
  const ch = STUDY_CURRICULUM[i];
  const filePath = path.join(GUIDE_DIR, CHAPTER_FILENAMES[i]);
  fs.writeFileSync(filePath, renderChapterMarkdown(ch, true) + '\n', 'utf8');
}

// 3. Write 00_全体ロードマップ・体系図.md
const roadmapLines = [
  '# エコノミクス甲子園 全800語 体系学習ガイド（ロードマップ）',
  '',
  '全国高校生金融経済クイズ選手権「エコノミクス甲子園」の対策問題 **全800問（全問異解答）** を、単なる一問一答の暗記ではなく**概念のつながり・因果関係・対比表**で体系的に学ぶための教科書資料です。',
  '',
  '## 全体カリキュラム体系図',
  '',
  '```mermaid',
  'flowchart TD',
  '  A["基礎理論（第1〜3章：240語）<br>金融政策・マクロ指標・ミクロ理論"] --> B["資産運用・企業分析（第4〜5章：160語）<br>株/債券/投信/NISA・テクニカル/財務/M&A"]',
  '  A --> C["生活マネー・制度（第6〜9章：320語）<br>銀行/決済・FP/保険/年金・税金/財政・消費者/労働"]',
  '  B --> D["国際経済・ESG・時事（第10章：80語）<br>為替/貿易/国際機関・サステナブル金融・最新トピック"]',
  '  C --> D',
  '```',
  '',
  '## おすすめの学習ステップ（4段階）',
  '',
  '1. **フェーズ1：経済の土台を掴む（第1〜3章）**  ',
  '   日銀・金利・GDP・インフレ・需要と供給を理解すると、後続の投資・税金・為替の仕組みが一気に腑に落ちます。',
  '2. **フェーズ2：身近なお金と社会制度（第6〜9章）**  ',
  '   エコノミクス甲子園の公式事前学習教材（J-FLEC・金融庁・財務省・消費者庁・FP協会・損保協会・資金決済業協会）の出題比重が最も高いゾーンです。',
  '3. **フェーズ3：投資・企業分析を極める（第4〜5章）**  ',
  '   新NISA・投資信託・J-REIT・NTAAテクニカル分析・財務三表・PER/PBR/ROE・M&Aを公式と対比表で整理します。',
  '4. **フェーズ4：国際経済と最新時事で仕上げ（第10章）**  ',
  '   為替実務・国際機関・21世紀金融行動原則・ESG・新紙幣・AI半導体で全国大会レベルまで引き上げます。',
  '',
  '## 全10章・57単元 目次',
  '',
  '| 章 | テーマ | 単元数 | 語数 | 収録ファイル |',
  '| :---: | --- | :---: | :---: | --- |',
];

STUDY_CURRICULUM.forEach((ch, idx) => {
  const fname = CHAPTER_FILENAMES[idx];
  roadmapLines.push(
    `| 第${ch.chapterNumber}章 | **${ch.title.replace(/^第\d+章\s*/, '')}**<br>${ch.subtitle} | ${ch.units.length}単元 | 80語 | [${fname}](./${fname}) |`
  );
});

roadmapLines.push('');
roadmapLines.push('## 単元別 詳細インデックス（全57単元・800語）');
roadmapLines.push('');

STUDY_CURRICULUM.forEach((ch, idx) => {
  const fname = CHAPTER_FILENAMES[idx];
  roadmapLines.push(`### [${ch.title}](./${fname})`);
  for (const u of ch.units) {
    roadmapLines.push(`- **${u.title}**（${u.questionIds.length}語）：${u.summary}`);
  }
  roadmapLines.push('');
});

roadmapLines.push('---');
roadmapLines.push('');
roadmapLines.push('> **一括収録版**：全10章を1ファイルにまとめた完全版テキストは [エコノミクス甲子園_800語体系学習テキスト.md](../エコノミクス甲子園_800語体系学習テキスト.md) から閲覧・印刷できます。');
roadmapLines.push('> **オンライン／オフライン演習**：PWAアプリ（https://kentarourus.github.io/econ-koshien-minhaya/）の「体系学習」タブから、各単元を読んだ直後にその単元だけの早押し演習を開始できます。');

fs.writeFileSync(
  path.join(GUIDE_DIR, '00_全体ロードマップ・体系図.md'),
  roadmapLines.join('\n') + '\n',
  'utf8'
);

// 4. Write combined all-in-one textbook
const combinedLines = [
  '# エコノミクス甲子園 全800語 体系学習テキスト（完全版）',
  '',
  '全国高校生金融経済クイズ選手権「エコノミクス甲子園」対策 **全800語（全10章・57単元・全問異解答）** を体系的にまとめた完全版テキストです。',
  '',
  '## 目次',
  '',
  ...STUDY_CURRICULUM.map(
    (ch) => `- ${ch.title}（${ch.units.length}単元・80語）— ${ch.subtitle}`
  ),
  '',
  '---',
  '',
];

for (const ch of STUDY_CURRICULUM) {
  combinedLines.push(renderChapterMarkdown(ch, false));
  combinedLines.push('---');
  combinedLines.push('');
}

fs.writeFileSync(COMBINED_PATH, combinedLines.join('\n') + '\n', 'utf8');

console.log(`Generated 11 files in ${GUIDE_DIR} + combined textbook at ${COMBINED_PATH}`);
