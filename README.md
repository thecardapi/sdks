# The Card API SDKs

Official clients for [The Card API](https://www.thecardapi.com): sold sales for sports and trading cards from eBay and auction houses, plus a Catalog of card printings.

| Language | Package | Install |
|---|---|---|
| JavaScript / TypeScript | [`thecardapi` on npm](https://www.npmjs.com/package/thecardapi) | `npm install thecardapi` |
| Python | [`thecardapi` on PyPI](https://pypi.org/project/thecardapi/) | `pip install thecardapi` |

Both have no dependencies, follow pagination cursors for you, and retry rate limits automatically. Get a free key (no card) at https://www.thecardapi.com/pricing.

Every sale has `price_confirmed`: it is true only when `price` is the confirmed amount the buyer paid. Use those rows for comps.

Docs: https://www.thecardapi.com/docs · OpenAPI: https://www.thecardapi.com/openapi.json · MCP server: https://www.thecardapi.com/mcp

MIT licensed. Issues and pull requests welcome.
