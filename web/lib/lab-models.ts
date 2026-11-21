export const LAB_MODELS = [
  { id: "chronos-2", name: "Chronos-2", kind: "pretrained", detail: "Amazon · pretrained quantiles", color: "#157f78", dash: "" },
  { id: "timesfm-2.5", name: "TimesFM 2.5", kind: "pretrained", detail: "Google · continuous quantile head", color: "#bb5b2b", dash: "8 3" },
  { id: "timestral", name: "Timestral 209M", kind: "pretrained", detail: "Mistral · pretrained quantiles", color: "#7560b5", dash: "2 3" },
  { id: "autoarima", name: "AutoARIMA", kind: "fitted", detail: "StatsForecast · fitted at each cutoff", color: "#306cb3", dash: "dashdot" },
] as const;
export function hasLabModels(models?: {id:string}[]): boolean {
  return Array.isArray(models) && models.length === LAB_MODELS.length && LAB_MODELS.every(expected => models.some(model=>model.id === expected.id));
}
