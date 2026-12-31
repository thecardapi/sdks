"""The Card API — official Python client (standard library only).

Spec: https://www.thecardapi.com/openapi.json  Docs: https://www.thecardapi.com/docs
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, Iterator, Optional

__all__ = ["TheCardAPI", "TheCardAPIError"]
__version__ = "0.1.1"
_RETRY_STATUS = frozenset({429, 502, 503, 504})


class TheCardAPIError(Exception):
    def __init__(self, status: int, body: Any):
        super().__init__(f"The Card API error {status}: {body}")
        self.status = status
        self.body = body


class _Section:
    def __init__(self, client: "TheCardAPI"):
        self._c = client


class Sales(_Section):
    def search(self, **params: Any) -> Dict[str, Any]:
        """Search completed sales. Returns {"data": [...], "pagination": {...}, "meta": {...}}.

        Each sale has `price_confirmed`: true only when `price` is the confirmed buyer-paid amount.
        Use only those rows for price statistics; `original_price` is a listed (asking) price.

        Card IDs: sales matched to the Catalog carry `ucid` (exact card), `cfid` (card family),
        `usid` (set) and `urid` (release); they are null when the match isn't confident. On Plus and
        up you can filter by them, e.g. `search(ucid="UC-1KJZD-TZG7C-6")` returns every sale of
        that exact card.
        """
        return self._c._get("/api/v1/market/sales", "x-market-api-key", params)

    def iterate(self, **params: Any) -> Iterator[Dict[str, Any]]:
        """Yield every matching sale, following `next_cursor`."""
        cursor = params.pop("cursor", None)
        while True:
            page = self.search(**params, **({"cursor": cursor} if cursor else {}))
            yield from page.get("data", [])
            cursor = (page.get("pagination") or {}).get("next_cursor")
            if not cursor or not page.get("data"):
                return

    def get(self, sale_id: str) -> Dict[str, Any]:
        return self._c._get(f"/api/v1/market/sales/{urllib.parse.quote(sale_id, safe='')}", "x-market-api-key")

    def export_csv(self, **params: Any) -> str:
        """CSV export (Starter plan and above). Returns CSV text."""
        return self._c._get("/api/v1/market/sales/export/csv", "x-market-api-key", params, raw=True)

    def platforms(self) -> Any:
        return self._c._get("/api/v1/market/platforms", "x-market-api-key")


class Catalog(_Section):
    """The Catalog is a separate lookup today; sales are not yet linked to Catalog ids."""

    def search(self, **params: Any) -> Dict[str, Any]:
        return self._c._get("/api/v1/catalog", "x-api-key", params)

    def get(self, card_id: str) -> Dict[str, Any]:
        return self._c._get(f"/api/v1/catalog/{urllib.parse.quote(card_id, safe='')}", "x-api-key")

    def sets(self, **params: Any) -> Dict[str, Any]:
        return self._c._get("/api/v1/catalog/sets", "x-api-key", params)

    def releases(self, **params: Any) -> Dict[str, Any]:
        return self._c._get("/api/v1/catalog/releases", "x-api-key", params)

    def new_releases(self, **params: Any) -> Dict[str, Any]:
        return self._c._get("/api/v1/catalog/new-releases", "x-api-key", params)

    def categories(self) -> Dict[str, Any]:
        return self._c._get("/api/v1/catalog/categories", "x-api-key")

    def usage(self) -> Dict[str, Any]:
        return self._c._get("/api/v1/catalog/usage", "x-api-key")


class Webhooks(_Section):
    def list(self) -> Any:
        return self._c._get("/api/v1/market/webhook", "x-market-api-key")

    def create(self, url: str, secret: Optional[str] = None, events: Optional[list] = None, **fields: Any) -> Any:
        """Register an endpoint. events: "sales.batch" (New-Sale Feed: Pro, Data, Builder + feed option) and/or
        "card_alert" (Card Alerts: Builder and up). Omit events to get every event your plan includes."""
        body = {"url": url, **fields}
        if secret is not None:
            body["secret"] = secret
        if events is not None:
            body["events"] = list(events)
        return self._c._send("POST", "/api/v1/market/webhook", body)

    def delete(self, endpoint_id: str) -> Any:
        return self._c._send("DELETE", f"/api/v1/market/webhook/{urllib.parse.quote(endpoint_id, safe='')}", None)


class TheCardAPI:
    """Client for The Card API. Get a free key at https://www.thecardapi.com/pricing"""

    def __init__(self, api_key: str, base_url: str = "https://www.thecardapi.com", timeout: float = 30.0,
                 max_retries: int = 3):
        if not api_key:
            raise ValueError("An API key is required. Get a free key at https://www.thecardapi.com/pricing")
        self.api_key = api_key
        self.max_retries = max_retries
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.sales = Sales(self)
        self.catalog = Catalog(self)
        self.webhooks = Webhooks(self)

    def _request(self, method: str, path: str, header: str, params: Optional[Dict[str, Any]] = None,
                 body: Any = None, raw: bool = False) -> Any:
        query = {k: (str(v).lower() if isinstance(v, bool) else v) for k, v in (params or {}).items() if v is not None}
        url = self.base_url + path + (("?" + urllib.parse.urlencode(query)) if query else "")
        data = json.dumps(body).encode() if body is not None else None
        headers = {header: self.api_key, "User-Agent": f"thecardapi-python/{__version__}"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        attempt = 0
        while True:
            req = urllib.request.Request(url, data=data, method=method, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as res:
                    text = res.read().decode("utf-8")
                return text if raw else json.loads(text)
            except urllib.error.HTTPError as e:
                # Retry rate limits (429) and brief server errors (502/503/504), honoring Retry-After.
                if e.code in _RETRY_STATUS and attempt < self.max_retries:
                    try:
                        wait = min(float(e.headers.get("Retry-After") or 0), 60.0)
                    except ValueError:
                        wait = 0.0
                    time.sleep(wait if wait > 0 else 0.5 * (2 ** attempt))
                    attempt += 1
                    continue
                err: Any = e.read().decode("utf-8", "replace")
                try:
                    err = json.loads(err)
                except ValueError:
                    pass
                raise TheCardAPIError(e.code, err) from None

    def _get(self, path: str, header: str, params: Optional[Dict[str, Any]] = None, raw: bool = False) -> Any:
        return self._request("GET", path, header, params, raw=raw)

    def _send(self, method: str, path: str, body: Any) -> Any:
        return self._request(method, path, "x-market-api-key", body=body)
