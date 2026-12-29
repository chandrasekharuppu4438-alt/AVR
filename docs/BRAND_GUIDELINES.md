# AJA Real Estate — Brand Guidelines (Submodule 3.1)

## Brand Positioning
AJA Real Estate is a **premium Indian real estate development & channel advisory platform** combining RERA-registered plotted layouts, interactive 3D masterplans, and transparent deterministic commission governance.

## Visual Character
Elegant · Trustworthy · Professional · Modern · Premium · Clean · Corporate

## Brand Identity & Logo Treatment
- **Logo Status**: No official raster or SVG logo asset exists in `/public`.
- **Implementation**: `src/components/shared/BrandWordmark.tsx` renders a clean, swappable text-based brand wordmark (`AJA Real Estate` in `Cormorant Garamond`) paired with a compact geometric monogram (`AJA`) for collapsed sidebars and favicons.
- **Swap Rule**: When an official logo asset is supplied later, replace the monogram slot inside `BrandWordmark.tsx` without altering headers, drawers, or footer spacing.
- **Prohibition**: Never invent an unofficial emblem or copy another company's trademark.

## Color & Typography Expression
- **Dark Signature Theme (Default)**: Deep Obsidian `#090B0E`, Soft Charcoal `#101318`, Champagne Gold `#C9A45C`, Warm Ivory `#F4F1EA`.
- **Light Corporate Theme**: Warm Neutral `#F8F6F1`, White `#FFFFFF`, Deep Charcoal/Navy `#121923` / `#1B2A44`, Refined Gold `#8A6721`.
- **Iconography**: Standardized on `lucide-react` (consistent 1.5px–2px stroke width, matched heights).

## Touchpoint Consistency
- **Public Website**: Header & quiet footer (`PublicWebsite.tsx`).
- **Member & Executive Portal**: Expanded/collapsed sidebar & mobile drawer (`DashboardPortal.tsx`).
- **Printable Documents**: Clean white-paper `#aja-printable-doc` layout with `AJA Real Estate` document footer (`BRAND_IDENTITY.documentFooter`).
