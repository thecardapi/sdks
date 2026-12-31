# thecardapi

Official Python client for [The Card API](https://www.thecardapi.com): completed sales for sports and trading cards from eBay and auction houses, plus a Catalog of card printings. Standard library only.

```bash
pip install thecardapi
```

```python
from thecardapi import TheCardAPI
api = TheCardAPI("YOUR_API_KEY")
sales = api.sales.search(q="2018 Topps Update Ohtani US1", grader="PSA", grade="10")["data"]
```

Get a free key (no card) at https://www.thecardapi.com/pricing.

## Read prices the right way

Every sale has `price_confirmed`. It is `True` only when `price` is the confirmed amount the buyer paid. For some Best Offer sales the marketplace shows only the listed price: then `price` is `None`, `price_confirmed` is `False` and `original_price` holds the listed price. Use confirmed rows for comps and averages.

```python
comps = [s["price"] for s in sales if s["price_confirmed"]]
```

## Card IDs

Sales we can match to the Catalog carry card IDs: `ucid` (the exact card), `cfid` (its family across parallels), `usid` (the set) and `urid` (the release). When a match isn't confident the ID is left empty rather than guessed. Look up any card's ID with the Catalog, then filter sales by it:

```python
# Every sale of one exact card (2023 Topps Mike Trout #27). Card-ID search is on Plus and up.
sales = api.sales.search(ucid="UC-1KJZD-TZG7C-6", limit=10)["data"]
```

## What's included

- `api.sales.search(**query)`, `api.sales.iterate(**query)` (follows cursors), `api.sales.get(id)`, `api.sales.export_csv(**query)`
- `api.catalog.search(**query)`, `get`, `sets`, `releases`, `new_releases`, `categories`, `usage`.
- `api.webhooks.list()`, `create(url=..., secret=..., events=[...])` (events: `"sales.batch"` New-Sale Feed on Pro/Data/Builder + feed option, `"card_alert"` Card Alerts on Builder and up; omit for all your plan includes), `delete(id)`

Your plan's daily row allowance and history window apply. Errors raise `TheCardAPIError` with `status` and `body`. Rate limits (429) and brief server errors (502, 503, 504) are retried up to 3 times with backoff, honoring `Retry-After`; set `max_retries` to change it.

Docs: https://www.thecardapi.com/docs · OpenAPI: https://www.thecardapi.com/openapi.json · MCP server: https://www.thecardapi.com/mcp
