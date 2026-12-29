# Property Discovery Architecture (Chapter 5.1)

## Overview
The Chapter 5 property discovery subsystem extends the existing AJA Real Estate public website with modular, strongly typed discovery capabilities built strictly on top of existing `Venture` and `Plot` models (`src/types/aja.ts`).

## Type Architecture (`src/types/discovery.ts`)
- Reuses `Venture`, `Plot`, and `PlotStatus` directly — zero duplicate entity databases or parallel models.
- Adds clean discovery interfaces:
  - `VerificationStatus` (`'VERIFIED' | 'NOT_PROVIDED' | 'PENDING_VERIFICATION'`)
  - `VentureCategory`, `PropertyAvailability`, `PropertyFeature`
  - `PropertyImage` & `PropertyImageCategory`
  - `PropertyLocation`, `VerifiedCoordinates`, `PropertyLandmark`
  - `Property` (unified public-safe projected view)
  - `PropertySearchFilter`, `PropertySortOption`, `PropertySearchResult`
  - `RecommendationPreferences`, `RecommendationMatchReason`, `PropertyRecommendation`
  - `DiscoveryAnalyticsEventType`, `DiscoveryAnalyticsEvent`, `DiscoveryAnalyticsSummary`

## Hardened Public-Data Projection (`src/lib/publicProjection.ts`)
All public discovery pages consume projected records only:
- `projectVentureForPublic(venture, plots)` strips `defaultRateColumn`, `accentTint`, and **sanitizes `highlights`** via `sanitizePublicHighlights()` to remove internal commission-rate-column marketing bullets (e.g., `Commission Rate Column A (₹2,000 / sq yd)`).
- `projectPlotForPublic(plot, venture)` strips `commissionRateColumn`, `reservedByMemberId`, `customerName`, and `bookingId`.
- `projectPropertyForPublic(plot, venture)` returns the complete public `Property` object with explicit `verificationStatus`, `coordinates: null` (unless verified), and `images: []` (until approved public media exists).

## Firestore Security Reality & Bounded Query Plan
Deployed `firestore.rules` enforce:
- `/workspaces/{workspaceId}/ventures/{ventureId}`: `isSignedIn() && (existing().ownerId == request.auth.uid || isAdmin())`
- `/workspaces/{workspaceId}/leads/{leadId}`: `isVerified() && incoming().ownerId == request.auth.uid`

**Security rules were NOT weakened.** Anonymous public browsers cannot query private workspaces directly.
- **Current Preview Mode**: Projects demonstration records from existing `AjaStoreContext` strictly through the hardened projection functions, labeled honestly as illustrative data.
- **Production Public Read Path**: Requires a dedicated public-projection collection (`publicVentures` / `publicProperties`) or trusted `/api/v1/public/*` endpoint using bounded cursor queries (`FIRESTORE_DISCOVERY_INDEX_PLAN` in `src/lib/propertyDiscovery.ts`).
