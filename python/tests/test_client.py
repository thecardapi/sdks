import io, json, unittest, urllib.error
from unittest import mock
import thecardapi
from thecardapi import TheCardAPI, TheCardAPIError


class Resp(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False


def http_error(code, body=b"{}", retry_after="0"):
    return urllib.error.HTTPError("u", code, "x", {"Retry-After": retry_after}, io.BytesIO(body))


class ClientTests(unittest.TestCase):
    def test_key_and_query(self):
        seen = {}
        def fake(req, timeout):
            seen["url"], seen["key"] = req.full_url, req.get_header("X-market-api-key")
            return Resp(json.dumps({"data": []}).encode())
        with mock.patch("urllib.request.urlopen", fake):
            TheCardAPI("k").sales.search(q="ohtani", graded=True)
        self.assertTrue(seen["url"].endswith("/api/v1/market/sales?q=ohtani&graded=true"))
        self.assertEqual(seen["key"], "k")

    def test_retries_429(self):
        calls = []
        def fake(req, timeout):
            calls.append(1)
            if len(calls) < 3: raise http_error(429)
            return Resp(b'{"data": [1]}')
        with mock.patch("urllib.request.urlopen", fake), mock.patch("time.sleep"):
            self.assertEqual(TheCardAPI("k").sales.search()["data"], [1])
        self.assertEqual(len(calls), 3)

    def test_gives_up(self):
        calls = []
        def fake(req, timeout):
            calls.append(1); raise http_error(503, b'{"error": "x"}')
        with mock.patch("urllib.request.urlopen", fake), mock.patch("time.sleep"):
            with self.assertRaises(TheCardAPIError) as cm:
                TheCardAPI("k", max_retries=1).sales.search()
        self.assertEqual(cm.exception.status, 503)
        self.assertEqual(cm.exception.body, {"error": "x"})
        self.assertEqual(len(calls), 2)

    def test_no_retry_401(self):
        calls = []
        def fake(req, timeout):
            calls.append(1); raise http_error(401)
        with mock.patch("urllib.request.urlopen", fake):
            with self.assertRaises(TheCardAPIError):
                TheCardAPI("k").sales.search()
        self.assertEqual(len(calls), 1)

    def test_iterate(self):
        pages = iter([{"data": [1, 2], "pagination": {"next_cursor": "c2"}}, {"data": [3], "pagination": {"next_cursor": None}}])
        with mock.patch("urllib.request.urlopen", lambda req, timeout: Resp(json.dumps(next(pages)).encode())):
            self.assertEqual(list(TheCardAPI("k").sales.iterate()), [1, 2, 3])


if __name__ == "__main__":
    unittest.main()
