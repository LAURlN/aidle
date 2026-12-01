/** World › Heat view helpers: source names, ordering, and incident marks on the sparkline. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { heatBand, incidentPoints, sourceName, sources } from '#ui/panels/world-heat/data.ts';

const MONTH = 365 / 12;

describe('Heat view', () => {
  it('names sources from severities, outcomes, seats, then the named list', () => {
    expect(sourceName(content, 'scandal')).toBe('Scandal');
    expect(sourceName(content, 'senate_ignore')).toBe('Ignored the Senate');
    expect(sourceName(content, 'sovereign_fund')).toBe('Sovereign Fund');
    expect(sourceName(content, 'other')).toBe('Other news');
    expect(sourceName(content, 'nope')).toBe('nope');
  });

  it('orders sources by size and drops the faded ones', () => {
    expect(sources({ a: 2, b: -6, c: 0.1 })).toEqual([
      ['b', -6],
      ['a', 2],
    ]);
  });

  it('places incidents on the month they happened, dropping older ones', () => {
    const incidents = [
      { day: 0, severity: 'scandal' },
      { day: 10 * MONTH + 3, severity: 'breach' },
      { day: 12 * MONTH + 1, severity: 'embarrassment' },
    ];
    // 4 points ending in month 12: months 9, 10, 11, 12.
    expect(incidentPoints(incidents, 4, 12)).toEqual([
      { i: 1, severity: 'breach' },
      { i: 3, severity: 'embarrassment' },
    ]);
  });

  it('bands pair the number with a word', () => {
    expect([0, 10, 30, 60].map(heatBand)).toEqual(['calm', 'noticed', 'hot', 'boiling']);
  });
});
