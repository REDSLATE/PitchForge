import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Server-side signup capture. No database is connected yet, so submissions are
 * appended to a JSONL log on the server (.run/signups.jsonl). Swap the body of
 * this handler for a DB insert once a DATABASE_URL is connected.
 */
const submitSignup = createServerFn({ method: "POST" })
  .validator((d: unknown) => d as { name: string; email: string })
  .handler(async ({ data }) => {
    const name = String(data.name ?? "").trim();
    const email = String(data.email ?? "").trim();
    // Basic validation done client-side too; guard here as well.
    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: "Please provide a valid name and email." };
    }
    const dir = join(process.cwd(), ".run");
    await mkdir(dir, { recursive: true });
    const line = JSON.stringify({
      name,
      email,
      at: new Date().toISOString(),
    });
    await appendFile(join(dir, "signups.jsonl"), line + "\n");
    return { ok: true };
  });

export const Route = createFileRoute("/")({
  component: Home,
});

type FormState = "idle" | "submitting" | "success" | "error";

function SignupForm({ compact = false }: { compact?: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<FormState>("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "submitting") return;
    const valid =
      name.trim().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    if (!valid) {
      setError("Please enter your name and a valid email address.");
      setState("error");
      return;
    }
    setState("submitting");
    setError("");
    try {
      const res = await submitSignup({ data: { name: name.trim(), email: email.trim() } });
      if (res.ok) {
        setState("success");
      } else {
        setError(res.error ?? "Something went wrong. Please try again.");
        setState("error");
      }
    } catch {
      setError("Something went wrong. Please try again.");
      setState("error");
    }
  }

  if (state === "success") {
    return (
      <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-6 py-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-200">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-emerald-900">You're on the list!</h3>
        <p className="mt-1 text-sm text-emerald-700">
          We'll let you know the moment PitchForge is ready.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "sm:grid-cols-[1fr_1fr_auto]"}`}>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          required
          autoComplete="name"
          className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm shadow-sm outline-none transition placeholder:text-gray-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@studio.com"
          required
          autoComplete="email"
          className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm shadow-sm outline-none transition placeholder:text-gray-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={state === "submitting"}
          className="group inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-200 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {state === "submitting" ? (
            <>
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              Signing up…
            </>
          ) : (
            <>
              Start generating
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 transition group-hover:translate-x-0.5">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </>
          )}
        </button>
      </div>
      {state === "error" && (
        <p className="mt-3 text-sm font-medium text-rose-600">{error}</p>
      )}
      <p className="mt-3 text-xs text-gray-400">
        Set your rates and brand once. No spam — we only write when it's ready. Unsubscribe anytime.
      </p>
    </form>
  );
}

function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#lg)" />
      <path d="M10 9v14M10 16h6a3.5 3.5 0 0 0 0-7h-6M16 16l4 7" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id="lg" x1="3" y1="3" x2="29" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366f1" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function SectionLabel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`mb-3 text-center text-xs font-semibold uppercase tracking-[0.2em] text-brand-600 ${className}`}>
      {children}
    </p>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-balance mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
      {children}
    </h2>
  );
}

function SectionSub({ children }: { children: React.ReactNode }) {
  return (
    <p className="mx-auto mt-4 max-w-xl text-center text-base text-gray-500 sm:text-lg">
      {children}
    </p>
  );
}

function Home() {
  return (
    <div className="min-h-dvh bg-white font-sans">
      {/* ===== Nav ===== */}
      <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/80 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="text-lg font-bold tracking-tight text-gray-900">
              Pitch<span className="text-brand-600">Forge</span>
            </span>
          </div>
          <nav className="hidden items-center gap-8 text-sm font-medium text-gray-600 md:flex">
            <a href="#how" className="transition hover:text-gray-900">How it works</a>
            <a href="#who" className="transition hover:text-gray-900">Who it's for</a>
            <a href="#pricing" className="transition hover:text-gray-900">Pricing</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              to="/app"
              className="hidden rounded-lg border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-100 sm:inline-block"
            >
              Try the generator
            </Link>
            <a
              href="#get-access"
              className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-700"
            >
              Get early access
            </a>
          </div>
        </div>
      </header>

      {/* ===== Hero ===== */}
      <section id="get-access" className="relative overflow-hidden">
        <div className="bg-grid mask-fade-b pointer-events-none absolute inset-0" aria-hidden />
        <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-gradient-to-tr from-brand-200/60 via-violet-200/60 to-pink-200/60 blur-3xl" aria-hidden />

        <div className="relative mx-auto max-w-4xl px-4 pb-16 pt-20 text-center sm:px-6 sm:pt-28">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-4 py-1.5 text-xs font-semibold text-brand-700">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500" />
            </span>
            AI proposal + quote generator
          </div>

          <h1 className="text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-gray-900 sm:text-6xl">
            Turn a pasted client brief into a{" "}
            <span className="text-gradient">polished, branded proposal</span> in
            seconds, not hours.
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-balance text-lg text-gray-600 sm:text-xl">
            Paste a brief, get an editable scope, timeline, and pricing — drawn from
            your own rates and your brand. Write winning proposals a fraction of the
            time.
          </p>

          <div className="mx-auto mt-10 max-w-2xl">
            <SignupForm />
          </div>

          <div className="mt-12 flex flex-col items-center gap-3">
            <Link
              to="/app"
              className="group inline-flex items-center justify-center gap-2 rounded-xl bg-accent-500 px-8 py-3.5 text-base font-bold text-gray-900 shadow-lg shadow-accent-500/30 transition hover:bg-accent-400 hover:shadow-xl"
            >
              Try the live generator
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 transition group-hover:translate-x-0.5">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </Link>
            <p className="text-sm text-gray-400">Set your rates, paste a brief, export a branded PDF — no signup needed for the demo.</p>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-medium text-gray-500">
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-emerald-500"><path d="M20 6 9 17l-5-5" /></svg>
              Free tier available
            </span>
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-emerald-500"><path d="M20 6 9 17l-5-5" /></svg>
              No credit card required
            </span>
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-emerald-500"><path d="M20 6 9 17l-5-5" /></svg>
              Your rates, your brand
            </span>
          </div>
        </div>

        {/* Mock proposal preview */}
        <div className="relative mx-auto max-w-5xl px-4 pb-20 sm:px-6">
          <div className="animate-float mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl shadow-brand-900/10">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <Logo className="h-7 w-7" />
                <div>
                  <p className="text-sm font-semibold text-gray-900">Studio North — Website Redesign</p>
                  <p className="text-xs text-gray-400">Project proposal · v1</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600">
                Drafted in 12s
              </span>
            </div>
            <div className="grid grid-cols-3 divide-x divide-gray-100">
              <div className="px-6 py-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Scope</p>
                <p className="mt-1 text-sm font-medium text-gray-800">Discovery, design system, 8 pages, CMS</p>
              </div>
              <div className="px-6 py-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Timeline</p>
                <p className="mt-1 text-sm font-medium text-gray-800">6–8 weeks</p>
              </div>
              <div className="bg-brand-50 px-6 py-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Estimate</p>
                <p className="mt-1 text-sm font-bold text-brand-700">$8,400</p>
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-gray-100 bg-gray-50 px-6 py-3 text-xs text-gray-400">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4"><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" /></svg>
              Branded PDF · export ready
            </div>
          </div>
        </div>
      </section>

      {/* ===== How it works ===== */}
      <section id="how" className="border-t border-gray-100 bg-gray-50/60 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>How it works</SectionLabel>
          <SectionTitle>From brief to branded proposal in three steps</SectionTitle>
          <SectionSub>No templates to wrestle, no blank pages, no 2 AM formatting.</SectionSub>

          <div className="mt-14 grid gap-6 sm:grid-cols-3">
            {[
              {
                n: "01",
                title: "Paste the brief",
                desc: "Drop in the email, call notes, or scope your client sent over. PitchForge reads intent automatically.",
                icon: (
                  <path d="M4 5h9M4 12h9M4 19h16" />
                ),
              },
              {
                n: "02",
                title: "Review what AI drafted",
                desc: "Scope, timeline, and pricing — built from your saved rate card and styled to your brand. Tweak anything.",
                icon: (
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                ),
              },
              {
                n: "03",
                title: "Export the branded PDF",
                desc: "Send a polished, scannable proposal that makes you look like the obvious choice.",
                icon: (
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                ),
              },
            ].map((s) => (
              <div
                key={s.n}
                className="group relative rounded-2xl border border-gray-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:border-brand-200 hover:shadow-xl hover:shadow-brand-500/10"
              >
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
                      {s.icon}
                    </svg>
                  </div>
                  <span className="text-3xl font-extrabold tracking-tight text-gray-200 group-hover:text-brand-100">{s.n}</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-500">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Who it's for ===== */}
      <section id="who" className="py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <SectionLabel className="!text-left">Built for</SectionLabel>
              <h2 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
                Made for people who win deals on the quality of their proposals.
              </h2>
              <p className="mt-5 text-base text-gray-500 sm:text-lg">
                If you're a solo freelancer or a 2–10 person agency — designer,
                developer, marketer — you know a great proposal is the difference
                between "sounds good" and "let's go". PitchForge takes the grunt
                work out so you can put the craft into every pitch.
              </p>
              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  "Solo freelancers",
                  "Small design studios",
                  "Dev & web agencies",
                  "Marketing consultants",
                ].map((t) => (
                  <li key={t} className="flex items-center gap-3 text-sm font-medium text-gray-700">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-600">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative">
              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-8 shadow-inner">
                <p className="text-sm font-medium text-gray-400">The old way</p>
                <ul className="mt-3 space-y-2 text-sm text-gray-500">
                  {["Reformat the last proposal for the umpteenth time", "Guess a timeline that actually holds up", "Manually recalc pricing when scope creeps"].map((t) => (
                    <li key={t} className="flex items-start gap-2.5"><span className="mt-0.5 text-rose-400">✕</span>{t}</li>
                  ))}
                </ul>
                <div className="my-6 border-t border-dashed border-gray-300" />
                <p className="text-sm font-medium text-brand-600">The PitchForge way</p>
                <ul className="mt-3 space-y-2 text-sm font-medium text-gray-800">
                  {["Paste the brief once and done", "Confident scope & timeline in seconds", "Pricing that reflects your real rates"].map((t) => (
                    <li key={t} className="flex items-start gap-2.5"><span className="mt-0.5 text-emerald-500">✓</span>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== Pricing preview ===== */}
      <section id="pricing" className="border-t border-gray-100 bg-gray-900 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionLabel>Pricing</SectionLabel>
          <h2 className="text-balance mx-auto max-w-2xl text-center text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Start free. Upgrade when you're ready to send it all.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-center text-base text-gray-400 sm:text-lg">
            Exact pricing is being finalized as we ship — here's how the tiers will
            shake out.
          </p>

          <div className="mt-14 grid gap-6 lg:grid-cols-2">
            {/* Free */}
            <div className="flex flex-col rounded-2xl border border-gray-700 bg-gray-800/50 p-8">
              <h3 className="text-lg font-semibold text-white">Free</h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-white">$0</span>
                <span className="text-gray-400">/mo</span>
              </div>
              <p className="mt-2 text-sm text-gray-400">Try the loop, see the magic.</p>
              <ul className="mt-6 space-y-3 text-sm text-gray-300">
                {["A few proposal generations per month", "Shareable online preview", "PitchForge watermark on exports", "Your saved rates & brand"].map((t) => (
                  <li key={t} className="flex items-start gap-2.5"><span className="mt-0.5 text-brand-400">✓</span>{t}</li>
                ))}
              </ul>
            </div>

            {/* Paid */}
            <div className="relative flex flex-col rounded-2xl bg-gradient-to-br from-brand-600 to-violet-700 p-8 shadow-2xl shadow-brand-900/40">
              <span className="absolute -top-3 right-6 rounded-full bg-accent-500 px-3 py-1 text-xs font-bold uppercase tracking-wide text-gray-900">
                Best for pros
              </span>
              <h3 className="text-lg font-semibold text-white">Pro</h3>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-white">from $19</span>
                <span className="text-brand-100">/mo</span>
              </div>
              <p className="mt-2 text-sm text-brand-100">Unlimited — close deals, not tabs.</p>
              <ul className="mt-6 space-y-3 text-sm text-white">
                {["Unlimited proposal generations", "Branded, watermark-free PDF export", "Saved rate cards & proposal templates", "Custom timeline & pricing logic", "Priority support"].map((t) => (
                  <li key={t} className="flex items-start gap-2.5"><span className="mt-0.5 text-white">✓</span>{t}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-8 text-center text-sm text-gray-500">
            Prices to be finalized once we ship. Join the list and be the first to know.
          </p>
          <div className="mt-6 text-center">
            <a
              href="#get-access"
              className="inline-flex items-center gap-2 rounded-xl bg-accent-500 px-6 py-3 text-sm font-semibold text-gray-900 shadow-lg shadow-accent-500/20 transition hover:bg-accent-400"
            >
              Get early access
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
            </a>
          </div>
        </div>
      </section>

      {/* ===== CTA ===== */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-balance text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            Stop rewriting proposals. Start winning them.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base text-gray-500 sm:text-lg">
            Be first in line when PitchForge launches. Set your rates once and ship
            proposals that look like you at your best.
          </p>
          <div className="mx-auto mt-10 max-w-xl">
            <SignupForm />
          </div>
        </div>
      </section>

      {/* ===== Footer ===== */}
      <footer className="border-t border-gray-100 bg-gray-50 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <Logo className="h-7 w-7" />
            <span className="text-base font-bold tracking-tight text-gray-900">
              Pitch<span className="text-brand-600">Forge</span>
            </span>
          </div>
          <p className="text-sm text-gray-400">
            © {new Date().getFullYear()} PitchForge. AI proposal & quote generator for freelancers and small agencies.
          </p>
        </div>
      </footer>
    </div>
  );
}
