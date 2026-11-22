type Concept = {
  title: string;
  meaning: string;
  here?: string;
  broader?: ConceptId;
  related?: readonly ConceptId[];
  source?: readonly [label: string, href: string];
};

const entries = {
  "market-probability": {
    title: "Market-implied probability",
    meaning: "The price of a contract paying one dollar for a Yes outcome can be read as a probability. A price of 60 cents implies a 60% chance.",
    here: "Event forecasts use the midpoint between the best publicly quoted Yes bid and ask. A wider gap makes that midpoint less precise.",
    broader: "estimate", related: ["forecast", "brier-score"],
  },
  "brier-score": {
    title: "Brier score",
    meaning: "The squared difference between a forecast probability and the outcome, recorded as one for Yes or zero for No. Smaller scores indicate more accurate probabilities.",
    here: "An 80% forecast scores 0.04 if Yes occurs and 0.64 if No occurs. The event record compares scores from the same questions and times.",
    related: ["forecast", "market-probability"],
  },
  observation: {
    title: "Observation",
    meaning: "A value recorded for a particular place, time or event.",
    here: "Solid lines show observations from the named source. Each observation keeps the date it describes.",
    related: ["time-series", "publication-lag", "forecast"],
  },
  "time-series": {
    title: "Time series",
    meaning: "A sequence of readings arranged in time, such as one water level per day.",
    here: "The Data register lists series by how often they record a value and when that value becomes available.",
    related: ["observation", "forecast", "missing-observation"],
  },
  "publication-lag": {
    title: "Publication lag",
    meaning: "The time between the period a reading describes and when the source makes it available.",
    here: "A source can be checked today and still have yesterday’s reading as its latest published value.",
    related: ["observation", "missing-observation"],
  },
  "missing-observation": {
    title: "Missing observation",
    meaning: "A reading that is absent for a period where one would normally appear.",
    here: "The comparison waits for enough consecutive readings before running a forecast.",
    broader: "data-gap",
    related: ["publication-lag", "time-series"],
  },
  "data-gap": {
    title: "Data gap",
    meaning: "A break in the record where one or more expected values are unavailable.",
    related: ["observation", "publication-lag"],
  },
  estimate: {
    title: "Estimate",
    meaning: "A value worked out from evidence or a calculation when the exact value is unknown.",
    related: ["sampling-interval", "observation"],
  },
  forecast: {
    title: "Forecast",
    meaning: "An estimate of what may happen after the last observation used by a model.",
    here: "Dashed lines show forecasts. Compare them with the solid line as new readings arrive.",
    broader: "estimate",
    related: ["forecast-model", "prediction-interval", "backtest"],
  },
  model: {
    title: "Model",
    meaning: "A simplified representation used to answer questions about something.",
    here: "Models here include predictors trained on time series and a physical description of steady heat.",
    related: ["estimate", "observation"],
  },
  "forecast-model": {
    title: "Forecasting model",
    meaning: "A model that turns past observations into estimates of future values.",
    here: "In the forecast lab, all four models see the same history and predict the same dates.",
    broader: "model",
    related: ["forecast-origin", "prediction-interval", "backtest"],
  },
  "pretrained-model": {
    title: "Pretrained forecasting model",
    meaning: "A forecasting model that learned patterns from many other series before it was used here.",
    here: "Chronos-2, TimesFM and Timestral use published weights. Each receives the history available up to the chosen date.",
    broader: "forecast-model",
    related: ["time-series", "autoarima"],
  },
  "chronos-2": {
    title: "Chronos-2",
    meaning: "Amazon’s pretrained forecasting model. It uses the readings you give it to estimate likely future values.",
    here: "The lab uses the official Chronos-2 weights and compares its median and two outer quantiles with later readings.",
    broader: "pretrained-model",
    related: ["timesfm-2.5", "timestral", "quantile"],
    source: ["Amazon’s Chronos project", "https://github.com/amazon-science/chronos-forecasting"],
  },
  "timesfm-2.5": {
    title: "TimesFM 2.5",
    meaning: "Google’s pretrained model for forecasting sequences of numbers.",
    here: "The lab uses Google’s 200-million-parameter release and shows the median and central 80% band.",
    broader: "pretrained-model",
    related: ["chronos-2", "timestral", "prediction-interval"],
    source: ["Google’s TimesFM project", "https://github.com/google-research/timesfm"],
  },
  timestral: {
    title: "Timestral 209M",
    meaning: "Mistral’s pretrained model for time series. It looks at a sequence of recorded values and estimates what might come next.",
    here: "In the forecast lab, Timestral produces a middle forecast and a range of plausible values for every future step. The label “209M” refers to roughly 209 million learned parameters.",
    broader: "pretrained-model",
    related: ["time-series", "prediction-interval", "autoarima"],
    source: ["Mistral’s Timestral model card", "https://huggingface.co/mistralai/Timestral-209M"],
  },
  autoarima: {
    title: "AutoARIMA",
    meaning: "An automatically chosen and fitted ARIMA forecasting model. It uses past values, past errors and changes between readings.",
    here: "The lab fits it afresh at each checkpoint using only the history available then. Its interval comes from the fitted model’s forecast errors.",
    broader: "forecast-model",
    related: ["pretrained-model", "forecast-origin", "prediction-interval"],
    source: ["StatsForecast documentation", "https://nixtlaverse.nixtla.io/statsforecast/docs/models/autoarima.html"],
  },
  autoets: {
    title: "AutoETS",
    meaning: "A forecasting method that automatically chooses how to represent the current level, trend and repeating patterns.",
    here: "AutoETS is an experimental choice in the individual dataset explorer.",
    broader: "forecast-model",
    related: ["autoarima", "seasonal-naive", "forecast-origin"],
  },
  "seasonal-naive": {
    title: "Seasonal naive forecast",
    meaning: "A simple forecast that repeats the last reading from the same point in a recurring cycle.",
    here: "For a monthly record with a yearly cycle, it uses last year’s value for the same month.",
    broader: "forecast",
    related: ["mase", "backtest"],
  },
  "naive-drift": {
    title: "Naive forecast with drift",
    meaning: "A simple forecast that extends the average change from the first training reading to the last.",
    broader: "forecast",
    related: ["seasonal-naive", "forecast-origin"],
  },
  "forecast-origin": {
    title: "Forecast origin",
    meaning: "The date or hour of the last observation the forecast can use.",
    here: "Choose an earlier origin to see what the model would have predicted from the record available through that time.",
    related: ["forecast-horizon", "backtest", "training-data"],
  },
  "forecast-horizon": {
    title: "Forecast horizon",
    meaning: "How far ahead a forecast looks. A 28-day horizon contains the next 28 daily predictions.",
    related: ["forecast-origin", "forecast"],
  },
  "training-data": {
    title: "Training data",
    meaning: "Examples a model uses to learn or fit a pattern.",
    here: "Each checkpoint gives all four models the same input history. Later outcomes are reserved for scoring.",
    related: ["held-out", "forecast-origin", "pretrained-model"],
  },
  "held-out": {
    title: "Held-out observations",
    meaning: "Readings kept aside so they can be used to check a prediction on outcomes the fit did not use.",
    here: "The scores use observed dates after the selected origin.",
    broader: "observation",
    related: ["training-data", "backtest"],
  },
  backtest: {
    title: "Backtest",
    meaning: "A test that starts a prediction at a date in the past and checks it against what happened next.",
    here: "The lab computes scores on matched historical windows so the models face the same outcomes.",
    related: ["forecast-origin", "held-out", "coverage"],
  },
  "uncertainty-interval": {
    title: "Uncertainty interval",
    meaning: "A range with a stated statistical interpretation. Its meaning depends on the quantity it describes.",
    related: ["forecast", "estimate"],
  },
  "prediction-interval": {
    title: "Prediction interval",
    meaning: "A range a model gives for a future observation. A central 80% interval leaves 10% of the model’s predicted probability in each tail.",
    here: "Shading marks this interval. Historical coverage shows how often later readings actually landed inside it.",
    broader: "uncertainty-interval",
    related: ["quantile", "coverage", "interval-width"],
  },
  quantile: {
    title: "Quantile",
    meaning: "A cutoff for a stated portion of predicted values. At the 10th percentile, roughly one tenth of the predicted values are at or below the cutoff.",
    here: "The lab uses q10 and q90 for the band and q50 for the middle forecast.",
    related: ["prediction-interval", "pinball"],
  },
  median: {
    title: "Median",
    meaning: "The middle value of an ordered set, or the halfway point of a probability distribution.",
    here: "The dashed forecast curves show the models’ predicted medians.",
    broader: "quantile",
    related: ["mae", "prediction-interval"],
  },
  "forecast-score": {
    title: "Forecast score",
    meaning: "A number summarizing how predictions performed against outcomes that were later observed.",
    related: ["backtest", "held-out"],
  },
  mae: {
    title: "Mean absolute error (MAE)",
    meaning: "The average size of the difference between a forecast and what actually happened, measured in the series’ units.",
    here: "The lab scores the median forecast. Smaller errors are better.",
    broader: "forecast-score",
    related: ["median", "mase"],
  },
  mase: {
    title: "Mean absolute scaled error (MASE)",
    meaning: "Mean absolute error divided by a simple error scale calculated from the training history.",
    here: "A score of 1 means the average error equals that historical scale. A smaller number means a smaller error relative to the scale.",
    broader: "forecast-score",
    related: ["mae", "seasonal-naive", "training-data"],
  },
  pinball: {
    title: "Pinball loss",
    meaning: "An error score for a quantile that gives different weights to predictions that fall too high and too low.",
    here: "The lab averages this score across q10, q50 and q90. Lower is better.",
    broader: "forecast-score",
    related: ["quantile", "prediction-interval"],
  },
  coverage: {
    title: "Interval coverage",
    meaning: "The share of observed outcomes that landed inside the published prediction bands.",
    here: "If 8 of 10 later readings fall inside their bands, coverage is 80%. Look at the width as well, since wider bands can capture more outcomes.",
    broader: "forecast-score",
    related: ["prediction-interval", "interval-width", "backtest"],
  },
  "interval-width": {
    title: "Interval width",
    meaning: "The distance from the lower bound to the upper bound of a range.",
    here: "Mean width averages that distance across scored predictions. It uses the same units as the observations.",
    related: ["prediction-interval", "coverage"],
  },
  "monte-carlo": {
    title: "Monte Carlo simulation",
    meaning: "A method that uses repeated random trials to estimate an answer.",
    here: "Each walk contributes the temperature at its first hit of the frame. Their average estimates the temperature where the walks started.",
    related: ["estimate", "brownian-motion", "sampling-interval"],
  },
  "random-process": {
    title: "Random process",
    meaning: "A sequence of values or positions governed by a rule that includes chance.",
    related: ["monte-carlo"],
  },
  "brownian-motion": {
    title: "Brownian motion",
    meaning: "A mathematical model of continuous, irregular motion. In the plane it wanders in every direction without a preferred heading.",
    here: "The white path joins sampled positions. Only the first place it reaches the frame contributes a temperature reading.",
    broader: "random-process",
    related: ["first-hit", "monte-carlo", "laplace-equation"],
  },
  "first-hit": {
    title: "First hit",
    meaning: "The first time a moving path reaches a specified boundary.",
    here: "A walk ends when it reaches the rim. The temperature there is the walk’s single reading.",
    related: ["brownian-motion", "monte-carlo"],
  },
  "sampling-interval": {
    title: "Sampling interval",
    meaning: "A range that expresses uncertainty from having sampled only a finite number of trials.",
    here: "Here the Wilson interval uses the proportion of warm exits. More walks usually give a narrower range.",
    broader: "uncertainty-interval",
    related: ["monte-carlo", "estimate"],
  },
  "laplace-equation": {
    title: "Laplace’s equation",
    meaning: "An equation that describes a quantity whose value at an interior point equals its average around a small circle.",
    here: "It describes the pane once the temperature has settled. Averaging the frame temperatures reached by Brownian paths gives its solution.",
    related: ["brownian-motion", "first-hit", "estimate"],
  },
  "comparison-reference": {
    title: "Comparison reference",
    meaning: "A value or record used as a starting point for judging a difference.",
    here: "Nearby days provide an estimate of how much sunlight might have reached Jena during those hours without the eclipse.",
    related: ["counterfactual", "energy-shortfall"],
  },
  counterfactual: {
    title: "Counterfactual estimate",
    meaning: "An estimate of what would have happened under a different set of conditions.",
    here: "The eclipse study uses readings from nearby days to make a comparison. Changing clouds and weather limit what that comparison can establish.",
    broader: "estimate",
    related: ["comparison-reference", "energy-shortfall"],
  },
  "solar-irradiance": {
    title: "Solar irradiance",
    meaning: "Incoming sunlight power per unit of area, measured here in watts per square meter.",
    here: "The rooftop instrument recorded it every ten minutes. Adding up the power over time gives energy per unit area.",
    related: ["energy-shortfall", "comparison-reference"],
  },
  "energy-shortfall": {
    title: "Estimated energy shortfall",
    meaning: "The amount by which accumulated sunlight fell below the chosen comparison, measured in watt-hours per square meter.",
    here: "The study adds up the reference-minus-observed differences over the three-hour analysis window.",
    broader: "estimate",
    related: ["comparison-reference", "solar-irradiance", "counterfactual"],
  },
  "information-theory": {
    title: "Information theory",
    meaning: "The study of how information can be measured, compressed and communicated.",
    related: ["lossy-compression"],
  },
  "lossy-compression": {
    title: "Lossy compression",
    meaning: "Representing information more compactly by giving up some of the original detail.",
    here: "The note treats the single decision “recession or not” as a compressed description of many economic measurements.",
    related: ["information-theory", "rate-distortion", "recession"],
  },
  "rate-distortion": {
    title: "Rate–distortion theory",
    meaning: "A theory of how much detail you must give up when you describe something with a limited amount of information.",
    here: "The note uses the theory to ask which details a one-bit recession decision should preserve.",
    broader: "information-theory",
    related: ["lossy-compression", "recession"],
  },
  recession: {
    title: "Recession",
    meaning: "A broad decline in economic activity. To date US recessions, the NBER considers several indicators, including income, employment and production.",
    here: "The note asks what is lost when these different measurements are compressed into one category.",
    related: ["rate-distortion", "lossy-compression"],
    source: ["NBER business cycle dating", "https://www.nber.org/research/business-cycle-dating"],
  },
} as const;

export type ConceptId = keyof typeof entries;
export const CONCEPTS: Record<ConceptId, Concept> = entries;

export function isConceptId(id: string): id is ConceptId {
  return Object.hasOwn(CONCEPTS, id);
}

export function ancestors(id: ConceptId) {
  const chain: ConceptId[] = [];
  for (let parent = CONCEPTS[id].broader; parent; parent = CONCEPTS[parent].broader) {
    chain.unshift(parent);
  }
  return chain;
}

export function narrowerConcepts(id: ConceptId) {
  return (Object.keys(CONCEPTS) as ConceptId[]).filter(child => CONCEPTS[child].broader === id);
}
