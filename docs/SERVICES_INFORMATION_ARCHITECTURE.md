# Services Information Architecture (Chapter 4.5)

## Availability Classification
`PUBLIC_SERVICES` in `src/data/chapter4PublicContent.ts` explicitly separates capabilities into:

### Offered (`availability: 'OFFERED'`)
1. **Residential Open Plots** (`Plot Purchase Enquiry`)
2. **Venture Layout Showcase** (`Site Visit Request`)
3. **Property Sales Assistance** (`Plot Purchase Enquiry`)
4. **Financing & EMI Planning Info** (`EMI / Financing Information`)
5. **Customer Enquiry & Support** (`General Support`)

### Planned (`availability: 'PLANNED'`)
6. **Land & Bulk Parcel Advisory** (`Land / Partnership Enquiry`)
7. **Online Document & Registry Vault** (`General Support`)

## Contextual Enquiry Flow
Each offered service card includes an **Enquire Now** button that passes its `enquiryCategory` into `PublicWebsite` state and navigates to `#/contact`, pre-selecting the category inside `ContactEnquiryForm`.
