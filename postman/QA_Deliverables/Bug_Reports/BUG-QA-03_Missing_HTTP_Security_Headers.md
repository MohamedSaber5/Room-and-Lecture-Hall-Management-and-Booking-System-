# BUG-QA-03: Missing HTTP Security Headers and Express Technology Exposure

- **Severity:** Medium
- **Priority:** Medium
- **Status:** Open
- **Affected URLs:** `https://aast-rooms.duckdns.org/` and `/api/*`

## Steps to Reproduce
1. Send `GET https://aast-rooms.duckdns.org/` and `GET https://aast-rooms.duckdns.org/api/health`.
2. Inspect HTTP response headers.

## Expected Result
Standard security headers (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) are present, and `X-Powered-By` is suppressed.

## Actual Result
All 5 security headers returned `MISSING`, while `X-Powered-By: Express` is exposed in API responses.

## Recommendation
Install and configure `helmet()` in `web/server/index.js` and configure reverse-proxy security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options).
