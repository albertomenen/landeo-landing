/**
 * The visitor's ISO country from the request headers, or null when unknown.
 * x-landeo-country is set by worker/index.ts from Cloudflare's request.cf,
 * because the hosting proxy in front of the worker does not forward
 * CF-IPCountry. XX (unknown) and T1 (Tor) count as unknown.
 */
export function countryFromHeaders(headers: { get(name: string): string | null }): string | null {
  for (const name of ["x-landeo-country", "cf-ipcountry", "x-vercel-ip-country"]) {
    const value = headers.get(name)?.trim().toUpperCase();
    if (value && /^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "T1") return value;
  }
  return null;
}
