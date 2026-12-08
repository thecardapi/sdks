# thecardapi

Official JavaScript/TypeScript client for [The Card API](https://www.thecardapi.com): completed sales for sports and trading cards from eBay and auction houses, plus a Catalog of card printings. Zero dependencies.

```bash
npm install thecardapi
```

```ts
import { TheCardAPI } from "thecardapi";
const api = new TheCardAPI(process.env.THECARDAPI_KEY!);
const { data } = await api.sales.search({ q: "2018 Topps Update Ohtani US1", grader: "PSA", grade: "10" });
```

Get a free key (no card) at https://www.thecardapi.com/pricing.

## Read prices the right way

Every sale has `price_confirmed`. It is `true` only when `price` is the confirmed amount the buyer paid. For some Best Offer sales the marketplace shows only the listed price: then `price` is `null`, `price_confirmed` is `false` and `original_price` holds the listed price. Use confirmed rows for comps and averages.

```ts
const comps = data.filter(s => s.price_confirmed).map(s => s.price!);
```

## What's included

- `api.sales.search(query)`, `api.sales.iterate(query)` (follows cursors), `api.sales.get(id)`, `api.sales.exportCsv(query)`
- `api.catalog.search(query)`, `get`, `sets`, `releases`, `newReleases`, `categories`, `usage`. The Catalog is a separate lookup today; sales are not linked to Catalog ids yet.
- `api.webhooks.list()`, `create({ url })`, `delete(id)`

Your plan's daily row allowance and history window apply. Errors throw `TheCardAPIError` with `status` and `body`. Rate limits (429) and brief server errors (502, 503, 504) are retried up to 3 times with backoff, honoring `Retry-After`; set `maxRetries` to change it.

Docs: https://www.thecardapi.com/docs · OpenAPI: https://www.thecardapi.com/openapi.json · MCP server: https://www.thecardapi.com/mcp
