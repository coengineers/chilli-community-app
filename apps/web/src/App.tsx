import { brand } from "./brand";
import { useState, useEffect } from "react";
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
import { Overview } from "./features/overview/Overview";
import { Account } from "./features/account/Account";
import { Files } from "./features/files/Files";
import { Guide } from "./features/guide/Guide";
import { ThisWeek } from "./features/weeks/ThisWeek";
import { PastWeek, PastWeeks } from "./features/weeks/PastWeeks";
import { StartPage } from "./features/weeks/StartPages";
const rootRoute = createRootRoute({
  component: Shell,
  notFoundComponent: () => (
    <>
      <PageHeading
        eyebrow={brand.notFoundEyebrow}
        title={brand.notFoundHeading}
      >
        {brand.notFoundDescription}
      </PageHeading>
      <Link className="primary" to="/">
        Back to overview
      </Link>
    </>
  ),
});
const routeTree = rootRoute.addChildren([
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: Overview,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/recipes",
    component: () => <ThisWeek section="recipe" />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/videos",
    component: () => <ThisWeek section="video" />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/community",
    component: () => <ThisWeek section="post" />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/this-week",
    component: ThisWeek,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/past-weeks",
    beforeLoad: () => {
      throw notFound();
    },
    component: PastWeeks,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/weeks/$number",
    beforeLoad: () => {
      throw notFound();
    },
    component: PastWeek,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/yours/$slug",
    beforeLoad: () => {
      throw notFound();
    },
    component: StartPage,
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
  useEffect(() => {
    void auth.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = auth.auth.onAuthStateChange((_event, next) => {
      if (!next) queryClient.clear();
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (loading)
    return (
      <div className="startup-error" role="status">
        Opening your workspace…
      </div>
    );
  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
