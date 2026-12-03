import type { CategoryId } from '../types/quiz';
import { CURRICULUM_PART_1 } from './curriculum/part1.ts';
import { CURRICULUM_PART_2 } from './curriculum/part2.ts';

export interface ComparisonTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface StudyUnit {
  id: string;
  title: string;
  summary: string;
  questionIds: number[];
}

export interface StudyChapter {
  chapterNumber: number;
  categoryId: CategoryId;
  title: string;
  subtitle: string;
  overview: string;
  flowSteps: string[];
  mermaidDiagram: string;
  keyComparisons: ComparisonTable[];
  examTips: string[];
  units: StudyUnit[];
}

export const STUDY_CURRICULUM: StudyChapter[] = [
  ...CURRICULUM_PART_1,
  ...CURRICULUM_PART_2,
];
