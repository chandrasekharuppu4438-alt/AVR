# Property Image Gallery (Chapter 5.5)

## Component
`src/components/public/discovery/PropertyGallery.tsx`

## Features
- Filters strictly to `img.isPublicApproved === true` (private customer uploads are never rendered).
- Supports all 6 categories: `VENTURE_OVERVIEW`, `PLOT_LAYOUT`, `SITE_PHOTO`, `AMENITIES`, `LOCATION`, `APPROVED_DOCUMENT`.
- Main image viewer with category tabs, thumbnail strip, lazy loading (`loading="lazy"`), and accessible alt text.
- Full-screen lightbox (`role="dialog"`, `aria-modal="true"`) with previous/next navigation, keyboard `ArrowLeft`/`ArrowRight`, and `Escape` dismissal.
- Loading skeleton state (`Skeleton`).

## Zero Fabricated Photographs
Because no approved site photographs exist in the current repository, `projectPropertyForPublic` initializes `images: []`, and `PropertyGallery` renders a clearly labeled **`Approved Site Photographs Pending`** placeholder rather than stock or synthetic images.
