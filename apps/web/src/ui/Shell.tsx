import { captureMode } from "../lib/capture";
import { useState, useEffect, useContext, useRef } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Home,
  Folder,
  UserRound,
  CircleHelp,
  Layers,
  ArrowRight,
  Sparkles,
  ChevronRight,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import { SessionContext, queryClient } from "../lib/session";
import { auth, config } from "../lib/client";
import { SignIn } from "../features/auth/SignIn";
import { Notice } from "./primitives";
import { Brand } from "./Brand";
import { brand } from "../brand";
import { RoughIcon } from "./RoughIcon";
import { useAccess } from "../features/members/Access";
import { later } from "../features/weeks/later";
const nav = (
  [
    { to: "/", text: "Home", icon: Home },
    { to: "/this-week", text: "This week", icon: Home },
    { to: "/recipes", text: "Recipes", icon: Home },
    { to: "/videos", text: "Videos", icon: Home },
    { to: "/community", text: "Community", icon: Home },
    { to: "/past-weeks", text: "Past weeks", icon: Home },
    { to: "/account", text: "My account", icon: UserRound },
  ] as const
).filter(({ to }) => later.pastWeeks || to !== "/past-weeks");
function Navigation() {
  // The founder's area shows only for the founder; the page itself also refuses anyone else.
  const founder = useAccess().data?.founder === true;
  const items = founder
    ? [...nav, { to: "/founder-area", text: brand.founderArea, icon: Home }]
    : nav;
  return (
    <nav aria-label="Main navigation">
      {items.map(({ to, text }) => (
        <Link
          key={to}
          to={to}
          className="nav-link"
          activeProps={{
            className: "nav-link active",
            "aria-current": "page",
          }}
          activeOptions={{ exact: true }}
        >
          <RoughIcon
            name={
              to === "/"
                ? "workshop"
                : to === "/this-week"
                  ? "calendar"
                  : to === "/past-weeks"
                    ? "book"
                    : to === "/files"
                      ? "vault"
                      : to === "/account"
                        ? "community"
                        : to === "/founder-area"
                          ? "lock"
                          : "question"
            }
            draw={false}
          />
          {text}
        </Link>
      ))}
    </nav>
  );
}
export function Shell() {
  const session = useContext(SessionContext);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = mobileDialog.current;
    if (mobileOpen && element) {
      element.showModal();
      return () => element.close();
    }
  }, [mobileOpen]);
  // Signing in from a scrolled page starts the member at the top of Home.
  const signedIn = Boolean(session);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [signedIn]);
  const [signoutError, setSignoutError] = useState("");
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [pathname]);
  if (!session) return <SignIn />;
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <dialog
        id="mobile-navigation"
        ref={mobileDialog}
        aria-label="Main navigation"
        className="mobile-navigation"
        onCancel={() => setMobileOpen(false)}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const elements = event.currentTarget.querySelectorAll<HTMLElement>(
            "a[href], button:not(:disabled)",
          );
          const first = elements[0],
            last = elements[elements.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <div className="mobile-navigation-heading">
          <Brand compact />
          <button
            className="icon-button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <Navigation />
      </dialog>
      <aside aria-label="Chilli Community" className="sidebar">
        <Link to="/" className="brand">
          <Brand />
        </Link>
        <Navigation />
        <div className="sidebar-bottom">
          <div className="sidebar-footer">
            <span>{brand.footer}</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
            >
              <Menu size={20} />
            </button>
            <span>{brand.name}</span>
            <ChevronRight size={14} />
            <strong>
              {nav.find((n) => n.to === pathname)?.text ??
                (later.pastWeeks && pathname.startsWith("/weeks/")
                  ? "Past weeks"
                  : later.startPages && pathname.startsWith("/yours/")
                    ? "Yours from the start"
                    : pathname.startsWith("/founder-area")
                      ? brand.founderArea
                      : pathname.startsWith("/membership")
                        ? "Membership"
                        : "Page")}
            </strong>
          </div>
          <div className="topbar-actions">
            {config.local && !captureMode && (
              <span className="preview-badge">
                <span />
                Local preview
              </span>
            )}
            <Link to="/account" className="avatar" aria-label="Open my account">
              <UserRound size={19} />
            </Link>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          <Outlet />
          {signoutError && <Notice error>{signoutError}</Notice>}
        </main>
        <footer className="main-footer">
          <span>{brand.footer}</span>
          <button
            className="text-button"
            onClick={() =>
              void auth.auth
                .signOut({ scope: config.demo ? "local" : "global" })
                .then(({ error }) => {
                  if (error)
                    setSignoutError("Could not sign out. Please try again.");
                  else queryClient.clear();
                })
            }
          >
            <LogOut size={15} /> Sign out
          </button>
        </footer>
      </div>
    </div>
  );
}
