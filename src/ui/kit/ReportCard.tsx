/**
 * A report card (GDD §3.7 Reports): a headline number, then one row per cause
 * with its number, then an optional verdict line. Presentational only; panels
 * turn engine reports into these props (see `panels/lab-models/reports.tsx`).
 * Tone is always paired with a glyph or a sign, never colour alone.
 */
import k from './kit.module.css';
import css from './ReportCard.module.css';

export type ReportTone = 'good' | 'bad' | '';

export interface ReportRow {
  label: string;
  value: string;
  /** Short reason or comparison next to the value ("vs. forecast 17.20"). */
  note?: string;
  tone?: ReportTone;
}

export interface ReportCardProps {
  /** Small line above the title ("Run report · 14 Jan 2012"). */
  kicker: string;
  title: string;
  headline: { label: string; value: string; note?: string };
  rows: ReportRow[];
  /** One-line takeaway ("Consider a new base"). */
  verdict?: { text: string; tone: ReportTone };
  /** Shows a close button when given. */
  onDismiss?: () => void;
}

const GLYPH: Record<ReportTone, string> = { good: '▲', bad: '▼', '': '' };

export function ReportCard({ kicker, title, headline, rows, verdict, onDismiss }: ReportCardProps) {
  return (
    <article class={`${k['card']} ${css['report']}`} aria-label={`${kicker}: ${title}`}>
      <header class={css['head']}>
        <div>
          <span class={css['kicker']}>{kicker}</span>
          <h3>{title}</h3>
        </div>
        {onDismiss && (
          <button type="button" class={`${k['btn']} ${k['small']}`} onClick={onDismiss}>
            Close
          </button>
        )}
      </header>
      <p class={css['headline']}>
        <span class={css['hLabel']}>{headline.label}</span>
        <b class={k['num']}>{headline.value}</b>
        {headline.note && <span class={k['muted']}>{headline.note}</span>}
      </p>
      <dl class={css['rows']}>
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>
              <span class={k['num']} data-tone={r.tone || undefined}>
                {r.tone && <span aria-hidden="true">{GLYPH[r.tone]} </span>}
                {r.value}
              </span>
              {r.note && <span class={css['note']}>{r.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {verdict && (
        <p class={css['verdict']} data-tone={verdict.tone || undefined}>
          {verdict.tone && <span aria-hidden="true">{GLYPH[verdict.tone]} </span>}
          {verdict.text}
        </p>
      )}
    </article>
  );
}
