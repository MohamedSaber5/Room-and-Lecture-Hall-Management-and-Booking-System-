# BUG-QA-04: Lighthouse SEO Score 83 (Missing Meta Description & Invalid robots.txt)

- **Severity:** Low
- **Priority:** Low
- **Status:** Open
- **Affected URL:** `https://aast-rooms.duckdns.org/`

## Steps to Reproduce
1. Run Chrome DevTools Lighthouse (v13.8.0, Desktop Navigation) on `https://aast-rooms.duckdns.org/`.
2. Review the SEO category (`83/100`).

## Expected Result
SEO score `100/100` with `<meta name="description">` in `index.html` and a valid `robots.txt` served as `text/plain`.

## Actual Result
SEO scored `83/100` due to two failed audits:
- `meta-description`: Document does not have a meta description.
- `robots-txt`: `robots.txt` is not valid (20 errors found; SPA fallback returns HTML instead of `robots.txt`).

## Recommendation
Add `<meta name="description" content="...">` to `web/index.html` and add a valid `web/public/robots.txt` file.
