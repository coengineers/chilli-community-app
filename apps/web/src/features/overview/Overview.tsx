import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Layers,
  UserRound,
  Folder,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { api } from "../../lib/client";
import { PageHeading } from "../../ui/primitives";
import { brand } from "../../brand";
import { RoughIcon } from "../../ui/RoughIcon";
export function Overview() {
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.profile.query(),
  });
  const name = profile.data?.displayName?.split(" ")[0];
  return (
    <>
      <PageHeading
        eyebrow="YOUR STARTING POINT"
        title={
          name ? "Welcome, " + name + "." : "Welcome to your next chapter."
        }
      >
        A little structure. Plenty of possibility. This is where your business
        app begins.
      </PageHeading>
      <section className="welcome-panel">
        <div>
          <span className="pill">
            <span />
            READY TO MAKE YOUR OWN
          </span>
          <h2>
            A strong foundation.
            <br />
            An open canvas.
          </h2>
          <p>
            Your account, private files and a space to build are already here.
            Start with the essentials, then shape the experience around the
            people you want to help.
          </p>
          <Link className="primary" to="/guide">
            Find your first step <ArrowRight size={17} />
          </Link>
        </div>
        {brand.illustrationUrl && (
          <div className="foundation-art" aria-hidden="true">
            <img src={brand.illustrationUrl} alt="" />
          </div>
        )}
      </section>
      <div className="section-heading">
        <h2>Make yourself at home</h2>
        <span>Three simple places to start</span>
      </div>
      <div className="start-cards">
        <Link to="/account" className="start-card">
          <span className="card-icon lavender">
            <RoughIcon name="community" draw={false} />
          </span>
          <span className="card-number">01</span>
          <h3>Add a familiar name</h3>
          <p>
            Make this space feel like yours. Start with the name you’d like to
            use.
          </p>
          <span className="card-link">
            Set up your account <ArrowUpRight size={18} />
          </span>
        </Link>
        <Link to="/files" className="start-card">
          <span className="card-icon peach">
            <RoughIcon name="vault" draw={false} />
          </span>
          <span className="card-number">02</span>
          <h3>Bring something with you</h3>
          <p>
            Keep a document or image in your own private space, ready when you
            need it.
          </p>
          <span className="card-link">
            Explore your files <ArrowUpRight size={18} />
          </span>
        </Link>
        <Link to="/guide" className="start-card">
          <span className="card-icon mint">
            <RoughIcon name="map-pin" draw={false} />
          </span>
          <span className="card-number">03</span>
          <h3>See what comes next</h3>
          <p>
            Understand what’s included and how this becomes an app for your
            business.
          </p>
          <span className="card-link">
            Read the short guide <ArrowUpRight size={18} />
          </span>
        </Link>
      </div>
      <section className="quiet-banner">
        <ShieldCheck size={25} />
        <div>
          <h3>Yours from the beginning.</h3>
          <p>
            Your account is private. Your business decides what gets built next.
          </p>
        </div>
        <span className="small-tag">THE ESSENTIALS, IN PLACE</span>
      </section>
    </>
  );
}
