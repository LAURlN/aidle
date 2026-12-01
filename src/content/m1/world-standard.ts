/**
 * World standard and field-state eras (GDD §2.6, §5.6; owner answer #1; S7).
 *
 * - `W_area(t)` stands in for what the field ships at a date even when the
 *   rivals lag. Rivals release around it by default and chase the player
 *   above it, so the bar can run ahead of the calendar.
 * - The field-state era (stat `field.era`) sets the calendar speed and the HUD
 *   era label. It moves when the field (anyone: rivals, the world standard or
 *   the player) reaches a capability, not on a date. The thresholds sit where
 *   W crosses them on the calendar's default era edges (2017.0 and ~2021.3),
 *   so a field that only follows history keeps the historical pace.
 *   S6 can add a `when` to a row (for example "a chat product is live").
 */
import type { FieldEraDef, WorldStandardDef } from '#engine/core/content.ts';

export const worldStandard: WorldStandardDef[] = [
  {
    id: 'vision',
    points: [
      [2012.0, 17.0],
      [2012.7, 17.7],
      [2013, 18.3],
      [2014, 19.2],
      [2015, 20.0],
      [2016, 20.6],
      [2017, 21.0],
      [2020, 21.5],
      [2025, 22.0],
    ],
  },
  {
    id: 'text',
    points: [
      [2017.5, 19.3],
      [2018.5, 20.5],
      [2019.2, 21.3],
      [2020.4, 23.5],
      [2021.5, 24.0],
      [2022.3, 24.4],
      [2023.2, 25.3],
      [2024.0, 25.7],
      [2025.0, 26.3],
      [2025.9, 26.8],
    ],
  },
  {
    id: 'image',
    points: [
      [2014, 18.0],
      [2018, 20.5],
      [2021, 22.5],
      [2022.6, 23.5],
      [2023.5, 24.0],
      [2025, 24.8],
    ],
  },
];

/** Era n is reached when the field's best benchmark capability in `area` reaches `cap` (any row for that era). */
export const fieldEras: FieldEraDef[] = [
  // Attention: vision saturates (W 21.0 on 1 Jan 2017) or anyone ships a usable text model.
  { era: 2, area: 'vision', cap: 21.0 },
  { era: 2, area: 'text', cap: 19.0 },
  // Chat Window: text reaches what the field had in early 2021.
  { era: 3, area: 'text', cap: 23.9 },
  // Era 4 (M2): past the end of the M1 table.
  { era: 4, area: 'text', cap: 27.0 },
];
