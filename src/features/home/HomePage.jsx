/*
HOMEPAGE (/): for home inspectors. Sections, top to bottom:
  1. Hero: the promise, sign-up buttons, and the product itself (an example
     inspection moving through its four steps).
  2. How your clients book: four steps.
  3. The field app: what works on site (dark band).
  4. Closing call to sign up, then the footer.
No prices, numbers or testimonials are claimed: none exist yet.
Styles: home.css.
*/
import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Download,
  FileText,
  MessageSquareText,
  Smartphone,
  WifiOff,
} from "lucide-react";
import Brand from "../accounts/Brand.jsx";
import ProgressSteps from "../bookings/components/ProgressSteps.jsx";
import "./home.css";

// An example inspection for the hero; its steps tick one after another.
const EXAMPLE_STAGES = ["requested", "confirmed", "in_progress", "completed"];
function ExampleCard() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStage(3);
      return;
    }
    const timer = setInterval(() => setStage((s) => (s < 3 ? s + 1 : s)), 900);
    return () => clearInterval(timer);
  }, []);
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
  const status = EXAMPLE_STAGES[stage];
  const request = {
    status,
    created_at: day(-3),
    confirmedAt: stage >= 1 ? day(-2) : null,
    started_at: stage >= 2 ? day(-1) : null,
    report_delivered_at: stage >= 3 ? day(0) : null,
    timezone: "America/Toronto",
  };
  return (
    <figure
      className="hm-example"
      aria-label="Example: one inspection in NIDEL"
    >
      <div className="hm-example-head">
        <span className="n-label">Example inspection</span>
        <span className={"n-badge is-" + status}>
          {["New request", "Confirmed", "In progress", "Report sent"][stage]}
        </span>
      </div>
      <strong className="hm-example-address">27 Birch Lane, Oakville</strong>
      <span className="hm-example-meta">
        Pre-purchase inspection · Detached home · $450 CAD
      </span>
      <ProgressSteps
        request={request}
        landing={["requested", "confirmed", "inspected", "report"][stage]}
      />
      <figcaption>
        {
          [
            "Jamie books from your link. No account.",
            "You confirm the time and fee. Jamie gets an email.",
            "You inspect, room by room, on your phone.",
            "Jamie downloads the report from a private link.",
          ][stage]
        }
      </figcaption>
    </figure>
  );
}

// What the field app does (section 3).
const FIELD_FEATURES = [
  {
    icon: Smartphone,
    title: "Walk order",
    text: "One section per screen, in the order you walk the house.",
  },
  {
    icon: ClipboardCheck,
    title: "Ratings with photos",
    text: "Pass, Marginal, Defective or Not inspected, each with its photos.",
  },
  {
    icon: MessageSquareText,
    title: "Comments that learn",
    text: "Tap the phrases you use most instead of typing them again.",
  },
  {
    icon: WifiOff,
    title: "Works without signal",
    text: "Photos wait on the phone and upload when you're back online.",
  },
  {
    icon: FileText,
    title: "Report in one step",
    text: "A PDF report from what you captured, or upload your own.",
  },
  {
    icon: Download,
    title: "Installs like an app",
    text: "Add NIDEL to your home screen and open it like any other app.",
  },
];

// How clients book (section 2).
const BOOKING_STEPS = [
  [
    "You share your link",
    "In a text, your email signature, or your website's Book button.",
  ],
  [
    "They fill four short steps",
    "What and where, a day and time, their details and files. No account.",
  ],
  [
    "You confirm time and fee",
    "Two taps. They get an email with a private page to follow along.",
  ],
  [
    "They get the report",
    "A download link that works for 7 days, then one email asking for a rating.",
  ],
];

export default function HomePage() {
  useEffect(() => {
    document.title =
      "NIDEL Inspect · Booking page and field app for home inspectors";
  }, []);
  return (
    <div className="hm">
      <header className="hm-bar">
        <div className="hm-wrap hm-bar-inner">
          <Brand href="/" />
          <nav aria-label="Account">
            <a className="n-btn is-ghost is-small" href="/login">
              Log in
            </a>
            <a className="n-btn is-small" href="/signup">
              Sign up
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="hm-hero" aria-labelledby="hm-title">
          <div className="hm-wrap hm-hero-inner">
            <div className="hm-hero-copy">
              <h1 id="hm-title">
                Get booked from <em>one link</em>. Inspect from your phone.
              </h1>
              <p className="hm-lead">
                A booking page your clients use without an account, and a field
                app for photos, ratings and the report.
              </p>
              <div className="hm-actions">
                <a className="n-btn hm-cta" href="/signup">
                  Create your booking page{" "}
                  <ArrowRight size={18} aria-hidden="true" />
                </a>
                <a className="n-btn is-secondary hm-cta" href="/login">
                  Log in
                </a>
              </div>
              <ul className="hm-ticks">
                <li>
                  <Check size={16} aria-hidden="true" /> No app store needed
                </li>
                <li>
                  <Check size={16} aria-hidden="true" /> CAD or USD
                </li>
                <li>
                  <Check size={16} aria-hidden="true" /> Clients never sign up
                </li>
              </ul>
            </div>
            <ExampleCard />
          </div>
        </section>

        <section className="hm-section" aria-labelledby="hm-how">
          <div className="hm-wrap">
            <header className="hm-section-head">
              <p className="hm-eyebrow">Booking</p>
              <h2 id="hm-how">How your clients book</h2>
            </header>
            <ol className="hm-steps">
              {BOOKING_STEPS.map(([title, text], i) => (
                <li key={title}>
                  <b aria-hidden="true">{i + 1}</b>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="hm-section hm-field" aria-labelledby="hm-field">
          <div className="hm-wrap">
            <header className="hm-section-head">
              <p className="hm-eyebrow">Field app</p>
              <h2 id="hm-field">Built for the basement, not the desk</h2>
              <p>
                The inspection happens on your phone, one hand free, often
                without signal.
              </p>
            </header>
            <ul className="hm-features">
              {FIELD_FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <span className="hm-feature-icon" aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="hm-section" aria-labelledby="hm-close">
          <div className="hm-wrap">
            <div className="hm-close">
              <div>
                <h2 id="hm-close">Set up your booking page tonight.</h2>
                <ul>
                  {[
                    "Your services, prices and service areas",
                    "Your working hours and time off",
                    "Canada or the USA: CAD or USD",
                  ].map((x) => (
                    <li key={x}>
                      <Check size={16} aria-hidden="true" /> {x}
                    </li>
                  ))}
                </ul>
              </div>
              <a className="n-btn hm-cta" href="/signup">
                Create your account <ArrowRight size={18} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="hm-foot">
        <div className="hm-wrap hm-foot-inner">
          <Brand href="/" size={22} />
          <span>
            Booking a home inspection? Use the link your inspector sent you.
          </span>
          <span>© {new Date().getFullYear()} NIDEL Inspect</span>
        </div>
      </footer>
    </div>
  );
}
