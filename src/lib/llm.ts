// Server-side LLM integration for proposal generation.
//
// CREDENTIALS COME FROM ENV, NEVER HARDCODED:
//   - OPENAI_API_KEY (required for live AI)
//   - OPENAI_MODEL       (default "gpt-4o-mini")
//   - OPENAI_BASE_URL    (optional; for OpenAI-compatible proxies)
//
// If OPENAI_API_KEY is absent OR the call fails for any reason, we return a
// clearly-labeled mock/sample proposal so the product click-through still works
// end-to-end for demos. The caller surfaces the "Live AI not configured" notice.

import type {
  LineItem,
  Proposal,
  RateCard,
  ScopeItem,
} from "./types";

const RANDOM_ID = () => Math.random().toString(36).slice(2, 10);

export interface GenerateResult {
  live: boolean;
  proposal: Proposal;
  error?: string;
}

interface LlmOutput {
  title?: string;
  timeline?: string;
  scope?: { title?: string; description?: string }[];
  items?: { name?: string; type?: "hourly" | "fixed"; rate?: number; hours?: number; qty?: number; note?: string }[];
}

/**
 * Generate a structured proposal from a client brief + the user's rate card.
 * Returns mock output when live AI isn't configured or fails.
 */
export async function generateProposalFromBrief(
  brief: string,
  rateCard: RateCard
): Promise<GenerateResult> {
  const key = process.env.OPENAI_API_KEY;

  // 1) Try live AI if a key is configured.
  if (key) {
    try {
      const parsed = await callLlm(brief, rateCard, key);
      const proposal = buildProposal(brief, parsed);
      return { live: true, proposal };
    } catch (err) {
      // Fall through to mock below; surface the reason.
      const msg = err instanceof Error ? err.message : String(err);
      const proposal = buildProposal(brief, mockOutput(rateCard));
      return {
        live: false,
        proposal,
        error: `Live AI failed (${msg}) — showing sample output.`,
      };
    }
  }

  // 2) No key configured — serve a sample so the flow still works.
  const proposal = buildProposal(brief, mockOutput(rateCard));
  return {
    live: false,
    proposal,
    error: "Live AI not configured — showing sample output.",
  };
}

async function callLlm(brief: string, rateCard: RateCard, key: string): Promise<LlmOutput> {
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";

  const serviceList = rateCard.services
    .map((s) => {
      const price = s.type === "hourly" ? `$${s.rate}/hr` : `$${s.rate} flat`;
      return `- "${s.name}" (${s.type}) ${price}`;
    })
    .join("\n");

  const system =
    "You are PitchForge, an expert proposal writer for freelancers and small agencies. " +
    "You turn a client brief plus the user's rate card into a clear, scannable project " +
    "proposal. Respond with STRICT JSON only (no markdown, no commentary) in exactly this shape:\n" +
    JSON.stringify(
      {
        title: "short proposal title e.g. \"Acme — Website Redesign\"",
        timeline: "human timeline e.g. \"6–8 weeks\"",
        scope: [
          { title: "Phase / work item", description: "one or two sentences" },
        ],
        items: [
          {
            name: "line item name (from the rate card or derived)",
            type: "hourly | fixed",
            rate: 0,
            // for hourly: estimated hours
            hours: 0,
            // for fixed: optional quantity, default 1
            qty: 1,
            note: "optional short note",
          },
        ],
      },
      null,
      2
    ) +
    "\n\nDerive pricing ONLY from the rate card's services. If the brief implies work not on " +
    "the rate card, you may add a reasonable line item but note it. Keep scope to 3–6 items.";

  const user = `CLIENT BRIEF:\n"""\n${brief}\n"""\n\nMY RATE CARD:\n${serviceList}\n`;

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.5,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LLM HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content ?? "";
  const parsed = JSON.parse(content) as LlmOutput;

  // Validate shape; throw so caller falls back to mock.
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.scope)) {
    throw new Error("LLM returned an unexpected shape.");
  }
  return parsed;
}

function buildProposal(brief: string, out: LlmOutput): Proposal {
  const scope: ScopeItem[] = (out.scope ?? []).map((s, i) => ({
    id: `scope-${i}-${RANDOM_ID()}`,
    title: String(s.title ?? `Work item ${i + 1}`),
    description: String(s.description ?? ""),
  }));

  const items: LineItem[] = (out.items ?? []).map((it, i) => {
    const isFixed = it.type === "fixed";
    const base: LineItem = {
      id: `item-${i}-${RANDOM_ID()}`,
      name: String(it.name ?? `Line item ${i + 1}`),
      type: isFixed ? "fixed" : "hourly",
      rate: Number(it.rate ?? 0),
      note: it.note ? String(it.note) : undefined,
    };
    if (isFixed) {
      const q = Number(it.qty);
      base.qty = Number.isFinite(q) && q > 0 ? q : 1;
    } else {
      const h = Number(it.hours);
      base.hours = Number.isFinite(h) && h >= 0 ? h : 0;
    }
    return base;
  });

  return {
    id: "prop-" + RANDOM_ID(),
    title: String(out.title ?? "Project Proposal"),
    brief,
    scope,
    timeline: String(out.timeline ?? "TBD"),
    items,
    createdAt: Date.now(),
    live: false,
  };
}

/** Deterministic-ish sample output built from the rate card, used for demos. */
function mockOutput(rateCard: RateCard): LlmOutput {
  const svc = rateCard.services.length
    ? rateCard.services
    : [
        { name: "Strategy & discovery", type: "hourly" as const, rate: 120 },
        { name: "Design", type: "hourly" as const, rate: 95 },
        { name: "Development", type: "hourly" as const, rate: 110 },
      ];

  // Pick representative services, cap to avoid an enormous quote.
  const selected = svc.slice(0, 4);
  const items: NonNullable<LlmOutput["items"]> = selected.map((s) => {
    if (s.type === "fixed") {
      return {
        name: s.name,
        type: "fixed" as const,
        rate: s.rate,
        qty: 1,
        note: "Fixed scope as set on your rate card.",
      };
    }
    const hours = Math.max(4, Math.round(s.rate / 10)); // rough hours estimate
    return {
      name: s.name,
      type: "hourly" as const,
      rate: s.rate,
      hours,
      note: `Estimated ${hours} hours at $${s.rate}/hr.`,
    };
  });

  return {
    title: "Project Proposal",
    timeline: "4–8 weeks",
    scope: [
      {
        title: "Discovery & kickoff",
        description:
          "Clarify goals, define success metrics, and gather all required assets and access.",
      },
      {
        title: "Design & build",
        description:
          "Translate the brief into an on-brand design and build it out, keeping you in the loop at each milestone.",
      },
      {
        title: "Review & handoff",
        description:
          "Two rounds of revisions, final QA, full documentation, and a smooth handover.",
      },
    ],
    items,
  };
}
