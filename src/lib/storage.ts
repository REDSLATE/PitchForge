// Server-side file storage for rate cards and proposals.
//
// No database is guaranteed, so we persist to simple JSON/JSONL files under
// `.run/` (same technique as the landing page's signup log). If a DATABASE_URL
// is ever connected, swap these bodies for `sql()` inserts — the call sites in
// the route are unchanged.
//
// NOTE: import this only from server code (createServerFn handlers or API
// routes). It reads/writes the local filesystem.

import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Proposal, RateCard, RateCardService } from "./types";

function runDir() {
  return join(process.cwd(), ".run");
}

const RATE_CARD_FILE = "ratecard.json";
const PROPOSALS_FILE = "proposals.jsonl";

async function ensureDir() {
  await mkdir(runDir(), { recursive: true });
}

/** Load the single saved rate card. Returns null when none exists yet. */
export async function loadRateCard(): Promise<RateCard | null> {
  try {
    const raw = await readFile(join(runDir(), RATE_CARD_FILE), "utf8");
    const parsed = JSON.parse(raw) as RateCard;
    if (!parsed || !Array.isArray(parsed.services)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Persist the rate card. Returns the saved card. */
export async function saveRateCard(
  services: RateCardService[]
): Promise<RateCard> {
  await ensureDir();
  const card: RateCard = { services, updatedAt: Date.now() };
  await writeFile(join(runDir(), RATE_CARD_FILE), JSON.stringify(card, null, 2));
  return card;
}

/** Append a generated proposal to the history log. */
export async function saveProposal(proposal: Proposal): Promise<void> {
  await ensureDir();
  await appendFile(
    join(runDir(), PROPOSALS_FILE),
    JSON.stringify(proposal) + "\n"
  );
}

/** Read the proposal history (newest first). Never throws. */
export async function listProposals(): Promise<Proposal[]> {
  try {
    const raw = await readFile(join(runDir(), PROPOSALS_FILE), "utf8");
    return raw
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .map((l) => {
        try {
          return JSON.parse(l) as Proposal;
        } catch {
          return null;
        }
      })
      .filter((p): p is Proposal => p !== null)
      .reverse();
  } catch {
    return [];
  }
}
