# Published-data audit — 25 October 2026

The corrections below use the checked-in `data/history/*.csv` source readings.
No live dataset was fetched. Every source `retrievedAt` timestamp is preserved;
it records source acquisition, not the time a forecast was recomputed. Future
forecast dates are relative to the last observation, not to today's date.

- **Sunspots:** the previous registry had 76,237 points, including 3,240
  forward-filled calendar gaps presented as measurements. The corrected
  registry contains the 72,997 retained source readings. Forward fills remain
  restricted to model input and are excluded from held-out ground truth.
- **Nile:** the source's year column (AD 622–1284, 663 values) was incorrectly
  interpreted as a month index starting in 1900. The exact inverse of that
  mapping restores annual dates without changing measured values. The
  chronology and opening values match the CRAN
  [longmemo NileMin documentation](https://raw.githubusercontent.com/cran/longmemo/master/man/NileMin.Rd)
  and [FGN NileMin documentation](https://raw.githubusercontent.com/cran/FGN/master/man/NileMin.Rd).
  Original dataset units are retained rather than claiming an unverified
  datum or conversion. This is an archive with no current forecast.
- **Electricity:** the forecaster previously stepped through years despite
  monthly inputs. The corrected seasonal-naive baseline projects monthly
  periods and is evaluated on the same cadence.
- **Seasonal-naive intervals:** the first forecast season now uses one
  seasonal residual variance, the second uses two. The earlier formula
  incorrectly added an extra variance at every horizon. Published seasonal
  forecasts and scores were recomputed using the corrected formula.
- **Kp and earthquakes:** retained legacy snapshots omit the first rolling
  boundary day and the retrieval date because those daily summaries can be
  partial. Their provenance explicitly warns that the remaining intraday
  completeness cannot be independently verified. New adapters enforce full
  UTC days. Kp daily averaging is descriptive; earthquake catalogue
  completeness varies by geography and magnitude.
- **Evaluation:** the published model and scored model are identical.
  Scores use one fixed-origin holdout, and only actual observed dates enter
  the loss and coverage metrics. MASE is a training-scale comparison, not a
  head-to-head claim of outperforming a holdout baseline. One small holdout
  cannot establish long-run calibration.

Run `python scripts/rebuild_published.py` from the repository root to inspect
the offline rebuild. Add `--write` to apply it. The migration guards prevent
reconverting corrected Nile years or repeatedly trimming legacy boundaries.
Repeated runs retain acquisition timestamps and do not request network
access. A refresh with real upstream observations remains a separate action.

The scheduled pipeline now includes all five active published datasets. It
retains the Nile archive unless `--include-archives` is explicitly requested.
One failed live source cannot prevent other successful sources from being
committed; the workflow still reports failure for operator visibility.
