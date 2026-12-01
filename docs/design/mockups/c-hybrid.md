# c-hybrid: "Daylight hall"

## Palette

A lit engineering drawing, not a dark dashboard.

- Surfaces: raised-floor grey `#D7DEE2` (page), drawing sheet `#F4F6F7` (panels), hall interior `#E2E8EB`.
- Ink `#15212C` / `#4A5865` / `#7C8994`, rules `#C1CAD0`, racks `#26323D`.
- Split colours, which also tint the racks: Cobalt `#2443C8` (Train, your run and models), amber `#E09400` (Serve), teal `#0A9273` (Research), plum `#B24F8F` (Safety).
- Raceway yellow `#F3C11B` marks what is routed to you: the decision tray, badges and the Series C bar.
- Heat red `#D2452A` is the only red.

## Dark theme

The same drawing in light ink on a graphite sheet. Surfaces are neutral with a trace of warmth, never blue or violet; no glows or glass.

- Surfaces: page `#121313`, sheet `#1C1D1D`, raised `#252626`, hall interior `#2B2C2B` (lighter than the sheet so the near-black racks `#0D0E0E` read as objects).
- Ink `#ECEAE6` / `#ABA8A3` / `#7E7B77`, rules `#3A3B3A`. Walls, ground line and units stay ink, so line work flips to light; hatching and floor perforation are dim greys.
- Split: Train `#5E8BF0`, Serve `#EBA92A`, Research `#2FBF95`, Safety `#E08CC0` (Okabe–Ito hues), all labelled in near-black at 5.6:1 or better.
- Raceway `#F3C11B` unchanged, raceway-deep `#D9A90E`; Heat `#F0694B` stays the only red.
- Switch: the header sun (moon when dark). Default follows the OS; a click is saved in `localStorage` (`aidle-theme`); `?theme=dark|light` forces a theme without saving.

## Type

Archivo on its width axis: wide (115–122%) for headings, condensed (84–86%) for chart labels. All numbers use tabular figures. Spline Sans Mono is reserved for model output.

## Hero

A section drawing whose chart x-axis is the datacenter roof.

- **Chart:** Chatterbox 4's loss draws solid against the dashed scaling-law forecast, with the gap tinted and checkpoint pips on the roofline.
- **Hall A:** each of the 184 A100 nodes is coloured by the Split and changes as you drag it.
- **Annex:** holds the engineers, with the Corpus Garden on its roof.

## Frontier (Lab sub-tab)

The all-time Curve from mockup A, redrawn as a drawing sheet. It has its own tab so the Training view stays uncrowded; `?tab=frontier` opens it directly.

- **Chart:** effective training FLOP (log) since 2018. Halcyon's frontier is the thick cobalt step line, past runs are faint dots, and rivals are thin ink step lines told apart by marker shape (triangle Ajar, square PondMind, diamond Caveat, ring Para, inverted triangle DeepSeep). The forecast is dashed, the area after "now" is hatched, and Chatterbox 4 climbs live to its dashed target.
- **10²⁴:** the line stays dashed and "unclaimed" until the run crosses it, then turns solid cobalt and is labelled Halcyon 2022.
- **Straw:** DeepSeep's striped straw drinks from Chatterbox 3. It thickens when you hover "Familiar refusal." and fades once you rate-limit them.
- **Series C:** hovering a valuation draws its bar across the chart and says how far short Chatterbox 4 falls.
- **Rivals column:** ranked by C with a crown on #1 and your row tinted. Hovering a row highlights that lab's line. It sits beside the chart on desktop and below it on phones.

## Proudest choices

1. **A checkpoint sample pinned to the curve's head.** The haiku improves as loss falls.
2. **Solid is real, dashed is projected, everywhere:** forecast, target, empty rack slots, unbought fabric, Series C bar.
3. **Rows point at the building.** Hovering one highlights its place in the drawing. On mobile, decisions dock as a peeking bottom sheet above the tab bar, so the hero never pushes them off screen.

The mobile PNG is Playwright's iPhone 13 viewport, 390×664.
