# Rhine navigation restrictions and power generation

Feasibility record · 27 October 2026 · Europe/Berlin

**Current decision: proceed with targeted data acquisition; do not estimate or
publish a causal effect yet.** The proposed mechanism is plausible, but this
session did not acquire the historical restrictions, verified fuel routes or
unit-level output needed to identify it. No treatment-effect number, causal
confidence interval or counterfactual outcome has been calculated.

## The question

Do documented navigation restrictions on a Rhine river section change subsequent
power generation at units whose fuel deliveries must traverse that section?
The comparison would be with eligible units whose deliveries do not traverse it.
The target is a local effect for those exposed units, not an effect on the entire
German electricity system. A null, delayed or heterogeneous effect would all be
legitimate findings.

This is an investigation of an economic consequence of a physical observation.
The forecast chart can supply context, but forecast error is not a causal effect
and a Chronos prediction alone does not identify the untreated counterfactual.

## What was established

1. **The live Kaub record exists, but is short.** The retained project snapshot
   has 28 complete daily observations, 27 September–26 October 2026, in cm above
   local gauge zero. It is not a multi-year causal panel or an intraday event
   record. The pipeline verifies source units and complete sampling days, with
   daylight-saving treatment [S04–S05]. Its daily means range from about -4.80 to
   54.17 cm: they do not span the mirrored rule levels described below. That is
   a coverage observation, not an intraday restriction classification. See
   [measured metrics](evidence-metrics.json).
2. **High water and low water are different treatments.** A retrieved federal-law
   mirror, at a file revision dated 3 March 2022, contains a high-water rule in
   section 10.01 and a narrower low-water rule in section 10.02 [S02–S03]. Its
   Kaub table gives high-water marks I/II of 4.60/6.40 m for the Lorch–Bad Salzig
   section. The mark-II passage prohibits navigation in the relevant section
   with a ferry exception. The low-water passage concerns *upstream towing at
   night between St. Goar and Bingen below 1.00 m*, with specified convoy
   exceptions. **It is not a blanket ban on all freight below 1.00 m.** These are
   observations about the retrieved mirror, not a verification of the rules in
   force for a future analysis. The official consolidated source was blocked in
   this environment, and historical effective versions still need checking [S01].
3. **A plant-level electricity API interface is documented.** The inspected
   ENTSO-E community client exposes generation-per-plant queries with document
   type A73, process A16 and an optional registered-resource EIC filter; it also
   exposes generation-unit unavailability with A80 [S10–S11]. The client requires
   an API key. No matching exported credential name or saved binding was observed;
   no credential was requested or invented and no actual generation panel was
   downloaded. Unit coverage, lag, revisions, identifiers and licence remain gates.
4. **An inventory can help identify units, but not fuel routes.** OPSD describes
   technical plant attributes and EIC fields [S13–S14]. Its inspected location
   input contains 1,031 rows, with 208 nonempty plant-EIC cells and 204 nonempty
   block-EIC cells [S15]. Those are cell counts, not validated study-unit counts.
   The repository snapshot is from 2020, and the DE metadata links an older
   processing edition. It cannot establish today's operational fleet or which
   transport routes supplied a unit in an event year.
5. **There is a useful historical-source lead, not a verified archive yet.** A
   third-party project exposes an official WSV raw-file URL pattern by gauge and
   date [S18]. Two sample requests, for 2018 and 2026, were blocked [S07–S08].
   Thus the local rolling month must not be mistaken for proof that no longer
   archive exists, or that the proposed archive is accessible and complete.
6. **Illustrative logistics data must be excluded.** The same third-party demo
   explicitly calls its 420 shipments made up and its rail capacity an assumption
   [S17]. None of those rows are admitted as empirical outcomes. Its carrier and
   trade-press citations are discovery leads only [S19]; container surcharges
   must not be assumed to govern bulk-coal contracts.
7. **An aggregate electricity chart is not a substitute outcome.** The current
   site series is monthly national electricity *demand* [S27]. The inspected
   Energy-Charts wrapper documents tested aggregate endpoints, without verifying
   a unit-level generation panel [S21]. Its official schema endpoint was blocked
   [S20]. Neither is silently substituted for plant output.

## The design worth testing

The strongest possible version would use a verified rule-triggered restriction,
its actual effective interval and scope, and independently documented logistics
exposure. It would check whether crossing the rule's threshold actually changes
navigation relevant to those deliveries. Only then would it examine generation
at exposed units against a defensible comparison group.

A threshold design is **conditional**, not already justified. The low-water
rule's vessel/time exceptions could make its relevant first stage weak or absent
for coal deliveries. High-water restrictions introduce different flooding and
cooling risks. An event-study comparison may be a fallback, but matching and
pre-trend checks alone do not make restrictions exogenous.

Read the [analysis protocol](design.md) and [risk and decision record](decisions.md)
for estimands, data gates, confounders, inference and stop rules.

## What is recorded

- [Source register, CSV](source-register.csv) and [structured register](source-register.json):
  28 sources/leads with status, provenance, pinned revisions and limitations.
- [Access log](access-log.jsonl): actual successful reads/hashes, earlier blocked
  probes, and explicitly unprobed leads. Exact timestamps were not retained for
  the initial blocked probes; the log states that instead of inventing them.
- [Evidence metrics](evidence-metrics.json) and [snapshot history](evidence-history.jsonl):
  retained gauge span and the inspected inventory's identifier-presence counts,
  with repository snapshot. Audit logs and metric history append on later runs.
- [Data inventory](data-inventory.csv): what each required variable needs, what
  was obtained, and what blocks its use.
- [Plant register](plant-register.csv): search leads only; all exposure classes
  remain unassigned until documentary evidence is obtained.
- [Next acquisition steps](next-steps.md): an ordered plan that stops before
  unsupported inference or paid/proprietary data commitments.

## Access and originality limits

Official legal, hydrological, energy and navigation sites were denied by the
execution environment's network proxy. This does not establish that the public
sources are unavailable. Several URLs are explicitly candidates whose file
existence has not been established. No VPN or proxy bypass was attempted. Public
domain additions were saved to the environment draft, not assumed to be active.

Pinned GitHub documents and project measurements support the findings above.
Community clients are not treated as proof of upstream access. Operator pages,
actual notices and plant outcomes have not been independently acquired.
A systematic economics literature review remains outstanding; **no claim of
being the first study of Rhine low water is made**. The original contribution
we can aim for is an inspectable, regularly updated causal research instrument,
with explicit assumptions, falsification checks and a visible record of null or
inconclusive findings.

## Reproduce the source audit

From the repository root:

```sh
python scripts/audit_rhine_causal_sources.py
```

This reads local evidence and downloads pinned public GitHub sources into a
local temporary cache. It records previously blocked and unprobed sources
without repeatedly requesting them. After a meaningful network-settings change:

```sh
python scripts/audit_rhine_causal_sources.py --probe-blocked
```

Re-running updates the latest metrics and appends access/snapshot history; review
and update this dated narrative before committing a new audit. The script retains
TLS verification and rejects credential-bearing source URLs.
It does not contact people, run third-party source code, create paid services,
change billing settings, download authenticated plant outcomes or estimate an
effect. Refreshing the audit is separate from accepting a source as valid for
analysis; update the decision record after inspecting new evidence.
