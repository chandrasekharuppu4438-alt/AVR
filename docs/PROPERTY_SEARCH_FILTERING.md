# Property Search & Filtering (Chapter 5.3)

## Implementation
`DiscoveryPropertiesPage` (`src/pages/public/DiscoveryPages.tsx`, route `#/properties`) combines multi-field keyword search with cumulative filters powered by `filterAndSortProperties()` (`src/lib/propertyDiscovery.ts`).

## Searchable Public Fields
- Venture name, property title, plot number, public reference code
- Location label, district, state, category
- Plot area (`areaSqYd`), published price estimate (`totalPrice`), public description

Internal commission rates, customer PII, booking IDs, and management notes are never searched or indexed publicly.

## Combined Filters
- **Venture**, **District / Location**, **Category**, **Availability** (`ALL`, `AVAILABLE`, `RESERVED`, `SOLD`), **Feature / Facing** (`corner`, `East`, `North`, `North-East`, `West`, `South`)
- **Min / Max Plot Area (`sq yd`)**
- **Min / Max Published Price (`₹`)**

## Sorting Options (6 Modes)
- `NEWEST` (Newest First)
- `PRICE_ASC` / `PRICE_DESC`
- `AREA_ASC` / `AREA_DESC`
- `ALPHA` (Alphabetical A–Z)

## UX & State Persistence
- 250 ms debounced search input with clear button
- Active filter badges & count, **Clear All**, empty state with recovery CTA
- Pagination (`pageSize = 12`)
- Hash-compatible URL query persistence via `parseSearchFilterFromParams` / `serializeSearchFilterToParams` (e.g., `#/properties?venture=ven-1&sort=AREA_DESC&page=2`)

## Firestore Index Plan
`FIRESTORE_DISCOVERY_INDEX_PLAN` documents the three composite indexes needed when backed by a live `publicVentures` / `publicProperties` projection collection with cursor pagination (`limit` + `startAfter`).
