# Property Details & Information (Chapter 5.4)

## Implementation
`DiscoveryPropertyDetailPage` (`src/pages/public/DiscoveryPages.tsx`, route `#/properties/:plotId`) presents public-safe specification sheets projected through `projectPropertyForPublic()`.

## Displayed Sections
- Breadcrumb navigation (`Home / Properties / {plotNumber}`)
- `PropertyGallery` (Chapter 5.5)
- Overview & Specifications (plot area, dimensions, orientation, published rate, published estimate, approval reference with explicit `PENDING_VERIFICATION` / `NOT_PROVIDED` badge)
- Key Features & Public Amenities (internal commission bullets removed)
- `PropertyLocationMap` (Chapter 5.6)
- Actions & Planning (EMI Planner link recording `EMI_OPENED_FROM_PROPERTY`, 3D Masterplan jump, Compare toggle)
- Contextual inline `ContactEnquiryForm` pre-filled with `ventureId` and `plotNumber`
- Related Available Plots (ranked deterministically by venture, district, facing, and area proximity)

## Verification Transparency
No approval is labeled `VERIFIED` unless supported by an actual checked record. Demonstration dataset records carry explicit `PENDING_VERIFICATION` and illustrative dataset notices.
