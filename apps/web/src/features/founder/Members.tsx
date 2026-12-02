import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { api } from "../../lib/client";
import { PageHeading } from "../../ui/primitives";
import { LoadProblem } from "../weeks/problems";
import { brand } from "../../brand";
import { dateAndTime, longDate } from "./dates";
const reasons: Record<string, string> = {
  refunded: "refunded",
  cancelled: "cancelled",
  failed_payment: "a payment failed",
  fixed_subscription_period_ended: "its time ran out",
};
type Member = {
  email: string;
  joinedAt: string;
  source: "gumroad" | "practice" | "stripe";
  endsAt: string | null;
  endedReason: string | null;
  isTest: boolean;
  status: "active" | "ending" | "ended";
};
/** "Active", "Access ends 31 October 2026, 18:30" or "Ended 2 October 2026: refunded". */
function statusWords(m: Member) {
  if (m.status === "active" || !m.endsAt) return "Active";
  if (m.status === "ending") return "Access ends " + dateAndTime(m.endsAt);
  return (
    "Ended " +
    longDate(m.endsAt) +
    (m.endedReason ? ": " + (reasons[m.endedReason] ?? "ended") : "")
  );
}
function fromWords(m: Member) {
  if (m.source === "stripe") return m.isTest ? "Stripe test" : "Stripe live";
  if (m.source === "practice") return "Practice, on this computer";
  return m.isTest ? "Gumroad (a test sale)" : "Gumroad";
}
export function Members() {
  const members = useQuery({
    queryKey: ["founderMembers"],
    queryFn: () => api.founderMembers.query(),
  });
  return (
    <>
      <Link to="/founder-area" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {brand.founderArea}
      </Link>
      <PageHeading eyebrow="ONLY YOU CAN SEE THIS" title="Members">
        Current and previous members.
      </PageHeading>
      <section aria-labelledby="members-title" className="area-section">
        <h2 id="members-title">The members list</h2>
        {members.isPending ? (
          <p role="status">Opening the members list…</p>
        ) : members.isError ? (
          <LoadProblem
            note=""
            error={members.error}
            what="the members list"
            retry={() => void members.refetch()}
          />
        ) : members.data.length ? (
          <ul className="member-list">
            {members.data.map((m) => (
              <li
                key={m.source + ":" + m.isTest + ":" + m.email}
                className={"member-row " + m.status}
              >
                <span className="member-email">{m.email}</span>
                <span className="member-fact">
                  <span className="member-label">Joined</span>
                  {longDate(m.joinedAt)}
                </span>
                <span className="member-fact">
                  <span className="member-label">From</span>
                  {fromWords(m)}
                </span>
                <span className="member-fact member-status">
                  <span className="member-label">Status</span>
                  {statusWords(m)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel">No members yet.</p>
        )}
      </section>
    </>
  );
}
