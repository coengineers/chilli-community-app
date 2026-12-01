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
  note = "Nothing you ticked is lost.",
}: {
  error: unknown;
  what: string;
  retry: () => void;
  /** A reassuring line for members; the founder’s area has none. */
  note?: string;
}) {
  if (sessionEnded(error)) return <SessionEnded />;
  return (
    <Notice error>
      We can’t load {what} right now.{note ? " " + note : ""}{" "}
      <button type="button" className="notice-action" onClick={retry}>
        Try again
      </button>
    </Notice>
  );
}
