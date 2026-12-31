// The Card API — official JavaScript/TypeScript client. Zero dependencies; uses global fetch (Node 18+, browsers, Deno, Bun).
// Spec: https://www.thecardapi.com/openapi.json · Docs: https://www.thecardapi.com/docs

export interface Sale {
  id: string; listing_id: string | null; title: string; platform: string; sale_date: string;
  /** Sale price. A confirmed buyer-paid amount only when price_confirmed is true; null when only the listed price is known. */
  price: number | null;
  /** Listed (asking) price when the marketplace shows one. Not a paid price. */
  original_price: number | null;
  /** True only when price is the confirmed final buyer-paid amount. Use only these rows for price statistics. */
  price_confirmed: boolean;
  price_usd: number | null; currency: string | null;
  listing_type: "auction" | "fixed_price" | null;
  sale_type: "winning_bid" | "accepted_offer" | "list_price" | null;
  grader: string | null; grade: string | null; listing_url?: string | null;
  /** Card IDs, set when the sale is matched to the Catalog (null when not confidently matched). */
  ucid?: string | null; cfid?: string | null; usid?: string | null; urid?: string | null;
  /** How sure the card match is, e.g. "exact" or "likely" (Builder and up). */
  match_confidence?: string | null; matcher_version?: string | null;
  [field: string]: unknown;
}
export interface Pagination { total: number; page: number; limit: number; pages: number; next_cursor?: string | null }
export interface Page<T> { data: T[]; pagination: Pagination; meta?: Record<string, unknown> }

export interface SalesQuery {
  q?: string; platform?: string; listing_type?: string; grader?: string; grade?: string; graded?: boolean;
  date_from?: string; date_to?: string; price_min?: number; price_max?: number;
  sort?: "date_desc" | "date_asc" | "price_desc" | "price_asc"; limit?: number; page?: number; cursor?: string; indexed_after?: string;
  /** Every sale of one exact card / parallel family / set / release, by card ID (Plus and up). Dashes optional, case-insensitive. */
  ucid?: string; cfid?: string; usid?: string; urid?: string;
  [param: string]: string | number | boolean | undefined;
}
export interface CatalogQuery {
  q?: string; set_name?: string; card_number?: string; year?: number; sport?: string;
  is_rookie?: boolean; is_auto?: boolean; limit?: number; page?: number;
  [param: string]: string | number | boolean | undefined;
}

const RETRY_STATUS = new Set([429, 502, 503, 504]);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class TheCardAPIError extends Error {
  constructor(public status: number, public body: unknown) { super(`The Card API error ${status}`); }
}

export class TheCardAPI {
  private base: string;
  private maxRetries: number;
  constructor(private apiKey: string, opts: { baseUrl?: string; fetch?: typeof fetch; maxRetries?: number } = {}) {
    if (!apiKey) throw new Error("An API key is required. Get a free key at https://www.thecardapi.com/pricing");
    this.base = (opts.baseUrl ?? "https://www.thecardapi.com").replace(/\/$/, "");
    this.f = opts.fetch ?? fetch;
    this.maxRetries = opts.maxRetries ?? 3;
  }
  private f: typeof fetch;

  private async req<T>(path: string, header: "x-market-api-key" | "x-api-key", query?: Record<string, unknown>, init: RequestInit = {}, raw = false): Promise<T> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    const opts = { ...init, headers: { [header]: this.apiKey, ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers ?? {}) } };
    // Retries rate limits (429) and brief server errors (502/503/504) up to maxRetries times, honoring Retry-After.
    let res = await this.f(url, opts);
    for (let attempt = 0; attempt < this.maxRetries && RETRY_STATUS.has(res.status); attempt++) {
      const after = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 60) * 1000 : 500 * 2 ** attempt);
      res = await this.f(url, opts);
    }
    if (!res.ok) { let body: unknown; try { body = await res.json(); } catch { body = await res.text().catch(() => null); } throw new TheCardAPIError(res.status, body); }
    return (raw ? res.text() : res.json()) as Promise<T>;
  }

  readonly sales = {
    /** Search completed sales. */
    search: (q: SalesQuery = {}) => this.req<Page<Sale>>("/api/v1/market/sales", "x-market-api-key", q),
    /** Iterate every matching sale, following cursors. */
    iterate: async function* (this: TheCardAPI, q: SalesQuery = {}): AsyncGenerator<Sale> {
      let cursor = q.cursor;
      for (;;) {
        const page = await this.sales.search({ ...q, cursor });
        yield* page.data;
        cursor = page.pagination.next_cursor ?? undefined;
        if (!cursor || page.data.length === 0) return;
      }
    }.bind(this) as (q?: SalesQuery) => AsyncGenerator<Sale>,
    get: (id: string) => this.req<Sale>(`/api/v1/market/sales/${encodeURIComponent(id)}`, "x-market-api-key"),
    /** CSV export (Starter plan and above). Returns the CSV text. */
    exportCsv: (q: SalesQuery = {}) => this.req<string>("/api/v1/market/sales/export/csv", "x-market-api-key", q, {}, true),
    platforms: () => this.req<unknown>("/api/v1/market/platforms", "x-market-api-key"),
  };

  readonly catalog = {
    /** Search the Catalog for card printings. The Catalog is a separate lookup; sales are not linked to Catalog ids yet. */
    search: (q: CatalogQuery = {}) => this.req<Page<Record<string, unknown>>>("/api/v1/catalog", "x-api-key", q),
    get: (cardId: string) => this.req<Record<string, unknown>>(`/api/v1/catalog/${encodeURIComponent(cardId)}`, "x-api-key"),
    sets: (q: Record<string, string | number | undefined> = {}) => this.req<Page<Record<string, unknown>>>("/api/v1/catalog/sets", "x-api-key", q),
    releases: (q: Record<string, string | number | undefined> = {}) => this.req<Page<Record<string, unknown>>>("/api/v1/catalog/releases", "x-api-key", q),
    newReleases: (q: Record<string, string | number | undefined> = {}) => this.req<Page<Record<string, unknown>>>("/api/v1/catalog/new-releases", "x-api-key", q),
    categories: () => this.req<Page<Record<string, unknown>>>("/api/v1/catalog/categories", "x-api-key"),
    usage: () => this.req<{ used: number; limit: number | null; remaining: number | null; reset_at: string }>("/api/v1/catalog/usage", "x-api-key"),
  };

  readonly webhooks = {
    list: () => this.req<unknown>("/api/v1/market/webhook", "x-market-api-key"),
    /** Register an endpoint. events: "sales.batch" (New-Sale Feed: Pro, Data, Builder + feed option) and/or
     *  "card_alert" (Card Alerts: Builder and up). Omit events to get every event your plan includes. */
    create: (body: { url: string; secret: string; label?: string; events?: Array<"sales.batch" | "card_alert">; [k: string]: unknown }) => this.req<unknown>("/api/v1/market/webhook", "x-market-api-key", undefined, { method: "POST", body: JSON.stringify(body) }),
    delete: (endpointId: string) => this.req<unknown>(`/api/v1/market/webhook/${encodeURIComponent(endpointId)}`, "x-market-api-key", undefined, { method: "DELETE" }),
  };
}
export default TheCardAPI;
