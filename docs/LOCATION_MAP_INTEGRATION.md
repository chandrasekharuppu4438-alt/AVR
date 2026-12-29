# Location & Map Integration (Chapter 5.6)

## Library Evaluation
No third-party mapping dependency (e.g., Leaflet or Google Maps SDK) is pre-installed in `package.json`, and none was added unnecessarily.

## Component (`src/components/public/discovery/PropertyLocationMap.tsx`)
- **Unverified / Missing Coordinates (Default Current State)**: Existing venture and plot records do not carry verified GPS coordinates. The component displays the textual location (`locationLabel`, `district`, `state`), road access verification status, nearby landmark status (`Not provided — pending field verification`), and an explicit **Interactive Map Unavailable** state. **Zero coordinates are fabricated.**
- **Verified Coordinates Mode**: When `location.coordinates` is explicitly supplied with verified `lat`/`lng` and `sourceLabel`, the component displays zoom controls (`z10`–`z18`), reset zoom, multi-plot marker selection, and an external **Open in OpenStreetMap** link with explicit `© OpenStreetMap contributors` attribution.

## Privacy Guard
Private customer addresses are never mapped or exposed publicly.
