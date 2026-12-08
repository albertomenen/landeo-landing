export const experimentCookie = "landeo_onboarding_ab_v1";
export const experimentTag = "onboarding_ab_v1";
export const experimentEntry = "/onboarding/new";
export type ExperimentVariant = "A" | "B";

export function experimentEnabled() {
  return process.env.LANDEO_ONBOARDING_AB === "1";
}

export function experimentVariant(value: string | undefined): ExperimentVariant | undefined {
  return value === "A" || value === "B" ? value : undefined;
}

export function experimentFinishPath(value: string) {
  return /^\/onboarding\/new\/complete\?lang=(es|en)$/.test(value);
}


export function experimentSignupQuery(keys: Iterable<string>) {
  return [...keys].every(key=>key==="ab_routed"||key.startsWith("utm_"));
}

export function campaignParams(params: Iterable<[string,string]>) {
  return new URLSearchParams([...params].filter(([key])=>key.startsWith("utm_")));
}
