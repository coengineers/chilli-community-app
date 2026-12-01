import { sessionEnded, signInAgain } from "../../lib/client";
import { Notice } from "../../ui/primitives";
export function SessionEnded() {
  return (
    <Notice error>
      Your session has ended. Please sign in again.{" "}
      <button
        type="button"
        className="notice-action"
        onClick={() => void signInAgain()}
      >
        Sign in again
      </button>
    </Notice>
  );
}
/** A page that could not load: a plain message, never anyone else's things, and Try again. */
export function LoadProblem({
  error,
  what,
  retry,
}: {
  error: unknown;
  what: string;
  retry: () => void;
}) {
  if (sessionEnded(error)) return <SessionEnded />;
  return (
    <Notice error>
      We can’t load {what} right now. Nothing you ticked is lost.{" "}
      <button type="button" className="notice-action" onClick={retry}>
        Try again
      </button>
    </Notice>
  );
}
