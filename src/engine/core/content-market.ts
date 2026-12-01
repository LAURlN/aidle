/**
 * Content definitions for the market and the Launch Table (slice S6, GDD §2.7,
 * §5.5; owner answers #1 and #5). Re-exported from `content-m1.ts`.
 */
import type { AreaId, Cond, Id } from './types.ts';

/** A market segment (GDD §5.5). Each product sells in every open segment its form fits. */
export interface SegmentDef {
  id: Id;
  name: string;
  area: AreaId;
  /** Potential spend S(t) in $ per year at the reference price: [year, $] anchors, log-interpolated, held at the ends. */
  size: [number, number][];
  /** Reference price in $ per million tokens. With `b` = 0 (licences) everyone pays it and no tokens are served. */
  pref: number;
  /** Adoption threshold: A = σ((best real capability sold here − q0) / adoptWidth). */
  q0: number;
  /** Utility weights: quality over the bar (a) and price (b). */
  a: number;
  b: number;
  /** Focus axes whose shares make the fit; an axis with `when` counts only while it holds (agentic after tool use). */
  focus: { axis: Id; when?: Cond }[];
  /** The player may sell here once this unlock fired (an id without a row stays locked) and `when` holds. */
  unlock: Id;
  when?: Cond;
  /** Incidents per year at `MarketDef.incident.ref` tokens a year (GDD §3.9 `base_form`). */
  incident: number;
}

export type LaunchOptionKind = 'form' | 'price' | 'personality' | 'announce';

/**
 * A Launch Table option (GDD §5.5). One list, four kinds; each kind reads only
 * its own fields.
 */
export interface LaunchOptionDef {
  id: Id;
  name: string;
  kind: LaunchOptionKind;
  /** form: fit per segment it sells in; a segment missing here is not sold to. The first entry sets the price base. */
  fit?: Record<Id, number>;
  /** form: open once this unlock fired (an id without a row stays locked) and `when` holds. */
  unlock?: Id;
  when?: Cond;
  /** form: the model needs this RL method in its post-training stack. */
  needsRl?: Id;
  /** form: a licence: always the best model in the area, fixed fee, no serving, no product staff; revenue is licensing. */
  licence?: boolean;
  /** form: the personality choice applies (Chat). */
  personality?: boolean;
  /** price: price = mult × the form's base Pref. */
  mult?: number;
  /** price: added to the launch score. */
  score?: number;
  /** personality: utility added; incident risk ×; fit added per segment; Heat added at launch. */
  utility?: number;
  risk?: number;
  segFit?: Record<Id, number>;
  heat?: number;
  /** announce: launch-bonus multiplier; one-off cost as a share of the fair valuation. */
  bonus?: number;
  costShare?: number;
  /** announce: a launch scoring below `below` costs hype and board confidence. */
  flop?: { below: number; hype: number; board: number };
}

/** Which forms a rival lab sells and from when (GDD §5.7 specials). Read by the market only. */
export interface RivalProductsDef {
  /** Form ids, each from a calendar year (default: when the lab enters the area). */
  forms: { form: Id; from?: number }[];
  /** Extra fit per segment (Caveat's enterprise trust). */
  segFit?: Record<Id, number>;
  /** Each release cuts the reference price of its area's segments to `mult` × for `days` (Para's open weights). */
  prefCut?: { mult: number; days: number };
}

/** Market tuning (GDD §2.7). Without it the market is off. */
export interface MarketDef {
  /** Lab hype: the resource once `unlock` fired, else `neutral` (finance reads it the same way). */
  hype: { resource: Id; unlock: Id; neutral: number };
  /** A = σ((Q_best − q0) / adoptWidth). */
  adoptWidth: number;
  /** a × tanh((q − bar) / qualityWidth). */
  qualityWidth: number;
  /** hypeWeight × (hype − neutral) / neutral. */
  hypeWeight: number;
  /** fit = form fit + fitSlope × (focus share − fitPivot). */
  fitSlope: number;
  fitPivot: number;
  /** polish = −penalty × (1 − min(1, staff / (perProduct × live products))). */
  polish: { penalty: number; perProduct: number; staffStat: Id };
  /** Launch bonus to product hype: perScore × (score − pivot) × announce bonus, halving every `halfLifeDays`. Lab hype gets `labShare` × that bonus once. */
  launch: { perScore: number; pivot: number; halfLifeDays: number; labShare: number };
  /** Unserved demand per `step` (share) per month: hype and (forms in `heatForms`) Heat. */
  unserved: { step: number; hypePerMonth: number; heatPerMonth: number; heatForms: Id[] };
  /** Prices never count below this share of Pref in the logit (free models). */
  priceFloor: number;
  /** Incident rate per product = segment base × (tokens / ref)^0.5 × risk × (1 − safetyCut × coverage) × incident.mult. */
  incident: { ref: number; safetyCut: number };
  /** A scandal request (`req.models.scandal` = product id) costs this utility for `days`. */
  scandal: { utility: number; days: number };
  /** The launch report arrives this many in-game days after launch. */
  reportDays: number;
  /** Segment sizes follow the field (owner answer #1): S is read at the later of the date and the year the world standard reaches the field's best. */
  fieldYear: boolean;
  /** Area whose revenue share is `market.share.<area>`. */
  shareArea: AreaId;
  /** The unlock that opens the Launch Table (and product launches). */
  gates: { launch: Id };
}
