import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, X } from 'lucide-react';
import { PropertyImage, PropertyImageCategory } from '../../../types/discovery';
import { Badge, IconButton, Skeleton } from '../../ui';

const CATEGORY_LABELS: Record<'ALL' | PropertyImageCategory, string> = {
  ALL: 'All',
  VENTURE_OVERVIEW: 'Venture Overview',
  PLOT_LAYOUT: 'Plot Layout',
  SITE_PHOTO: 'Site Photos',
  AMENITIES: 'Amenities',
  LOCATION: 'Location',
  APPROVED_DOCUMENT: 'Approved Public Docs',
};

interface PropertyGalleryProps {
  images: PropertyImage[];
  title: string;
  loading?: boolean;
}

export function PropertyGallery({ images, title, loading = false }: PropertyGalleryProps) {
  const approvedImages = useMemo(
    () => images.filter((img) => img.isPublicApproved),
    [images]
  );

  const [category, setCategory] = useState<'ALL' | PropertyImageCategory>('ALL');
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const visibleImages = useMemo(
    () =>
      category === 'ALL'
        ? approvedImages
        : approvedImages.filter((img) => img.category === category),
    [approvedImages, category]
  );

  const safeIndex = visibleImages.length > 0 ? Math.min(activeIndex, visibleImages.length - 1) : 0;
  const activeImage = visibleImages[safeIndex] ?? null;

  useEffect(() => {
    if (!lightboxOpen || visibleImages.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') {
        setActiveIndex((i) => (i + 1) % visibleImages.length);
      }
      if (e.key === 'ArrowLeft') {
        setActiveIndex((i) => (i - 1 + visibleImages.length) % visibleImages.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, visibleImages.length]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[300px] w-full rounded-xl" />
        <div className="grid grid-cols-4 gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    );
  }

  // Honest placeholder when no verified/approved public site photographs exist
  if (approvedImages.length === 0) {
    return (
      <div className="overflow-hidden rounded-xl border border-dashed border-white/15 bg-[#0D1015]">
        <div className="flex h-[260px] flex-col items-center justify-center px-6 text-center sm:h-[300px]">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#C9A45C]/35 bg-[#C9A45C]/10 text-[#C9A45C]">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-2xl text-[#F4F1EA]">
            Approved Site Photographs Pending
          </p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#A9A69E]">
            No verified public photographs have been attached for {title}. We never display stock or fabricated imagery as actual venture photography.
          </p>
          <div className="mt-4">
            <Badge tone="neutral">Placeholder — Media Not Provided</Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-[#101318] px-4 py-2.5 text-[11px] text-[#8C929C]">
          <span>Supported categories: Overview · Plot Layout · Site Photos · Amenities · Location</span>
          <span>Private customer documents are strictly excluded</span>
        </div>
      </div>
    );
  }

  const availableCategories = Array.from(
    new Set(approvedImages.map((i) => i.category))
  ) as PropertyImageCategory[];

  const goPrev = () => setActiveIndex((i) => (i - 1 + visibleImages.length) % visibleImages.length);
  const goNext = () => setActiveIndex((i) => (i + 1) % visibleImages.length);

  return (
    <div className="space-y-3">
      {availableCategories.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Gallery categories">
          {(['ALL', ...availableCategories] as ('ALL' | PropertyImageCategory)[]).map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => {
                setCategory(cat);
                setActiveIndex(0);
              }}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                category === cat
                  ? 'border-[#C9A45C] bg-[#C9A45C] text-[#090B0E]'
                  : 'border-white/10 bg-[#101318] text-[#A9A69E] hover:text-[#F4F1EA]'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      )}

      {activeImage && (
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0D1015]">
          <img
            src={activeImage.url}
            alt={activeImage.alt}
            loading="lazy"
            className="h-[280px] w-full object-cover sm:h-[340px]"
          />
          <div className="absolute right-3 top-3 flex items-center gap-2">
            <Badge tone="accent">{CATEGORY_LABELS[activeImage.category]}</Badge>
            <IconButton
              label="Open full-screen lightbox"
              variant="secondary"
              onClick={() => setLightboxOpen(true)}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          {visibleImages.length > 1 && (
            <>
              <div className="absolute left-3 top-1/2 -translate-y-1/2">
                <IconButton label="Previous image" variant="secondary" onClick={goPrev}>
                  <ChevronLeft className="h-4 w-4" />
                </IconButton>
              </div>
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <IconButton label="Next image" variant="secondary" onClick={goNext}>
                  <ChevronRight className="h-4 w-4" />
                </IconButton>
              </div>
            </>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-white/8 bg-[#101318] px-4 py-2 text-xs text-[#A9A69E]">
            <span className="truncate">{activeImage.caption ?? activeImage.alt}</span>
            <span className="font-mono text-[11px] tabular-nums shrink-0">
              {safeIndex + 1} / {visibleImages.length}
            </span>
          </div>
        </div>
      )}

      {visibleImages.length > 1 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {visibleImages.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View image ${idx + 1}: ${img.alt}`}
              className={`overflow-hidden rounded-md border transition-colors ${
                idx === safeIndex ? 'border-[#C9A45C]' : 'border-white/10 opacity-75 hover:opacity-100'
              }`}
            >
              <img src={img.url} alt={img.alt} loading="lazy" className="h-14 w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full-screen image viewer: ${title}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
        >
          <div className="relative flex w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#090B0E]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="truncate text-xs text-[#F4F1EA]">
                {activeImage.caption ?? activeImage.alt} ({safeIndex + 1}/{visibleImages.length})
              </p>
              <IconButton label="Close lightbox" variant="ghost" onClick={() => setLightboxOpen(false)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <div className="relative flex items-center justify-center bg-black p-2">
              <img
                src={activeImage.url}
                alt={activeImage.alt}
                className="max-h-[75vh] w-auto object-contain"
              />
              {visibleImages.length > 1 && (
                <>
                  <div className="absolute left-3 top-1/2 -translate-y-1/2">
                    <IconButton label="Previous image" variant="secondary" onClick={goPrev}>
                      <ChevronLeft className="h-4 w-4" />
                    </IconButton>
                  </div>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <IconButton label="Next image" variant="secondary" onClick={goNext}>
                      <ChevronRight className="h-4 w-4" />
                    </IconButton>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
