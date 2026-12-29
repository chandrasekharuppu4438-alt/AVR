# Venture Listing & Categorization (Chapter 5.2)

## Implementation
`DiscoveryVenturesPage` (`src/pages/public/DiscoveryPages.tsx`, route `#/ventures`) presents categorized plotted ventures using `projectVentureForPublic()` and `filterAndSortVentures()` (`src/lib/propertyDiscovery.ts`).

## Supported Categories
Derived strictly from existing venture metadata via `deriveVentureCategory()` (never inventing unsupported categories):
- `Approved Layouts`
- `Open Plot Projects`
- `Residential Ventures`
- `Residential Plots`

## Features
- **Filters**: Category, District, View Mode (`All Published`, `Featured`, `Recently Added`), and `Clear Filters`.
- **Pagination**: Bounded client-side pagination (`pageSize = 4`) mirroring the planned server-side cursor contract.
- **Card Information**: Venture code, RERA reference (labeled `PENDING_VERIFICATION` demo metadata), status badge, location, public description, sanitized highlights (internal commission bullets removed), plot size range, availability count, minimum published price estimate, **View Details** (navigates to `#/properties?venture=...`), **Enquire Now**, and **3D Layout**.
- **Cover Image Policy**: Displays a clean `Cover Photograph Pending Approval` placeholder rather than fabricated site photos.
