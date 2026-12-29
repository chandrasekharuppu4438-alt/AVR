# Public Navigation & Footer (Chapter 4.7)

## Header Architecture (`src/components/public/layout/PublicLayout.tsx`)
- **Skip Link**: Accessible `Skip to main content` link (`#public-main`) revealed on keyboard focus.
- **Zone 1 (Brand)**: `BrandWordmark` returning to `#/` (`HOME`).
- **Zone 2 (Primary Navigation)**: `Home`, `About`, `Ventures`, `Services`, `EMI Planner`, `Contact` with `aria-current="page"` on active routes (including parent highlighting for `Company Profile`/`Leadership` under `About`, and `Properties`/`Property Details` under `Ventures`).
- **Zone 3 (Actions)**: `Enquire` secondary action, `Member Portal` primary gold CTA, and responsive mobile drawer toggle.
- **Mobile Drawer**: Accessible `<nav id="public-mobile-drawer">` supporting Escape-key dismissal and including direct links to `Company Profile`, `Leadership`, and `Property Listings`.

## Footer Architecture
Four-column responsive footer:
1. **Brand Summary**: `BrandWordmark`, region label, platform overview.
2. **Company**: `About Us`, `Company Profile`, `Leadership`, `Our Services`.
3. **Explore**: `Featured Ventures`, `Property Listings`, `EMI Planner`, `Contact & Enquiry`, `Member Portal`.
4. **Contact & Legal**: Configurable placeholders from `COMPANY_PUBLIC_PROFILE`, `Privacy Policy`, and `Terms & Conditions`.

## Legal Disclaimer
Footer copyright clearly states demonstration data is shown for workflow review and must be verified before live booking.
