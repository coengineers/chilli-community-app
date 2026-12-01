import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { api, auth, config, privateRequest } from "../../lib/client";
import { queryClient } from "../../lib/session";
import { PageHeading } from "../../ui/primitives";
import { LoadProblem } from "../weeks/problems";
/** What the signed-in person may reach: the week's content (member) and the founder's area. */
export function useAccess() {
  return useQuery({
    queryKey: ["access"],
    queryFn: () => api.access.query(),
  });
}
/** The page for someone signed in without a paid membership. None of the week's content. */
export function NotActive({ ended = false }: { ended?: boolean }) {
  return (
    <>
      <PageHeading
        eyebrow="Membership"
        title={
          ended
            ? "Your Chilli membership has ended."
            : "Your Chilli membership isn’t active yet."
        }
      ></PageHeading>
      <section className="panel not-active">
        <h2>Windowsill to Plate</h2>
        <p>£8 a month. Up to 20 founding places.</p>
        <div className="not-active-actions">
          <Link to="/membership" className="primary">
            View membership
          </Link>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              void auth.auth.signOut().then(() => queryClient.clear())
            }
          >
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>
        </div>
      </section>
    </>
  );
}

export function Membership({ pay = false }: { pay?: boolean } = {}) {
  const access = useAccess();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const checkoutLabel = config.livePayments
    ? "Stripe Checkout"
    : "Stripe test Checkout";
  const checkoutStatus = new URLSearchParams(location.search).get("checkout");

  async function openCheckout() {
    setError("");
    setPending(true);
    try {
      const response = await privateRequest("/stripe/checkout", {
        method: "POST",
      });
      const payload = (await response.json()) as { url: string };
      const url = new URL(payload.url);
      if (url.origin !== "https://checkout.stripe.com")
        throw new Error("Checkout is unavailable.");
      location.assign(url.href);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Checkout is unavailable.",
      );
      setPending(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow={pay ? checkoutLabel : "Membership"}
        title="Windowsill to Plate"
      >
        £8 a month. Up to 20 founding places.
      </PageHeading>
      <section className="panel not-active">
        <h2>Founding price</h2>
        <p>
          Nothing to pay until week one opens.
          <br />
          Monday 16 November 2026
        </p>
        <p>Held at £8 while you stay. Stop any time.</p>
        {checkoutStatus === "returned" && !access.data?.member && (
          <p role="status">Waiting for payment confirmation.</p>
        )}
        {checkoutStatus === "returned" && access.data?.member && (
          <p role="status">Payment received.</p>
        )}
        {access.data?.ended && (
          <p role="status">Your Chilli membership has ended.</p>
        )}
        {checkoutStatus === "cancelled" && (
          <p role="status">Checkout was cancelled.</p>
        )}
        {access.data?.member ? (
          <Link className="primary" to="/this-week">
            This week
          </Link>
        ) : (
          <>
            {pay ? (
              <button
                type="button"
                className="primary"
                disabled={pending || access.isPending}
                onClick={() => void openCheckout()}
              >
                Open {checkoutLabel}
              </button>
            ) : (
              <Link className="primary" to="/membership/pay">
                Continue
              </Link>
            )}
            {checkoutStatus === "returned" && (
              <button
                type="button"
                className="secondary"
                onClick={() => void access.refetch()}
              >
                Check access
              </button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  );
}

/** Shows its page to members only; everyone else signed in sees the not-active page. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const access = useAccess();
  if (access.isPending)
    return (
      <div role="status" aria-live="polite">
        <PageHeading eyebrow="CHILLI COMMUNITY" title="Opening Chilli…">
          Checking your membership.
        </PageHeading>
      </div>
    );
  if (access.isError)
    return (
      <LoadProblem
        error={access.error}
        what="your membership"
        retry={() => void access.refetch()}
      />
    );
  return access.data.member ? (
    <>{children}</>
  ) : (
    <NotActive ended={access.data.ended} />
  );
}
