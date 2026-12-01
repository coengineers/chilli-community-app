import { useState, useEffect, useRef, type JSX } from "react";
import type { Session } from "@supabase/supabase-js";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Link,
  notFound,
} from "@tanstack/react-router";
import { SessionContext, queryClient } from "./lib/session";
import { auth } from "./lib/client";
import { PageHeading } from "./ui/primitives";
import { Shell } from "./ui/Shell";
import { DemoLabel } from "./ui/DemoLabel";
import { Overview } from "./features/overview/Overview";
import { Account } from "./features/account/Account";
import { Files } from "./features/files/Files";
import { Guide } from "./features/guide/Guide";
import { ThisWeek } from "./features/weeks/ThisWeek";
import { PastWeek, PastWeeks } from "./features/weeks/PastWeeks";
import { StartPage } from "./features/weeks/StartPages";
import { later } from "./features/weeks/later";
import { MembersOnly, Membership } from "./features/members/Access";
import { FounderOnly, FounderArea } from "./features/founder/FounderArea";
import { Members } from "./features/founder/Members";
import { AddWeek } from "./features/founder/AddWeek";
/** the founder’s area, for the founder only. */
const founderOnly = (Page: () => JSX.Element) =>
  function FounderPage() {
    return (
      <FounderOnly>
        <Page />
      </FounderOnly>
    );
  };
/** The week's content, for members only. */
const membersOnly = (Page: () => JSX.Element) =>
  function MembersPage() {
    return (
      <MembersOnly>
        <Page />
      </MembersOnly>
    );
  };
/** A page the plan holds back from version 1 shows Page not found until it is switched on. */
const waitsFor = (on: boolean) => () => {
  if (!on) throw notFound();
};
const rootRoute = createRootRoute({
  component: Shell,
  notFoundComponent: () => (
    <>
      <PageHeading
        eyebrow="PAGE NOT FOUND"
        title="Let’s get you back on track."
      >
        That page isn’t part of Chilli Community.
      </PageHeading>
      <Link className="primary" to="/">
        Back to Home
      </Link>
    </>
  ),
});
const routeTree = rootRoute.addChildren([
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: membersOnly(Overview),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/membership",
    component: Membership,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/membership/pay",
    component: () => <Membership pay />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/recipes",
    component: membersOnly(() => <ThisWeek section="recipe" />),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/videos",
    component: membersOnly(() => <ThisWeek section="video" />),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/community",
    component: membersOnly(() => <ThisWeek section="post" />),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/this-week",
    component: membersOnly(ThisWeek),
  }),
  // Past weeks and the pages from the start wait (see later.ts): until then their addresses are not found.
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/past-weeks",
    beforeLoad: waitsFor(later.pastWeeks),
    component: membersOnly(PastWeeks),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/weeks/$number",
    beforeLoad: waitsFor(later.pastWeeks),
    component: membersOnly(PastWeek),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/yours/$slug",
    beforeLoad: waitsFor(later.startPages),
    component: membersOnly(StartPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/founder-area",
    component: founderOnly(FounderArea),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/founder-area/add-week",
    component: founderOnly(AddWeek),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/founder-area/members",
    component: founderOnly(Members),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/account",
    component: Account,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/files",
    component: Files,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/guide",
    component: Guide,
  }),
]);
const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const actor = useRef<string | undefined>(undefined);
  useEffect(() => {
    void auth.auth.getSession().then(({ data }) => {
      actor.current = data.session?.user.id;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = auth.auth.onAuthStateChange((_event, next) => {
      if (actor.current !== next?.user.id) queryClient.clear();
      actor.current = next?.user.id;
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (loading)
    return (
      <div className="startup-error" role="status">
        Opening Chilli Community…
      </div>
    );
  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider
          key={session?.user.id ?? "signed-out"}
          router={router}
        />
        <DemoLabel />
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
