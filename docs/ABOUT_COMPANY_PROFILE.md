# About Us & Company Profile (Chapter 4.3)

## Modules Implemented
- **About Us (`AboutPage` — `#/about`)**: Vision, Mission, Core Values (`Transparency`, `Accountability`, `Customer Focus`, `Governance`), Customer Commitment, Real Estate Approach, and a verified-only milestones disclosure note.
- **Company Profile (`CompanyProfilePage` — `#/company-profile`)**: Operating brand, region, configurable office address/phone placeholders, regulatory verification badge (`DEC-02`), and the 4-tier organizational hierarchy (`Chairman → Senior Management → Managers → Field Advisors & Agents`).

## Zero Fabricated Corporate Facts
`COMPANY_PUBLIC_PROFILE` in `src/data/chapter4PublicContent.ts` intentionally avoids inventing:
- Corporate CIN / GSTIN / RERA brokerage license numbers
- Unverified physical street addresses or phone numbers
- Unverified public email accounts or social media URLs
- Historical milestones or completed-customer counts

Each field is clearly marked pending owner verification and legal sign-off (`DEC-02`).
