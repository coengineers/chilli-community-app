export const demoRefusalMessage = "Demo: nothing you do here is saved.";

/** A deliberate read-only refusal, distinct from a connection or session error. */
export function isDemoRefusal(error: unknown): boolean {
  const failure = error as {
    meta?: { response?: Response };
    message?: string;
  } | null;
  const response = failure?.meta?.response;
  return (
    (response?.status === 403 &&
      Boolean(response.headers.get("X-Demo-Refused"))) ||
    failure?.message === demoRefusalMessage
  );
}
