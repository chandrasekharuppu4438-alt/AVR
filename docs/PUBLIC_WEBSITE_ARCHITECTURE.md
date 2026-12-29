# Public Website Architecture (Chapter 4.1)

## Overview
The AJA Real Estate public website runs inside the existing React + TypeScript + Vite SPA alongside the role-based Member Portal (`DashboardPortal`). All public pages share the obsidian (`#090B0E`), charcoal (`#101318`), champagne gold (`#C9A45C`), and warm ivory (`#F4F1EA`) design system defined in Chapter 3.

## Routing Strategy
- **Hash-based client router**: `src/lib/publicRoutes.ts` exports `PublicPageId`, `PUBLIC_ROUTE_PATHS`, and `parsePublicHash()`.
- **Legacy anchor compatibility**: `#financing` resolves to `EMI`, while `#masterplan`, `#commission`, and `#hierarchy` remain anchored on `HOME` with smooth scrolling.
- **Supported public routes (13 pages + 404)**:
  - `#/` (`HOME`)
  - `#/about` (`ABOUT`)
  - `#/company-profile` (`COMPANY_PROFILE`)
  - `#/leadership` (`LEADERSHIP`)
  - `#/services` (`SERVICES`)
  - `#/ventures` (`VENTURES`)
  - `#/properties` (`PROPERTIES`)
  - `#/properties/:plotId` (`PROPERTY_DETAIL`)
  - `#/emi-planner` (`EMI`)
  - `#/contact` (`CONTACT`)
  - `#/enquiry-confirmation` (`CONFIRMATION`)
  - `#/privacy-policy` (`PRIVACY`)
  - `#/terms` (`TERMS`)
  - Unmatched hashes (`NOT_FOUND` — 404 fallback page)

## Strict Public-Data Projection Boundary
`src/lib/publicProjection.ts` strips internal/sensitive fields before rendering on public pages:
- `projectVentureForPublic(venture, plots)` excludes `defaultRateColumn` and internal metadata.
- `projectPlotForPublic(plot, venture)` excludes `commissionRateColumn`, `reservedByMemberId`, `customerName`, and `bookingId`.

## Security Preservation
- Deployed `firestore.rules` remain untouched. Unauthenticated visitors never write directly to Firestore collections (`leads` requires `isVerified()` and `ownerId == request.auth.uid`).
- The Firebase-first architecture (`DEC-04`) is preserved with zero duplicate databases.
