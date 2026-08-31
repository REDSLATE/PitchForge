import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { generateProposalFromBrief } from "~/lib/llm";
import { exportProposalPdf } from "~/lib/pdf";
import { listProposals, loadRateCard, saveProposal, saveRateCard } from "~/lib/storage";
import {
  lineItemPrice,
  proposalTotal,
  type LineItem,
  type Proposal,
  type RateCard,
  type RateCardService,
  type RateType,
} from "~/lib/types";

// ===== Server functions =====

const loadRateCardFn = createServerFn().handler(async () => {
  return await loadRateCard();
});

const saveRateCardFn = createServerFn({ method: "POST" })
  .validator((d: unknown) => d as { services: RateCardService[] })
  .handler(async ({ data }) => {
    return await saveRateCard(data.services);
  });

const generateProposalFn = createServerFn({ method: "POST" })
  .validator((d: unknown) => d as { brief: string; rateCard: RateCard })
  .handler(async ({ data }) => {
    const result = await generateProposalFromBrief(data.brief, data.rateCard);
    // Persist the generated proposal to history on the server.
    await saveProposal(result.proposal).catch(() => {});
    return result;
  });

const recentProposalsFn = createServerFn().handler(async () => {
  return await listProposals();
});

export const Route = createFileRoute("/app")({
  component: GeneratorPage,
});

// ===== Small UI helpers =====

const uid = () => Math.random().toString(36).slice(2, 9);

function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#lg2)" />
      <path d="M10 9v14M10 16h6a3.5 3.5 0 0 0 0-7h-6M16 16l4 7" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id="lg2" x1="3" y1="3" x2="29" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366f1" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-500">{children}</label>;
}

const inputCls =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm outline-none transition placeholder:text-gray-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-100";

// ===== Generator page =====

function GeneratorPage() {
  const [rateCard, setRateCard] = useState<RateCard | null>(null);
  const [brief, setBrief] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<{ kind: "warn" | "ok" | "err"; text: string } | null>(null);
  const [watermark, setWatermark] = useState(true);
  const [recent, setRecent] = useState<Proposal[]>([]);
  const proposalRef = useRef<HTMLDivElement>(null);
  const briefRef = useRef<HTMLTextAreaElement>(null);

  // Load saved rate card + recent proposals on mount.
  useEffect(() => {
    (async () => {
      const [card, recents] = await Promise.all([
        loadRateCardFn(),
        recentProposalsFn(),
      ]);
      setRateCard(card);
      setRecent(recents);
    })();
  }, []);

  // ---- Rate card editing ----
  const services = rateCard?.services ?? EMPTY_SERVICES;
  const defaultService: RateCardService = { id: uid(), name: "", type: "hourly", rate: 0 };

  function patchService(id: string, patch: Partial<RateCardService>) {
    setRateCard((prev) => {
      const list = (prev?.services ?? EMPTY_SERVICES).map((s) => (s.id === id ? { ...s, ...patch } : s));
      return { services: list, updatedAt: prev?.updatedAt ?? Date.now() };
    });
  }
  function addService() {
    setRateCard((prev) => ({
      services: [...(prev?.services ?? []), { ...defaultService }],
      updatedAt: prev?.updatedAt ?? Date.now(),
    }));
  }
  function removeService(id: string) {
    setRateCard((prev) => ({
      services: (prev?.services ?? []).filter((s) => s.id !== id),
      updatedAt: prev?.updatedAt ?? Date.now(),
    }));
  }
  const handleSaveRateCard = useCallback(async () => {
    const valid = services.filter((s) => s.name.trim() && s.rate > 0);
    if (!valid.length) {
      setNotice({ kind: "err", text: "Add at least one service with a name and a rate before saving." });
      return;
    }
    await saveRateCardFn({ data: { services: valid } });
    setRateCard((prev) => ({ services: valid, updatedAt: prev?.updatedAt ?? Date.now() }));
    setNotice({ kind: "ok", text: "Rate card saved. It's now the source of truth for every proposal's pricing." });
  }, [services]);

  // ---- Generate ----
  const handleGenerate = useCallback(async () => {
    if (!brief.trim()) {
      setNotice({ kind: "err", text: "Paste a client brief first." });
      briefRef.current?.focus();
      return;
    }
    const card = rateCard ?? { services: [], updatedAt: Date.now() };
    setGenerating(true);
    setNotice(null);
    try {
      const result = await generateProposalFn({ data: { brief: brief.trim(), rateCard: card } });
      setProposal(result.proposal);
      setNotice({
        kind: result.live ? "ok" : "warn",
        text: result.live
          ? "Drafted with live AI — review and tweak below."
          : result.error ?? "Live AI not configured — showing sample output.",
      });
      setRecent((prev) => [result.proposal, ...prev].slice(0, 20));
      setTimeout(() => proposalRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Generation failed. Try again." });
    } finally {
      setGenerating(false);
    }
  }, [brief, rateCard]);

  // ---- Proposal editing ----
  function patchProposal(patch: Partial<Proposal>) {
    setProposal((prev) => (prev ? { ...prev, ...patch } : prev));
  }
  function patchScope(id: string, patch: Partial<{ title: string; description: string }>) {
    setProposal((prev) =>
      prev ? { ...prev, scope: prev.scope.map((s) => (s.id === id ? { ...s, ...patch } : s)) } : prev
    );
  }
  function patchItem(id: string, patch: Partial<LineItem>) {
    setProposal((prev) =>
      prev ? { ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) } : prev
    );
  }
  function addItem() {
    setProposal((prev) =>
      prev
        ? { ...prev, items: [...prev.items, { id: uid(), name: "", type: "hourly", rate: 0, hours: 0 }] }
        : prev
    );
  }
  function removeItem(id: string) {
    setProposal((prev) => (prev ? { ...prev, items: prev.items.filter((i) => i.id !== id) } : prev));
  }
  function voidProposal() {
    setProposal(null);
    setNotice(null);
  }

  const total = proposal ? proposalTotal(proposal) : 0;

  return (
    <div className="min-h-dvh bg-gray-50 font-sans">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo />
            <span className="text-lg font-bold tracking-tight text-gray-900">
              Pitch<span className="text-brand-600">Forge</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 sm:inline-flex">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Generator
            </span>
            <Link
              to="/"
              className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-700"
            >
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
            Build a proposal
          </h1>
          <p className="mt-2 max-w-2xl text-gray-500">
            Set your rates once, paste any brief, and get an editable, branded proposal in seconds.
          </p>
        </div>

        {notice && (
          <div
            className={`mb-6 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              notice.kind === "err"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            <span className="flex items-center gap-2">
              <span className="text-base leading-none">ℹ</span> {notice.text}
            </span>
            <button onClick={() => setNotice(null)} className="shrink-0 opacity-60 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          {/* ===== Left: Rate card ===== */}
          <aside className="space-y-6">
            <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-gray-900">Rate card</h2>
                  <p className="text-xs text-gray-400">Your services + rates — the source of truth for pricing.</p>
                </div>
                <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-600">
                  Saved {rateCard ? "✓" : "—"}
                </span>
              </div>

              <div className="space-y-3">
                {services.length === 0 && (
                  <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-center text-xs text-gray-400">
                    No services yet. Add one below.
                  </p>
                )}
                {services.map((s) => (
                  <div key={s.id} className="rounded-xl border border-gray-200 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={s.name}
                        onChange={(e) => patchService(s.id, { name: e.target.value })}
                        placeholder="Service name"
                        className="w-full bg-transparent text-sm font-semibold text-gray-900 outline-none placeholder:text-gray-400"
                      />
                      <button
                        onClick={() => removeService(s.id)}
                        aria-label="Remove service"
                        className="shrink-0 text-gray-300 transition hover:text-rose-500"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex overflow-hidden rounded-lg border border-gray-200">
                        {(["hourly", "fixed"] as RateType[]).map((t) => (
                          <button
                            key={t}
                            onClick={() => patchService(s.id, { type: t })}
                            className={`px-2.5 py-1.5 text-xs font-semibold capitalize transition ${
                              s.type === t ? "bg-brand-600 text-white" : "bg-white text-gray-500 hover:bg-gray-50"
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">$</span>
                        <input
                          type="number"
                          min={0}
                          value={s.rate || ""}
                          onChange={(e) => patchService(s.id, { rate: Number(e.target.value) })}
                          placeholder={s.type === "hourly" ? "per hr" : "flat"}
                          className="w-full rounded-lg border border-gray-200 py-1.5 pl-7 pr-2 text-sm text-gray-900 outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={addService}
                className="mt-3 w-full rounded-lg border border-dashed border-brand-300 py-2 text-sm font-semibold text-brand-600 transition hover:bg-brand-50"
              >
                + Add service
              </button>
              <button
                onClick={handleSaveRateCard}
                className="mt-3 w-full rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700"
              >
                Save rate card
              </button>
            </section>
          </aside>

          {/* ===== Right: brief + proposal ===== */}
          <section className="space-y-6">
            {/* Brief input */}
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-gray-900">1 · Paste the client brief</h2>
              <p className="mb-3 text-xs text-gray-400">
                Drop in the email, call notes, or scope your client sent over.
              </p>
              <textarea
                ref={briefRef}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                rows={7}
                placeholder={
                  "e.g. Hi, we're an e-commerce brand launching a new product line. We need a modern website with a product catalog, a simple checkout, and integrations with our inventory system. We'd love a clean, bold design that matches our brand. Budget is flexible — what would you recommend?"
                }
                className={inputCls + " resize-y"}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-gray-400">
                  Need a sample?{" "}
                  <button
                    type="button"
                    onClick={() =>
                      setBrief(
                        "We're a small bakery opening a second location and need a fresh brand identity plus a simple ordering website. Looking for a logo refresh, a one-page site with an online order form, and social media templates. We hope to launch within 6 weeks."
                      )
                    }
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    Use an example brief
                  </button>
                </p>
                <button
                  onClick={handleGenerate}
                  disabled={generating}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {generating ? (
                    <>
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                      </svg>
                      Generating…
                    </>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                        <path d="M12 3v12" />
                        <path d="m7 10 5 5 5-5" />
                        <path d="M5 21h14" />
                      </svg>
                      Generate proposal
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Editable proposal */}
            {proposal && (
              <div ref={proposalRef} className="scroll-mt-20 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">2 · Your editable proposal</h2>
                    <p className="text-xs text-gray-400">Tweak anything — prices re-total live.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={voidProposal}
                      className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-500 transition hover:bg-gray-50"
                    >
                      Discard
                    </button>
                  </div>
                </div>

                {/* Title + timeline */}
                <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
                  <div>
                    <FieldLabel>Proposal title</FieldLabel>
                    <input
                      value={proposal.title}
                      onChange={(e) => patchProposal({ title: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Timeline</FieldLabel>
                    <input
                      value={proposal.timeline}
                      onChange={(e) => patchProposal({ timeline: e.target.value })}
                      className={inputCls}
                      placeholder="6–8 weeks"
                    />
                  </div>
                </div>

                {/* Scope */}
                <FieldLabel>Scope of work</FieldLabel>
                <div className="mb-4 space-y-3">
                  {proposal.scope.map((s) => (
                    <div key={s.id} className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                      <input
                        value={s.title}
                        onChange={(e) => patchScope(s.id, { title: e.target.value })}
                        className="mb-2 w-full bg-transparent text-sm font-semibold text-gray-900 outline-none"
                      />
                      <textarea
                        value={s.description}
                        onChange={(e) => patchScope(s.id, { description: e.target.value })}
                        rows={2}
                        className="w-full resize-y bg-transparent text-sm text-gray-600 outline-none"
                      />
                    </div>
                  ))}
                </div>

                {/* Line items */}
                <div className="mb-3 flex items-center justify-between">
                  <FieldLabel>Estimate</FieldLabel>
                  <button
                    onClick={addItem}
                    className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-600 transition hover:bg-brand-100"
                  >
                    + Add line item
                  </button>
                </div>
                <div className="space-y-3">
                  {proposal.items.map((it) => {
                    const amount = lineItemPrice(it);
                    return (
                      <div key={it.id} className="grid items-start gap-3 rounded-xl border border-gray-100 bg-white p-3 sm:grid-cols-[1fr_160px_120px_110px_auto]">
                        <input
                          value={it.name}
                          onChange={(e) => patchItem(it.id, { name: e.target.value })}
                          placeholder="Item name"
                          className="w-full border-b border-transparent bg-transparent text-sm font-semibold text-gray-900 outline-none focus:border-brand-300"
                        />
                        <div className="flex overflow-hidden rounded-lg border border-gray-200">
                          {(["hourly", "fixed"] as RateType[]).map((t) => (
                            <button
                              key={t}
                              onClick={() => patchItem(it.id, { type: t })}
                              className={`flex-1 px-2 py-1.5 text-[11px] font-semibold capitalize transition ${
                                it.type === t ? "bg-brand-600 text-white" : "bg-white text-gray-500 hover:bg-gray-50"
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                        {it.type === "hourly" ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              value={it.hours ?? 0}
                              onChange={(e) => patchItem(it.id, { hours: Number(e.target.value) })}
                              className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none focus:border-brand-400"
                            />
                            <span className="text-xs text-gray-400">hrs</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              value={it.qty ?? 1}
                              onChange={(e) => patchItem(it.id, { qty: Number(e.target.value) })}
                              className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none focus:border-brand-400"
                            />
                            <span className="text-xs text-gray-400">qty</span>
                          </div>
                        )}
                        <div className="relative">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">$</span>
                          <input
                            type="number"
                            min={0}
                            value={it.rate || ""}
                            onChange={(e) => patchItem(it.id, { rate: Number(e.target.value) })}
                            className="w-full rounded-lg border border-gray-200 py-1.5 pl-6 pr-2 text-sm outline-none focus:border-brand-400"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-brand-700">${amount.toLocaleString()}</span>
                          <button
                            onClick={() => removeItem(it.id)}
                            aria-label="Remove item"
                            className="text-gray-300 transition hover:text-rose-500"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {proposal.items.length === 0 && (
                    <p className="rounded-lg border border-dashed border-gray-300 py-4 text-center text-xs text-gray-400">
                      No line items yet — add one to build the estimate.
                    </p>
                  )}
                </div>

                {/* Total + export */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-50 px-5 py-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Total estimate</p>
                    <p className="text-3xl font-extrabold text-brand-700">${total.toLocaleString()}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-500">
                      <span className={watermark ? "font-semibold text-gray-900" : "text-gray-400"}>Free (watermarked)</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={watermark}
                        onClick={() => setWatermark((w) => !w)}
                        className={`relative h-5 w-9 rounded-full transition ${watermark ? "bg-brand-400" : "bg-emerald-500"}`}
                      >
                        <span
                          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${watermark ? "left-0.5" : "left-[18px]"}`}
                        />
                      </button>
                      <span className={!watermark ? "font-semibold text-emerald-600" : "text-gray-400"}>Pro (clean)</span>
                    </label>
                    <button
                      onClick={() => exportProposalPdf(proposal, { watermark })}
                      className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-gray-700"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                        <path d="M14 2v6h6" />
                        <path d="M12 18v-6" />
                        <path d="m9 15 3 3 3-3" />
                      </svg>
                      Export branded PDF
                    </button>
                    <p className="text-[10px] text-gray-400">
                      {watermark ? "Free tier — includes PitchForge watermark." : "Pro — watermark-free export."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Recent proposals */}
            {recent.length > 0 && (
              <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <h2 className="mb-3 text-base font-bold text-gray-900">Recent proposals</h2>
                <ul className="divide-y divide-gray-100">
                  {recent.slice(0, 5).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-800">{p.title}</p>
                        <p className="text-xs text-gray-400">
                          {new Date(p.createdAt).toLocaleString()} · {p.items.length} items
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setProposal(p);
                          setWatermark(true);
                          proposalRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="shrink-0 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-50"
                      >
                        Open
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

const EMPTY_SERVICES: RateCardService[] = [];
