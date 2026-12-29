# Homepage Implementation (Chapter 4.2)

## Section Architecture
The Homepage (`HOME` in `src/components/public/PublicWebsite.tsx`) implements all 12 planned conversion and discovery sections while preserving every existing interactive feature:

1. **Hero Section**: Primary value proposition, CTA buttons (`Explore 3D Masterplan`, `Browse Ventures`, `Member Portal`), and a geometric SVG architectural concept visual (`HeroArchitecturalConcept`) explicitly captioned *"Illustrative masterplan concept — not an actual project photograph."*
2. **Company Introduction**: Vision and business philosophy sourced from `COMPANY_PUBLIC_PROFILE`.
3. **Why Choose AJA**: Four structured pillars (`WHY_CHOOSE_AJA`).
4. **Property Highlights & Live 3D Masterplan (`#masterplan`)**: Preserved interactive `Masterplan3D` scene with venture selector and public-safe selected plot inspector strip (no internal `commissionRateColumn`).
5. **Featured Ventures (`#ventures`)**: Projected via `projectVentureForPublic` with area, availability count, base price, and direct 3D layout inspection.
6. **Our Services Preview**: Highlights the three core active (`OFFERED`) offerings with link to `#/services`.
7. **Business Advantages**: Three concise differentiators (`BUSINESS_ADVANTAGES`).
8. **Purchase Process**: Four clear numbered steps (`PURCHASE_PROCESS_STEPS`).
9. **Differential Commission Simulator (`#commission`) & Cadre Matrix (`#hierarchy`)**: Preserved live simulator and 5-column rate table (`₹2,000 | ₹1,800 | ₹1,500 | ₹1,200 | ₹1,000`, `CC: 0%`).
10. **Plot Financing & EMI Planner (`#financing`)**: Preserved `EmiCalculator compact` with button to open full `#/emi-planner`.
11. **Customer Enquiry Form (`#contact`)**: Uses the validated `ContactEnquiryForm` wired to `AjaStoreContext.submitLead()`.
12. **Contact Information**: Renders configurable placeholder fields from `COMPANY_PUBLIC_PROFILE` without fabricated street addresses, phone numbers, or emails.

## Data Honesty Rules
- Demo counts and prices are explicitly labeled as illustrative demonstration data.
- No fake testimonials, invented milestones, or guaranteed return statements are included.
