# A simpler causal case: an eclipse and incoming sunlight

Candidate assessment · 27 October 2026 · Europe/Berlin

**Implementation update, 29 October 2026:** the initial exploratory study is at
`/studies/eclipse`, linked from the homepage and navigation. The implementation
and its deliberately limited interpretation are recorded at the end of this
document. The assessment below preserves the original research questions.

**Recommendation:** start with the 20 March 2015 solar eclipse and incoming
shortwave radiation measured at the Max Planck Institute for Biogeochemistry
in Jena, Germany. An actual downloadable measurement file has been inspected.
This is a feasible candidate, not a completed causal estimate. The Rhine idea
has not been disproved; it has substantially more unresolved data dependencies.

## Question and quantity

How much incoming solar energy did the eclipse remove at this station during
the eclipse interval, compared with the same atmosphere without lunar occultation?

Primary outcome: incoming shortwave irradiance, W/m². Primary estimand: the
integrated no-eclipse-minus-observed irradiance over independently established
local eclipse contacts, expressed in Wh/m². Also report the irradiance deficit
near maximum obscuration and the percentage deficit relative to the estimated
no-eclipse energy. Preserve signed differences; do not clip residuals to make
the estimated effect positive.

The eclipse timing and obscuration are determined by celestial geometry rather
than electricity demand, freight decisions or local weather. The measured
response is immediate and the mechanism short. Clouds remain an important
source of uncertainty about the magnitude at the ground.

## Retrieved evidence

Public repository: <https://github.com/crlsierra/Eclipse2015>.
The README attributes the measurements to the rooftop weather station at the
Max Planck Institute for Biogeochemistry in Jena and identifies Carlos A.
Sierra as the contact. No contact has been made.

Pinned revision: `f88fc2e1e53018e903377427248854269995eefd`.

- [Measurement CSV](https://github.com/crlsierra/Eclipse2015/blob/f88fc2e1e53018e903377427248854269995eefd/mpi_roof.csv):
  retrieved successfully; 4,828,678 bytes; SHA-256
  `03cc10f00e25675370148b450f9bcc45e80f94f50924026b42c2515699889637`.
- [Original analysis](https://github.com/crlsierra/Eclipse2015/blob/f88fc2e1e53018e903377427248854269995eefd/Eclipse2015.Rmd):
  retrieved successfully; 5,990 bytes; SHA-256
  `47397cc8bcf09610c4667604b1ccfdd3562bf966d548e1bc29fd9e0c31f1916b`.

Inspected CSV properties:

- 37,828 observations, from 1 July 2014 00:10 through 21 March 2015 08:40,
  in the file's **as-yet unverified timestamp convention**.
- Most intervals are ten minutes: 37,825 adjacent intervals are 600 seconds;
  one is 1,200 seconds and one is 57,600 seconds. There are no duplicate
  timestamps. This is not a completely continuous archive.
- 18, 19 and 20 March each contain 144 records under the file's date labels.
  Those counts do not establish whether timestamps label interval starts,
  ends or instantaneous readings.
- Named outcomes include `SWDR (W/m2)` and `PAR (umol/m2/s)`; weather covariates
  include temperature, humidity, wind and rain.
- Neither outcome contains an empty string or the explicitly checked markers
  `-9999`, `-9999.0`, `NaN`, `NA`. This is a preliminary check, not full instrument
  quality assurance or proof that other invalid-value codes are absent.

The original analysis compares the eclipse day with 18 and 19 March. It already
studies this event, so the phenomenon and dataset are **not an original discovery**.
The site's contribution could be a carefully documented, interactive explanation
with transparent counterfactual assumptions and uncertainty.

## Minimal defensible analysis

1. Verify station coordinates, instrument metadata, calibration, averaging
   interval, timestamp/time-zone convention, and data reuse terms. The README
   invites exploration/download, but the GitHub API returned no recognised
   repository licence. Do not infer a complete publication licence from that.
2. Obtain independently sourced local eclipse contact times and obscuration.
   Align those times only after resolving the instrument clock. Do not use the
   observed dip to choose treatment boundaries. The original analysis's
   09:00–12:00 window is an analysis choice, not verified contact times.
3. Freeze the event interval and a no-eclipse baseline before estimating the
   deficit. Use a solar-geometry/clear-sky model calibrated on unaffected
   observations, and compare with screened nearby days as a sensitivity check.
   A clear-sky curve is an upper-envelope benchmark; it is not automatically
   the same-weather no-eclipse counterfactual.
4. Examine cloud-sensitive residuals outside the eclipse and, if available,
   independent cloud observations or additional stations. Temperature and
   humidity during the event may themselves respond to the eclipse; do not
   adjust them away as though they were necessarily pretreatment confounders.
5. Apply the same procedure to comparable non-eclipse days as placebo events.
   Report baseline sensitivity and weather uncertainty. Ten-minute samples
   are serially dependent; do not claim hundreds of independent experiments
   or use a naive standard error across rows. A single eclipse supports a
   local case study, not a broad average across independent events.
6. If weather cannot be constrained sufficiently, publish the observed dip and
   model-based deficit with that limitation rather than a precise causal effect.
   Chronos can be a visible forecast comparison; it does not identify causality.

Optional later outcome: air-temperature response and its delay. That is harder
because wind, thermal storage and local conditions mediate the response; keep
irradiance as the first study.

## Fit and limits

This fits the site's physical-observation focus: a familiar daily cycle,
briefly interrupted by a known external event. One station and one measured
outcome suffice for an initial investigation. It is a historical case rather
than a continuously occurring intervention; a live radiation feed could be
added separately after its source and terms are verified.

The inspected data can be processed locally or in ordinary GitHub Actions;
no model-hosting service or paid API is required for this candidate. At the
initial assessment, nothing had been deployed or estimated. See the later
implementation record below for the comparison estimates.

Alternative NOAA SURFRAD/USCRN and NASA source requests were denied by this
environment's proxy before an HTTP response from the source. They are not
treated as verified datasets or eclipse-timing references. The successful
Jena download establishes actual measurement availability independently of
those blocked probes. Cached source files are in `/tmp/mutu-eclipse-*`, not
committed as project data.

## Initial website implementation · 29 October 2026

The first release implements a **comparison-day study**, not the full proposed
clear-sky/cloud-adjusted causal analysis. It uses the original analysis's
09:00–12:00 source-clock window. Metadata requests to the Jena weather page
and instrument PDF returned HTTP 403 in this environment on 29 October;
time zone, averaging convention and calibration remain unverified. Those
limitations appear beside the chart and in the source/method section. Precise
eclipse contacts, a cloud-adjusted effect and causal confidence intervals are
not asserted.

### Saved observations and reproducibility

`scripts/build_eclipse_study.py` checks the full CSV against the pinned SHA-256
above, rejects an unexpected source, and extracts only the three complete days.
It validates finite measurements and exactly one observation per ten-minute
clock position on each day. It executes no upstream R code. The resulting
`web/public/studies/eclipse.json` contains 432 shortwave observations, source
provenance, the fixed analysis window and the fit windows. Original numeric
values are preserved; no timezone conversion, smoothing or filling is applied.

With the pinned CSV downloaded locally:

```sh
python scripts/build_eclipse_study.py --source /path/to/mpi_roof.csv
```

The source README invites downloading and exploring the data but specifies no
standard licence. The page credits Sierra and the institute, links the pinned
source data, original analysis and reuse statement, and claims no new discovery.
Full original source files are not added to this repository.

### Calculation and controls

`web/lib/eclipse.ts` implements the calculation shared by the interactive
display and CSV export:

1. Select 18 March, 19 March, or their pointwise mean as a reference for 20 March.
2. Optionally multiply the reference by a single least-squares scale factor,
   `sum(reference × target) / sum(reference²)`, using only 07:30–08:50 and
   12:10–13:30. No target measurements from 09:00–12:00 enter this fit. This
   uses later as well as earlier hours, so it is retrospective, not a forecast.
3. Subtract measured from comparison irradiance. Trapezoidal integration over
   the fixed 09:00–12:00 window uses hours to produce Wh/m². Signed differences
   are kept, including negative totals. The trapezoids approximate a continuous
   signal; the source's measurement/interval convention remains unresolved.
4. Show percentage difference relative to comparison energy, largest sampled
   shortfall and its source-clock time, and surrounding-hours RMSE as a fit
   diagnostic. That RMSE is not an effect confidence interval.
5. Let the reader apply the same method to 19 March versus 18 March as a
   non-eclipse placebo. A single placebo is diagnostic, not a significance test.

Default fitted two-day mean: **581.2090 Wh/m²**, **34.0617%** below comparison
energy; largest sampled shortfall **479.3979 W/m² at 10:50** in the source clock.
The individually fitted reference days give **558.5396–604.9464 Wh/m²**. This
is a method sensitivity range, not a confidence interval or identified causal
effect. The unadjusted two-day mean gives **443.8542 Wh/m²**. The fitted placebo
gives **−45.2579 Wh/m²**, retained without clipping. This sensitivity is part of
the public interpretation, not hidden behind a single headline effect.

Both charts share a pointer/touch inspection cursor and native keyboard time
slider. The display can zoom to the analysis window; the result calculation
keeps its original fixed window. CSV export contains all 144 target readings,
the chosen comparison and signed differences, reference dates, fit, scale,
window, source hash and clock limitation. An HTML table provides window values.
The full saved subset and settings are publicly downloadable at
`/studies/eclipse.json`; public visitors do not need access to the private
project repository. The numerical asset is also the single build-time data
source for the page and homepage preview.
No new dataset-refresh or inference workflow is needed for this fixed event.

### Verification

The extraction was reproduced from the pinned source; a tampered input is
rejected. Calculation regression tests check units, signed integration, gap
rejection, complete days, prevention of target-window leakage into the fit,
placebo independence from eclipse-day data, and CSV provenance.

From `web`, run `npm run lint`, `npm test`, `npm run build`, then
`npm run build:vinext` sequentially. Against the running built Worker, run
`TEST_BASE_URL=http://127.0.0.1:8787 npm run test:production` and
`npm run test:eclipse:browser` with the same base URL and available Playwright
tooling. The browser check covers reference/adjustment switching, placebo,
keyboard inspection, zoom, CSV, the data table, themes, 320–1440px layouts and
navigation to the top of the study. The current Workers router retains scroll
on some client transitions; study entry/exit links use document navigation.

## Compact reading view

The page now leads with the two comparison-based results and shows one plot at
a time. Sunlight and Difference views share the same inspected clock time.
Reference selection remains visible; the no-eclipse check and fitting switch
are under More comparison options. Calculation details, the full analysis-window
table, source attribution and limitations are disclosed on demand. The
observations, numerical methods, sensitivity range and CSV exports are unchanged.
The page distinguishes incoming solar energy from electricity generation.
