// Shared domain types for the PitchForge generator.

export type RateType = "hourly" | "fixed";

export interface RateCardService {
  id: string;
  name: string;
  type: RateType;
  /** For "hourly" this is the $/hr rate; for "fixed" it's the flat price. */
  rate: number;
}

export interface RateCard {
  services: RateCardService[];
  updatedAt: number;
}

export interface ScopeItem {
  id: string;
  title: string;
  description: string;
}

export interface LineItem {
  id: string;
  name: string;
  type: RateType;
  /** $/hr for hourly, flat price for fixed. */
  rate: number;
  /** Hours for hourly items. */
  hours?: number;
  /** Quantity for fixed items (default 1). */
  qty?: number;
  note?: string;
}

export interface Proposal {
  id: string;
  title: string;
  brief: string;
  scope: ScopeItem[];
  timeline: string;
  items: LineItem[];
  createdAt: number;
  /** True when the content came from the live LLM, false when a mock was served. */
  live: boolean;
}

export function lineItemPrice(item: LineItem): number {
  if (item.type === "fixed") {
    return Math.round(item.rate * (item.qty ?? 1));
  }
  return Math.round(item.rate * (item.hours ?? 0));
}

export function proposalTotal(p: Pick<Proposal, "items">): number {
  return p.items.reduce((sum, i) => sum + lineItemPrice(i), 0);
}
