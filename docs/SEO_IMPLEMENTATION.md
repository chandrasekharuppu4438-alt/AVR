# SEO Implementation & Prerendering Evaluation (Chapter 4.8)

## Technical SEO Elements
- **Static fallback metadata (`index.html`)**: Title (53 chars), description (127 chars), OpenGraph (`og:title`, `og:description`, `og:site_name`, `og:type`), and Twitter Card (`summary_large_image`, `twitter:title`, `twitter:description`).
- **Dynamic per-route `<head>` updates (`src/lib/publicSeo.ts`)**: `applyPublicPageSeo(page, override)` updates `document.title`, meta description, OG tags, Twitter tags, `<link rel="canonical">`, and JSON-LD (`Organization` + `BreadcrumbList`) on every hash route change, including dynamic plot specification titles.
- **Crawler directives (`public/robots.txt` & `public/sitemap.xml`)**: Valid placeholder files using `https://example.com` clearly annotated to be replaced with the verified production domain upon launch. No invented domain or unverified social/contact schema fields are emitted.

## Vite SPA vs. Prerendering / SSR Trade-Off Evaluation
Because this repository runs as a **React + Vite SPA** with hash-based routing (`#/...`):
- **Current Strength**: Zero server infrastructure overhead, instant client-side route transitions, seamless coexistence with the Firebase-first Member Portal, and dynamic `<head>` metadata for JS-executing crawlers (e.g., Googlebot).
- **Current Limitation**: Non-JS crawlers and social link scrapers (WhatsApp, LinkedIn, X) read only the static `index.html` fallback tags and treat `#/...` fragments as the same base URL.
- **Recommended Production Upgrade Path (Post-Chapter 4)**:
  1. Switch public routes from hash routing to History API paths (`/about`, `/ventures`, `/properties/:slug`) served with SPA fallback.
  2. Add build-time static prerendering (`vite-plugin-prerender` / `vite-ssg`) or an edge middleware meta-injector for public marketing pages while keeping the authenticated Member Portal strictly client-rendered.
  3. Replace `https://example.com` in `robots.txt`, `sitemap.xml`, and canonical tags with the verified production origin.
