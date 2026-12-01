/**
 * Benchmarks (GDD §2.6, §5.6; S7). Score = 100 × σ((bench + focusAdj − mid) / w).
 * A benchmark activates in its year, or early when an earlier one in its area
 * retires (any model scores ≥ 95). The Intelligence Index is the mean over the
 * newest four live text benchmarks.
 *
 * [NEON] every name here is a placeholder parody.
 */
import type { BenchmarkDef } from '#engine/core/content.ts';

export const benchmarks: BenchmarkDef[] = [
  { id: 'b_imagenet', name: 'PictureNet', area: 'vision', axis: 'speed', mid: 18.0, w: 0.5, from: 2012 },
  { id: 'b_coco', name: 'ObjectBench', area: 'vision', axis: 'reasoning', mid: 19.5, w: 0.6, from: 2014 },
  { id: 'b_reading', name: 'ReadQuest', area: 'text', axis: 'reasoning', mid: 20.5, w: 0.5, from: 2018 },
  { id: 'b_trivia', name: 'Trivia Bowl', area: 'text', axis: 'reasoning', mid: 22.5, w: 0.6, from: 2019 },
  { id: 'b_knowledge', name: 'KnowItAll-57', area: 'text', axis: 'reasoning', mid: 24.0, w: 0.6, from: 2020 },
  { id: 'b_code', name: 'CodeEval', area: 'text', axis: 'coding', mid: 24.5, w: 0.5, from: 2021 },
  { id: 'b_gradeschool_math', name: 'Recess Math', area: 'text', axis: 'reasoning', mid: 24.8, w: 0.5, from: 2021 },
  { id: 'b_grad_science', name: 'PhD-ish Science', area: 'text', axis: 'reasoning', mid: 26.0, w: 0.5, from: 2023 },
  { id: 'b_comp_math', name: 'Olympiad-ish', area: 'text', axis: 'reasoning', mid: 26.0, w: 0.4, from: 2024 },
  { id: 'b_swe_agent', name: 'Ticket Closer', area: 'text', axis: 'agentic', mid: 26.3, w: 0.5, from: 2024 },
  { id: 'b_last_exam', name: 'Final Final Exam', area: 'text', axis: 'reasoning', mid: 27.5, w: 0.6, from: 2025 },
  { id: 'b_image_arena', name: 'Pixel Arena', area: 'image', axis: 'creative', mid: 23.0, w: 0.6, from: 2021 },
  { id: 'b_image_prompt', name: 'PromptGrid', area: 'image', axis: 'reasoning', mid: 24.0, w: 0.6, from: 2022 },
];
