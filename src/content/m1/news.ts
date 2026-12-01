/**
 * Ticker lines (GDD §3.9). Conditions follow the state of the field, not the date.
 *
 * [NEON] every line in this file is a placeholder.
 */
import type { NewsDef } from '#engine/core/content.ts';

export const newsLines: NewsDef[] = [
  { id: 'nw_board_seat', text: 'Investors take a seat at {lab}.', when: { stat: 'board.seats', gte: 1 } },
  { id: 'nw_heat_high', text: 'Lawmakers ask what {lab} is building.', when: { res: 'heat', gte: 50 } },
  { id: 'nw_incident', text: '{lab} apologises for a chatbot answer.', when: { flag: 'world.seen.embarrassment' } },
];
