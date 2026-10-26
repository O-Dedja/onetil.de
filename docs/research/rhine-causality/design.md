# Proposed causal design — not an estimated result

## Hypothesis and graph

Restrictions may interrupt fuel deliveries, deplete usable stocks and change
plant generation. Stocks, alternate transport and market dispatch can buffer the
effect. A restriction may therefore have no measurable generation consequence.

The graph below is an explicit hypothesis graph. Its edges are assumptions to
investigate, not empirical findings.

```mermaid
flowchart LR
  W[Weather] --> L[River level]
  L --> T[Navigation restriction]
  T --> F[Fuel deliveries]
  F --> I[Post-event fuel stocks]
  I --> Y[Unit generation]
  L --> C[Cooling constraints]
  W --> C
  C --> Y
  W --> D[Electricity demand and renewable output]
  D --> Y
  P[Fuel markets and dispatch conditions] --> Y
  B[Pre-event stocks and transport alternatives] --> Y
  B --> F
```

River level is not automatically a valid instrument for shipping: it also
changes cooling conditions, while weather changes demand and renewable output.
The desired shipping path must be separated from those alternative paths.

## Population and outcome

- Unit of observation: a versioned generating-unit identifier and an interval
  with explicit UTC start/end, plus local calendar labels where needed.
- Proposed historical search window: 2015–2025, subject to outcome coverage,
  regulatory-version and unit-status validation. Do not choose the final window
  after seeing effect estimates.
- Candidate primary outcome: cumulative electrical energy during days 0–14 of a
  restriction episode, divided by pre-event eligible net capacity. Confirm that
  input data are interval-average MW or interval MWh before aggregation. Account
  for 23/25-hour local days; do not sum MW as though it were energy.
- Secondary descriptive outcomes: daily generation, delayed response through
  day 28, documented logistics disruption and pre-event stock/route differences.
- Plant closure, reserve status, fuel conversion, identifiers, ownership and
  capacity need effective-date histories. Proximity to the Rhine is not an
  exposure classifier.

## Treatment table before estimation

For every candidate event record the authority, original notice URL, notice
version/hash, publication time, effective start/end, river reach, reference
gauge, legal provision/version, rule threshold, vessel class, exceptions,
permissions, actual enforcement and overlapping events.

Keep separate:

1. High-water navigation restrictions, including the relevant mark-II section.
2. The narrower low-water night-towing provision and its exceptions.
3. Commercial low-water tariffs, negotiated draught/load decisions and voluntary
   route changes. They are not automatically the same treatment as a legal ban.

A carrier's container surcharge is not evidence of a bulk-coal plant's contract.
An observed daily mean below a level is not evidence that a particular notice
was active at a precise hour. Use the relevant intraday gauge/decision measure.
Never choose a threshold because it produces a large regression coefficient.

## Route exposure before the event

For each unit obtain dated primary evidence of fuel type, normal loading port,
river reaches traversed, shares or operational dependence, rail/road substitutes,
contractual arrangements, stock policy and cooling source/restrictions. Record
uncertainty, changes and citations. Missing evidence means **unclassified**, not
unexposed. The plant register is a research queue, not a treatment/control sample.

Classify exposure using documents available independently of the observed
post-event generation. Do not label a plant exposed because its output fell.

## Preferred identification if its gates pass

A rule-threshold study would require:

- A verified, historically effective rule and an observable running variable at
  the relevant decision time, including equalities, directional crossings,
  hysteresis, exceptions and permissions.
- An observable first stage: the rule actually changes navigation relevant to
  the eligible fuel deliveries. A low-water night-towing restriction cannot be
  assumed to bind all modern motorised or pushed freight traffic.
- Adequate independent crossings/episodes on both sides of the threshold, with
  no simultaneous cooling or other operational rule that could explain an
  output discontinuity.
- A pre-specified bandwidth strategy, continuity/density/precision checks,
  season and weather balance, threshold-placebo checks, and inference that
  recognises serial dependence and repeated crossings within an episode.

A fuzzy first stage would require a corresponding, justified instrumental-
variable estimand; a sharp treatment must not be asserted for convenience.
The local result would apply around that rule and exposure group, not all low
water levels, all plants or all climate conditions.

## Conditional fallback: exposed-versus-comparison event study

Only after route documentation, outcome coverage and confounder audits:

- Select comparable units using pre-event technical, fuel, operating and output
  histories. Downstream units may still share disrupted logistics; gas or
  mine-mouth lignite units are not automatically comparable hard-coal controls.
- Register treatment episodes and candidate comparison units before estimating
  effects. Define a fixed episode/overlap policy before inspecting outcomes.
- Estimate relative pre/post changes with unit effects and suitable common-time
  controls, while examining differential pre-trends, overlap and spillovers.
  A non-significant pre-trend test does not prove parallel trends.
- Adjust for justified pre-treatment/common-cause variables. Do not condition
  the primary total effect on post-restriction deliveries, stocks, actual
  shortage-related outages or market prices caused by the restriction.
- Record planned maintenance announced before an event separately from an
  unplanned outage that might be an effect. Do not drop shutdowns caused by
  the suspected mechanism from the outcome.
- Report sensitivity to cooling/weather, dispatch and alternative control pools.
  Common time effects identify relative unit effects and can absorb a shared
  system response; do not relabel them as the total national effect.

## Inference and falsification

Primary outcome/window and secondary families must be fixed in advance. Report
all tested windows rather than only a significant one. Pre-period placebo dates,
non-exposed units, alternative rule thresholds, reverse timing, negative
controls and leave-one-episode-out sensitivity are candidates to register before
estimation. They are diagnostics, not certificates of causality.

Determine the effective number of independent episodes and simulate power/MDE
using pre-event variance and dependence. Do not treat every hourly row as an
independent experiment. Use a design-appropriate event/plant clustering or
block inference plan; if events are too few, do not publish an artificially
precise interval or claim a null effect from low power.

Forecast-model intervals and causal-effect confidence intervals answer different
questions. Chronos can be a forecasting benchmark, but its prediction band is
not a confidence interval for a restriction's causal effect. Any ML-assisted
counterfactual must respect the design, held-out timing and treatment leakage.

## Publication gates

No numerical causal finding until all of these are documented:

1. Actual historical intraday levels with datum/timezone/quality audit.
2. Verified restriction events, rules in force and relevant vessel scope.
3. Independently sourced unit-level exposure and comparison classifications.
4. Downloaded, identifier-matched generation and pre-event outage/status data.
5. Weather, demand, cooling and dispatch-confounder assessment.
6. Adequate overlap and independent events; fixed estimand and inference plan.
7. Data licences/access costs checked and a dated analysis specification frozen.

Until then the public-facing state, if a research page is later added, should
say **hypothesis under investigation; causal effect not established**.
