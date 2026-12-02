export const examplePublishableKey = "sb_publishable_" + "x".repeat(24);

export function exampleLegacyKey(role: string) {
  const payload = btoa(JSON.stringify({ role })).replace(/=+$/, "");
  return ["fixture-header", payload, "fixture-signature"].join(".");
}
