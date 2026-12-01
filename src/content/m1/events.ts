/**
 * Decision events (GDD §5.9) and the world outcomes their choices ask for.
 * A choice that needs a roll, a delay or a gauge move sets
 * `req.world.outcome.<id>`; other systems' actions use their own request flags
 * (decisions D18). Every default choice is free and needs nothing.
 *
 * Cooldowns are sim seconds: an in-game year is ~30 min in Era 2 and ~45 min in Era 3.
 * Events that need S6 stats (capacity crunch, sycophancy) come with S6.
 *
 * [NEON] every title, text, label and log line in this file is a placeholder.
 */
import type { EventDef, WorldOutcomeDef } from '#engine/core/content.ts';
import type { Cond } from '#engine/core/types.ts';

const YEAR_SEC = 1800;
const ERA3_YEAR_SEC = 2700;
const out = (id: string): { setFlag: string } => ({ setFlag: `req.world.outcome.${id}` });
const clear = (card: string): { setFlag: string; value: boolean } => ({ setFlag: card, value: false });
/** Non-urgent cards wait for the `decisions` row: no card before the first offer (GDD §4.1). */
const after = (...when: Cond[]): Cond => ({ all: [{ unlocked: 'decisions' }, ...when] });
const year = (gte: number): Cond => ({ stat: 'time.year', gte });
const before = (lte: number): Cond => ({ stat: 'time.year', lte });
const card = (flag: string): Cond => ({ flag, eq: true });

export const worldOutcomes: WorldOutcomeDef[] = [
  { id: 'glyph_decline', label: 'Turned down Glyph', morale: 5 },
  { id: 'glyph_partner', label: 'Glyph partnership', cash: { fixed: 2_000_000 }, log: 'Glyph wired the partnership money.' },
  { id: 'angel_accept', label: 'Angel money', cash: { fixed: 1_000_000 }, send: { 'req.finance.dilute': 0.1 }, log: 'An angel bought 10 % of the lab.' },
  { id: 'conference_present', label: 'Conference talk', hype: 3, spend: { res: 'insight', share: 0.1 }, mods: [{ stat: 'hype.launchMult', op: 'inc', value: 0.5, days: 365, label: 'Conference talk' }] },
  { id: 'gpu_wait', label: 'Waited out the boom', mods: [{ stat: 'fleet.priceMult', op: 'mul', value: 1.5, days: 180, label: 'GPU boom' }] },
  { id: 'poach_counter', label: 'Counter-offer', cash: { mult: -1.5, base: 'salary' } },
  { id: 'poach_let_go', label: 'Let them go', send: { 'req.staff.quit': 1, 'req.models.rivalBoost': 0.05 } },
  { id: 'staged_staged', label: 'Staged release', heat: -3, hype: 5 },
  { id: 'staged_full', label: 'Full release', heat: 3, hype: 8 },
  { id: 'defense_sign', label: 'Defense contract', heat: 5, morale: -10, mods: [{ stat: 'income.licensing', op: 'flat', value: 0.25, base: 'payroll', days: 1095, label: 'Defense contract' }] },
  { id: 'defense_decline', label: 'Declined the contract', morale: 5 },
  { id: 'ethics_form', label: 'Ethics board', heat: -5, cash: { fixed: -500_000 } },
  { id: 'ethics_skip', label: 'No ethics board', heat: 2 },
  { id: 'scandal_patch', label: 'Apologised and patched', mods: [{ stat: 'incident.mult', op: 'mul', value: 0.8, days: 30, label: 'Post-scandal patch' }] },
  { id: 'scandal_stonewall', label: 'Stonewalled the press', heat: 5, send: { 'req.world.outcome.stonewall_backlash': true } },
  { id: 'stonewall_backlash', label: 'Stonewall backlash', chance: 0.3, hype: -5, log: 'The stonewalling made it worse.' },
  { id: 'breach_disclose', label: 'Disclosed the breach', heat: 5, board: 3 },
  { id: 'breach_quiet', label: 'Quiet fix came out', chance: 0.4, delayDays: 120, heat: 20, log: 'Reporters found the breach we kept quiet.' },
  { id: 'expose_own', label: 'Owned the benchmark gap', hype: -8, morale: 3 },
  { id: 'expose_deny', label: 'Denied the exposé', chance: 0.5, hype: -15, heat: 6, board: -8, log: 'The denial fell apart.' },
  { id: 'distill_kyc', label: 'Know-your-customer checks', log: 'API customers now verify who they are.' },
  { id: 'distill_sue', label: 'Sued the distiller', heat: 2, cash: { fixed: -5_000_000 } },
  { id: 'lawsuit_settle', label: 'Settled the lawsuit', cash: { mult: -2e-6, base: 'scraped' } },
  { id: 'lawsuit_fight', label: 'Fought the lawsuit', chance: 0.5, log: 'We won the data lawsuit.', otherwise: 'lawsuit_lose' },
  { id: 'lawsuit_lose', label: 'Lost the lawsuit', heat: 8, cash: { mult: -4e-6, base: 'scraped' }, log: 'We lost the data lawsuit.' },
  { id: 'talent_match', label: 'Matched rival offers', mods: [{ stat: 'cost.payroll', op: 'mul', value: 1.2, days: 365, label: 'Talent war' }] },
  { id: 'talent_dont', label: 'Did not match', send: { 'req.staff.quitShare': 0.1 } },
  { id: 'letter_sign', label: 'Signed the open letter', heat: -10, ifSeat: { seat: 'growth_hawk', board: -5 } },
  { id: 'senate_respond', label: 'Answered the Senate', heat: -8, cash: { fixed: -1_000_000 } },
  { id: 'senate_ignore', label: 'Ignored the Senate', heat: 5 },
  { id: 'leak_investigate', label: 'Leak investigation', morale: -3, cash: { mult: -2, base: 'salary' } },
  { id: 'leak_ignore', label: 'Ignored the leak', send: { 'req.models.rivalBoost': 0.1 } },
  { id: 'ouster_fight', label: 'Fought the board', chanceStat: 'board.confidence', chanceDiv: 30, board: 10, log: 'You won the board vote.', otherwise: 'ousted' },
  { id: 'ousted', label: 'Ousted', ousterOnly: true, ending: 'ousted' },
];

export const worldEvents: EventDef[] = [
  {
    id: 'ev_glyph_offer',
    title: 'Glyph wants to buy you',
    text: 'Glyph offers to buy the lab, or to partner on vision.',
    trigger: { when: after(before(2016)), ratePerHour: 3, once: true },
    important: true,
    timeoutSec: 180,
    defaultChoice: 'decline',
    choices: [
      { id: 'decline', label: 'Decline', detail: 'Morale +5.', effects: [out('glyph_decline')] },
      { id: 'partner', label: 'Partner on vision', detail: '+$2M.', effects: [out('glyph_partner')] },
      { id: 'sell', label: 'Sell the lab', detail: 'This ends the game.', effects: [{ setFlag: 'req.game.end', value: 'acquired' }] },
    ],
  },
  {
    id: 'ev_angel',
    title: 'An angel investor calls',
    text: 'Runway is short. An angel offers $1M for 10 %.',
    trigger: { when: after(before(2016), { stat: 'finance.runwayMo', lte: 6 }), ratePerHour: 1 },
    cooldownSec: YEAR_SEC,
    timeoutSec: 120,
    defaultChoice: 'accept',
    choices: [
      { id: 'accept', label: 'Accept', detail: '+$1M, your stake −10 %.', effects: [out('angel_accept')] },
      { id: 'decline', label: 'Decline', effects: [] },
    ],
  },
  {
    id: 'ev_conference',
    title: 'Conference invitation',
    text: 'A big conference wants a talk from the lab.',
    trigger: { when: after({ unlocked: 'world_hub' }, before(2018)), ratePerHour: 0.5 },
    cooldownSec: YEAR_SEC,
    timeoutSec: 120,
    defaultChoice: 'skip',
    choices: [
      { id: 'present', label: 'Present', detail: 'Costs 10 % of Insight. Launch buzz +50 % for a year.', effects: [out('conference_present')] },
      { id: 'skip', label: 'Skip it', effects: [] },
    ],
  },
  {
    id: 'ev_loss_spike',
    title: 'Loss spike',
    text: 'The loss curve jumped on the big run.',
    trigger: { when: after({ stat: 'train.jobs', gte: 1 }), ratePerHour: 0.4, boost: { when: { stat: 'train.yolo', gte: 1 }, mult: 4 } },
    cooldownSec: 600,
    important: true,
    timeoutSec: 120,
    defaultChoice: 'rollback',
    choices: [
      { id: 'rollback', label: 'Roll back', detail: 'Lose 15 % of the progress.', effects: [{ setFlag: 'req.models.rollback' }] },
      { id: 'push_on', label: 'Push on', detail: 'Half the time, the run ends 0.2 C lower.', effects: [{ setFlag: 'req.models.pushOn' }] },
    ],
  },
  {
    id: 'ev_gpu_boom',
    title: 'GPU boom',
    text: 'Everyone wants cards. Prices are about to climb.',
    trigger: { when: after({ any: [{ all: [year(2017.5), before(2018.5)] }, { all: [year(2021), before(2022)] }] }), ratePerHour: 0.5 },
    cooldownSec: 3 * YEAR_SEC,
    timeoutSec: 120,
    defaultChoice: 'wait',
    choices: [
      { id: 'buy_now', label: 'Buy now', detail: 'Lock today’s price for this quarter.', effects: [{ log: 'We locked this quarter’s card prices.' }] },
      { id: 'wait', label: 'Wait', detail: 'Card prices ×1.5 for 180 days.', effects: [out('gpu_wait')] },
    ],
  },
  {
    id: 'ev_poach',
    title: 'A rival is poaching',
    text: 'A rival made one of your researchers an offer.',
    trigger: { when: after({ stat: 'staff.research', gte: 5 }), ratePerHour: 0.4 },
    cooldownSec: YEAR_SEC / 2,
    timeoutSec: 120,
    defaultChoice: 'let_go',
    choices: [
      { id: 'counter', label: 'Counter', detail: 'A one-off 1.5 × salary.', effects: [out('poach_counter')] },
      { id: 'let_go', label: 'Let them go', detail: 'One researcher leaves; a rival’s next release gets better.', effects: [out('poach_let_go')] },
    ],
  },
  {
    id: 'ev_staged_release',
    title: 'How do we release it?',
    text: 'Our new text model is well past the bar.',
    trigger: { when: after(year(2018.5), { stat: 'lab.benchGap.text', gte: 0.2 }), ratePerHour: 1, once: true },
    timeoutSec: 120,
    defaultChoice: 'staged',
    choices: [
      { id: 'staged', label: 'Staged', detail: 'Heat −3, hype +5.', effects: [out('staged_staged')] },
      { id: 'full', label: 'All at once', detail: 'Hype +8, Heat +3.', effects: [out('staged_full')] },
      { id: 'private', label: 'Keep it private', effects: [] },
    ],
  },
  {
    id: 'ev_defense_contract',
    title: 'Defense contract',
    text: 'The military wants a contract.',
    trigger: { when: after(year(2018), { stat: 'staff.total', gte: 20 }), ratePerHour: 0.3, once: true },
    important: true,
    timeoutSec: 180,
    defaultChoice: 'decline',
    choices: [
      { id: 'sign', label: 'Sign', detail: 'A quarter of payroll a year for 3 years. Morale −10, Heat +5.', effects: [out('defense_sign')] },
      { id: 'decline', label: 'Decline', detail: 'Morale +5.', effects: [out('defense_decline')] },
    ],
  },
  {
    id: 'ev_ethics_board',
    title: 'An ethics board?',
    text: 'The board suggests an outside ethics board.',
    trigger: { when: after({ unlocked: 'board' }), ratePerHour: 0.3, once: true },
    timeoutSec: 120,
    defaultChoice: 'skip',
    choices: [
      { id: 'form', label: 'Form one', detail: '−$500k, Heat −5.', effects: [out('ethics_form')] },
      { id: 'skip', label: 'Skip it', detail: 'Heat +2.', effects: [out('ethics_skip')] },
    ],
  },
  {
    id: 'ev_scandal',
    title: 'Scandal',
    text: 'One of our products is in the news for the wrong reasons.',
    trigger: { when: card('world.card.scandal'), ratePerHour: 3600 },
    important: true,
    timeoutSec: 180,
    defaultChoice: 'patch',
    choices: [
      { id: 'patch', label: 'Apologise and patch', detail: 'Incident risk ×0.8 for 30 days.', effects: [clear('world.card.scandal'), out('scandal_patch')] },
      { id: 'stonewall', label: 'Stonewall', detail: 'Heat +5; it may get worse.', effects: [clear('world.card.scandal'), out('scandal_stonewall')] },
    ],
  },
  {
    id: 'ev_breach',
    title: 'Breach',
    text: 'Someone got into our systems.',
    trigger: { when: card('world.card.breach'), ratePerHour: 3600 },
    important: true,
    timeoutSec: 180,
    defaultChoice: 'disclose',
    choices: [
      { id: 'disclose', label: 'Disclose', detail: 'Heat +5, board +3.', effects: [clear('world.card.breach'), out('breach_disclose')] },
      { id: 'quiet', label: 'Fix it quietly', detail: '40 % chance it comes out later: Heat +20.', effects: [clear('world.card.breach'), out('breach_quiet')] },
    ],
  },
  {
    id: 'ev_bench_expose',
    title: 'Benchmark exposé',
    text: 'A blogger shows our scores beat what the model can really do.',
    trigger: { when: after({ stat: 'world.benchInflation', gte: 0.2 }), ratePerHour: 0.5 },
    cooldownSec: ERA3_YEAR_SEC,
    important: true,
    timeoutSec: 180,
    defaultChoice: 'own',
    choices: [
      { id: 'own', label: 'Own it', detail: 'Hype −8, morale +3.', effects: [out('expose_own')] },
      { id: 'deny', label: 'Deny it', detail: 'Half the time: hype −15, Heat +6, board −8.', effects: [out('expose_deny')] },
    ],
  },
  {
    id: 'ev_distill_caught',
    title: 'Caught distilling',
    text: 'A rival trained on our API’s answers.',
    trigger: { when: card('world.card.distill'), ratePerHour: 1 },
    timeoutSec: 120,
    defaultChoice: 'kyc',
    choices: [
      { id: 'kyc', label: 'Require ID checks', effects: [clear('world.card.distill'), out('distill_kyc')] },
      { id: 'sue', label: 'Sue', detail: '−$5M, Heat +2.', effects: [clear('world.card.distill'), out('distill_sue')] },
      { id: 'shrug', label: 'Shrug', effects: [clear('world.card.distill')] },
    ],
  },
  {
    id: 'ev_data_lawsuit',
    title: 'Data lawsuit',
    text: 'Publishers sue over the text we crawled.',
    trigger: { when: after(year(2022.5), { stat: 'data.scrapedShare', gte: 0.5 }, { res: 'heat', gte: 20 }), ratePerHour: 0.3 },
    cooldownSec: 2 * ERA3_YEAR_SEC,
    important: true,
    timeoutSec: 180,
    defaultChoice: 'settle',
    choices: [
      { id: 'settle', label: 'Settle', detail: '$2 per million scraped tokens.', effects: [out('lawsuit_settle')] },
      { id: 'fight', label: 'Fight it', detail: 'Win half the time; lose and pay double, Heat +8.', effects: [out('lawsuit_fight')] },
    ],
  },
  {
    id: 'ev_talent_war',
    title: 'Talent war',
    text: 'Rivals are doubling offers to our researchers.',
    trigger: { when: after(year(2023), { stat: 'staff.research', gte: 30 }), ratePerHour: 0.3 },
    cooldownSec: ERA3_YEAR_SEC,
    important: true,
    timeoutSec: 180,
    defaultChoice: 'match',
    choices: [
      { id: 'match', label: 'Match', detail: 'Payroll +20 % for a year.', effects: [out('talent_match')] },
      { id: 'dont', label: 'Don’t match', detail: 'A tenth of the researchers leave.', effects: [out('talent_dont')] },
    ],
  },
  {
    id: 'ev_open_letter',
    title: 'Open letter',
    text: 'Researchers ask labs to pause the biggest runs.',
    trigger: { when: after(year(2023), { res: 'heat', gte: 30 }), ratePerHour: 0.5, once: true },
    timeoutSec: 120,
    defaultChoice: 'dont',
    choices: [
      { id: 'sign', label: 'Sign', detail: 'Heat −10. A Growth Hawk on the board won’t like it.', effects: [out('letter_sign')] },
      { id: 'dont', label: 'Don’t sign', effects: [] },
    ],
  },
  {
    id: 'ev_senate_letter',
    title: 'Letter from the Senate',
    text: 'Senators want answers about our models.',
    trigger: { when: after({ res: 'heat', gte: 50 }), ratePerHour: 0.5 },
    cooldownSec: ERA3_YEAR_SEC,
    timeoutSec: 120,
    defaultChoice: 'respond',
    choices: [
      { id: 'respond', label: 'Respond in detail', detail: '−$1M, Heat −8.', effects: [out('senate_respond')] },
      { id: 'ignore', label: 'Ignore it', detail: 'Heat +5.', effects: [out('senate_ignore')] },
    ],
  },
  {
    id: 'ev_leak',
    title: 'The weights leaked',
    text: 'Our weights are on a torrent site.',
    trigger: { when: card('world.card.leak'), ratePerHour: 60 },
    timeoutSec: 120,
    defaultChoice: 'investigate',
    choices: [
      { id: 'investigate', label: 'Investigate', detail: 'Two salaries, morale −3.', effects: [clear('world.card.leak'), out('leak_investigate')] },
      { id: 'ignore', label: 'Ignore it', detail: 'Rivals’ next release gets better.', effects: [clear('world.card.leak'), out('leak_ignore')] },
    ],
  },
  {
    id: 'ev_board_warning',
    title: 'The board is worried',
    text: 'The board wants a plan.',
    trigger: { when: after({ unlocked: 'board' }, { stat: 'board.confidence', lte: 30 }), ratePerHour: 2 },
    cooldownSec: YEAR_SEC / 2,
    important: true,
    timeoutSec: 180,
    defaultChoice: 'plan',
    choices: [
      { id: 'plan', label: 'Present a plan', effects: [{ log: 'You walked the board through the plan.' }] },
      { id: 'cut', label: 'Cut costs', detail: 'Lay off a tenth of the staff.', effects: [{ setFlag: 'req.staff.layoff', value: 0.1 }] },
    ],
  },
  {
    id: 'ev_ouster',
    title: 'The board moves against you',
    text: 'The board has the votes to replace you.',
    trigger: { when: { stat: 'board.ouster', gte: 1 }, ratePerHour: 5 },
    cooldownSec: ERA3_YEAR_SEC,
    important: true,
    timeoutSec: 300,
    defaultChoice: 'fight',
    choices: [
      { id: 'fight', label: 'Fight', detail: 'Your odds: board confidence ÷ 30.', effects: [out('ouster_fight')] },
      { id: 'step_down', label: 'Step down', detail: 'This ends the game.', effects: [out('ousted')] },
    ],
  },
  {
    id: 'ev_promise_due',
    title: 'A promise is due',
    text: 'The model we promised investors isn’t there yet.',
    trigger: { when: { all: [{ stat: 'finance.promiseDueDays', gte: 0.01 }, { stat: 'finance.promiseDueDays', lte: 60 }] }, ratePerHour: 2 },
    cooldownSec: 600,
    important: true,
    timeoutSec: 180,
    defaultChoice: 'extend',
    choices: [
      { id: 'rush', label: 'Rush a run', effects: [{ log: 'We’re rushing a run to make the bar.' }] },
      { id: 'extend', label: 'Ask for an extension', detail: '+90 days, board −5.', effects: [{ setFlag: 'req.finance.extendPromise' }] },
    ],
  },
];
