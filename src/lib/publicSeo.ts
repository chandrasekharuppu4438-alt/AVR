import { PUBLIC_SEO_MAP, PublicPageId } from './publicRoutes';

function upsertMeta(selector: string, attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function buildOrganizationJsonLd(origin?: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'AJA Real Estate',
    url: origin || 'https://example.com',
    areaServed: 'Andhra Pradesh, India',
    description:
      'Plotted real estate ventures, interactive 3D masterplan previews, and transparent enquiry workflows.',
  };
}

export function buildBreadcrumbJsonLd(
  page: PublicPageId,
  origin?: string,
  customLabel?: string
): Record<string, unknown> {
  const meta = PUBLIC_SEO_MAP[page];
  const baseUrl = origin || '';
  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: `${baseUrl}/`,
    },
  ];
  if (page !== 'HOME') {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: customLabel || meta.breadcrumbLabel,
      item: `${baseUrl}${meta.path}`,
    });
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

/**
 * Updates browser <head> metadata cleanly for the active SPA route without
 * inventing unverified addresses, prices, ratings, or production domains.
 */
export function applyPublicPageSeo(
  page: PublicPageId,
  override?: { title?: string; description?: string; breadcrumbLabel?: string }
): void {
  if (typeof document === 'undefined') return;
  const meta = PUBLIC_SEO_MAP[page];
  const title = override?.title ?? meta.title;
  const description = override?.description ?? meta.description;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const canonicalUrl = origin ? `${origin}${meta.path}` : meta.path;

  document.title = title;
  upsertMeta('meta[name="description"]', 'name', 'description', description);
  upsertMeta('meta[property="og:title"]', 'property', 'og:title', title);
  upsertMeta('meta[property="og:description"]', 'property', 'og:description', description);
  upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  upsertMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'AJA Real Estate');
  upsertMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
  upsertCanonical(canonicalUrl);

  // Update Schema.org JSON-LD graph
  const scriptId = 'aja-seo-jsonld';
  let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify([
    buildOrganizationJsonLd(origin || undefined),
    buildBreadcrumbJsonLd(page, origin || undefined, override?.breadcrumbLabel),
  ]);
}
