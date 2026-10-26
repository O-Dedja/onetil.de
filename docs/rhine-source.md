# Rhine at Kaub

The fifth published series is the WSV PEGELONLINE **W** water-level measurement
at **KAUB**, in centimetres above the station's local gauge zero. It is not
absolute elevation, discharge, or a flood-warning forecast. Values below zero
can occur relative to that local datum; they are not clipped away.

The adapter verifies station name, W units and declared sampling interval from
station metadata. It computes arithmetic means for complete Europe/Berlin
calendar days, accounting for daylight-saving days of 23 or 25 hours. Current,
partial and gapped days are omitted from published observations. Model-input
fills are separately disclosed and never become measured outcomes.

Source: https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/KAUB/W/measurements.json?start=P31D

The initial successful GitHub fetch retained 27 complete observed days.
The adapter currently requests the recent 31 days; retained history accumulates
across refreshes. This does not establish the source’s full historical retention.
An older raw-file archive is a separate, unverified lead recorded in
[the causal feasibility study](research/rhine-causality/README.md). The page explicitly discloses its short record,
provisional measurements and exploratory forecasts. The published baseline
horizon is seven daily steps. Saved Chronos/ETS/ARIMA origins are limited to
checkpoints with sufficient retained training history; no longer history is
invented to populate the selector.

The existing source-refresh workflow updates this gauge every six hours; the
daily model workflow generates missing/changed saved checkpoints. The first
source fetch and its unit/sampling checks ran successfully on GitHub. Parser
regressions cover complete days, DST, partial days, units and insufficient data.
