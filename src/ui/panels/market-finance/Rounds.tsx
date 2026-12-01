/**
 * Funding (GDD §2.3, §3.2): the Era 2 offer, the Hype Debt round builder
 * (valuation multiple × dilution, showing the raise, ownership after and the
 * bar each choice sets), open promises and the last funding report.
 * [NEON] all copy here is placeholder.
 */
import { useState } from 'preact/hooks';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { promiseBar } from '#engine/systems/finance/formula.ts';
import { capToAiIndex } from '#engine/systems/models/bench.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import css from './finance.module.css';

/** Round state read as one flat string array (cheap to compare), then parsed. */
function useRoundState(): { credit: boolean; hype: boolean; ready: boolean; nextDay: number; v: number; own: number; lastPost: number; leads: string[] } {
  const flat = useView(
    (g) => {
      const fin = g.content.tuning.finance;
      const s = g.state.finance;
      const last = s.rounds.at(-1);
      return [
        String(!!fin && isUnlocked(g.state, fin.creditUnlock)),
        String(!!fin && isUnlocked(g.state, fin.hypeDebtUnlock)),
        String(g.stat('finance.roundReady') === 1),
        String(last ? last.day + (fin?.rounds.minGapDays ?? 0) : 0),
        String(g.stat('finance.valuation')),
        String(s.ownership),
        String(s.lastPost),
        ...s.offeredLeads,
      ];
    },
    [],
    shallowEq,
  ).value;
  const [credit, hype, ready, nextDay, v, own, lastPost, ...leads] = flat;
  return { credit: credit === 'true', hype: hype === 'true', ready: ready === 'true', nextDay: Number(nextDay), v: Number(v), own: Number(own), lastPost: Number(lastPost), leads };
}

function Offer({ v, own, ready, nextDay }: { v: number; own: number; ready: boolean; nextDay: number }) {
  const d = game().content.tuning.finance?.rounds.offerDilution ?? 0;
  return (
    <div class={css['offer']}>
      <p>
        Investors offer <b>{fmt.unit('money', d * v)}</b> for {fmt.pct(d)} of the lab, valuing it at {fmt.unit('money', v)}. Your stake goes from {fmt.pct(own)} to{' '}
        {fmt.pct(own * (1 - d))}.
      </p>
      <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={!ready} onClick={() => command('finance/acceptOffer', {})} data-testid="accept-offer">
        Take the round
      </button>
      {!ready && <p class={k['muted']}>Next round from {fmt.day(nextDay, game().content)}.</p>}
    </div>
  );
}

function Builder({ v, own, ready, nextDay, lastPost, leads }: { v: number; own: number; ready: boolean; nextDay: number; lastPost: number; leads: string[] }) {
  const g = game();
  const fin = g.content.tuning.finance;
  const [pick, setPick] = useState<[number, number] | null>(null);
  const [lead, setLead] = useState('');
  if (!fin) return null;
  const { multiples, dilutions } = fin.rounds;
  const [mk, dil] = pick ?? [1, dilutions[0] ?? 0.1];
  const post = mk * v;
  const bar = mk > 1 ? promiseBar(g.content, fin, g.state.time.day, mk, (s) => g.stat(s)) : 0;
  const barAi = bar > 0 ? capToAiIndex(g.content, g.state.models.bench, 'text', bar) : 0;
  const leadName = (id: string): string => g.content.byId.boardSeats.get(id)?.name ?? id;
  const needLead = leads.length > 0;
  return (
    <div class={css['builder']}>
      <table class={css['grid']}>
        <caption class="sr-only">Raise by valuation multiple and dilution</caption>
        <thead>
          <tr>
            <th scope="col">Valuation</th>
            {dilutions.map((d) => (
              <th key={d} scope="col">
                {fmt.pct(d)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {multiples.map((m) => (
            <tr key={m.id}>
              <th scope="row">
                {m.name} <span class={k['muted']}>{fmt.mult(m.k)}</span>
              </th>
              {dilutions.map((d) => (
                <td key={d}>
                  <button type="button" aria-pressed={pick?.[0] === m.k && pick[1] === d} onClick={() => setPick([m.k, d])}>
                    {fmt.moneyShort(d * m.k * v)}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div class={css['pickInfo']} data-testid={pick ? 'round-preview' : undefined}>
        {pick ? (
          <>
            <p>
              Raise <b>{fmt.unit('money', dil * post)}</b> at {fmt.unit('money', post)} post-money. Your stake: {fmt.pct(own)} → {fmt.pct(own * (1 - dil))}.
            </p>
            {mk > 1 && (
              <p>
                <span aria-hidden="true">◌ </span>Promise: ship a text model scoring AI Index {fmt.ai(barAi)} within a year.
              </p>
            )}
            {lastPost > 0 && post < lastPost && (
              <p>
                <span aria-hidden="true">▼ </span>Down round: below the last {fmt.unit('money', lastPost)}. Morale and the board will take it badly.
              </p>
            )}
            {needLead && (
              <fieldset class={k['seg']}>
                <legend class="sr-only">Lead investor</legend>
                {leads.map((id) => (
                  <button key={id} type="button" aria-pressed={lead === id} onClick={() => setLead(id)}>
                    {leadName(id)}
                  </button>
                ))}
              </fieldset>
            )}
          </>
        ) : (
          <p class={k['muted']}>Pick a valuation and dilution cell above to preview the round.</p>
        )}
      </div>
      <button
        type="button"
        class={`${k['btn']} ${k['primary']}`}
        disabled={!ready || !pick || (needLead && !leads.includes(lead))}
        onClick={() => {
          if (command('finance/raise', { k: mk, dilution: dil, lead: needLead ? lead : '' }).ok) setPick(null);
        }}
      >
        Close the round
      </button>
      {!ready && <p class={k['muted']}>Next round from {fmt.day(nextDay, g.content)}.</p>}
    </div>
  );
}

function History() {
  // Newest first: [date, raised, post, dilution, vFair, revenue, premium, fleet, promise]
  const flat = useView(
    (g) =>
      g.state.finance.rounds
        .toReversed()
        .slice(0, 3)
        .flatMap((r) => [
          fmt.day(r.day, g.content),
          fmt.unit('money', r.raised),
          fmt.unit('money', r.post),
          fmt.pct(r.dilution),
          fmt.unit('money', r.vFair),
          fmt.unit('money', r.partRevenue),
          fmt.unit('money', r.partPremium),
          fmt.unit('money', r.partFleet),
          r.status === '' ? '' : `${r.status === 'kept' ? '✓ kept' : r.status === 'missed' ? '✗ missed' : '◌ open'}: AI Index ${fmt.ai(capToAiIndex(g.content, g.state.models.bench, 'text', r.bar))} by ${fmt.day(r.dueDay, g.content)}`,
        ]),
    [],
    shallowEq,
  ).value;
  if (flat.length === 0) return null;
  const rows: string[][] = [];
  for (let i = 0; i + 8 < flat.length; i += 9) rows.push(flat.slice(i, i + 9));
  return (
    <ul class={css['history']}>
      {rows.map(([day, raised, post, dil, vFair, rev, prem, fleet, promise]) => (
        <li key={day}>
          <b>
            {day}: raised {raised} for {dil} at {post}
          </b>
          <span class={k['muted']}>
            Fair value {vFair} = revenue {rev} + frontier premium {prem} + fleet {fleet}
          </span>
          {promise && <span>{promise}</span>}
        </li>
      ))}
    </ul>
  );
}

export function Rounds() {
  const r = useRoundState();
  return (
    <section class={k['card']} aria-label="Funding">
      <div class={k['cardHead']}>
        <h3>Funding</h3>
        <span class={k['muted']}>stake {fmt.pct(r.own)}</span>
      </div>
      <div class={css['body']}>
        {!r.credit && <p class={k['muted']}>No investors are calling yet.</p>}
        {r.credit && !r.hype && <Offer v={r.v} own={r.own} ready={r.ready} nextDay={r.nextDay} />}
        {r.hype && <Builder v={r.v} own={r.own} ready={r.ready} nextDay={r.nextDay} lastPost={r.lastPost} leads={r.leads} />}
        <History />
      </div>
    </section>
  );
}
