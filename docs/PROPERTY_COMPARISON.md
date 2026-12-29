# Property Comparison (Chapter 5.7)

## Modules
- **Helpers**: `src/lib/propertyComparison.ts` (`MAX_COMPARISON_ITEMS = 4`, `addToComparison`, `removeFromComparison`, `toggleComparison`, `clearComparison`, `encodeComparisonIds`, `decodeComparisonIds`, `loadSavedComparisonIds`, `saveComparisonIds`).
- **UI**: `ComparisonTray` and `PropertyComparisonTable` (`src/components/public/discovery/PropertyComparisonDrawer.tsx`) mounted across public discovery views and on `#/compare` (`DiscoveryComparePage`).

## Attributes Compared (Public Data Only)
Venture, Location, Property Type, Plot Area, Dimensions, Published Price Estimate, Rate per sq yd, Availability, Orientation & Corner Access, Road Access, Public Amenities, and Approval Status (`PENDING_VERIFICATION` / `NOT_PROVIDED`).

## Safety & Persistence
- Only alphanumeric public plot IDs (max 4) are stored in `localStorage` (`aja_property_compare_v1`) or serialized into shareable `#/compare?ids=...` links — zero PII or user account details.
- Missing attributes display explicit `Not provided` labels rather than inferred values.
