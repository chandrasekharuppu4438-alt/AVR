import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandWordmark } from '../../shared/BrandWordmark';
import { COMPANY_PUBLIC_PROFILE } from '../../../data/chapter4PublicContent';
import { PublicPageId } from '../../../lib/publicRoutes';
import { PortalTab } from '../../../types/aja';

interface PublicLayoutProps {
  activePage: PublicPageId;
  onNavigate: (page: PublicPageId, plotId?: string) => void;
  onOpenPortal: (initialTab?: PortalTab) => void;
  children: React.ReactNode;
}

const HEADER_LINKS: { page: PublicPageId; label: string }[] = [
  { page: 'HOME', label: 'Home' },
  { page: 'ABOUT', label: 'About' },
  { page: 'VENTURES', label: 'Ventures' },
  { page: 'SERVICES', label: 'Services' },
  { page: 'EMI', label: 'EMI Planner' },
  { page: 'CONTACT', label: 'Contact' },
];

export function PublicLayout({
  activePage,
  onNavigate,
  onOpenPortal,
  children,
}: PublicLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const go = (page: PublicPageId) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  const isNavActive = (linkPage: PublicPageId) => {
    if (linkPage === 'ABOUT') {
      return activePage === 'ABOUT' || activePage === 'COMPANY_PROFILE' || activePage === 'LEADERSHIP';
    }
    if (linkPage === 'VENTURES') {
      return (
        activePage === 'VENTURES' ||
        activePage === 'PROPERTIES' ||
        activePage === 'PROPERTY_DETAIL' ||
        activePage === 'COMPARE'
      );
    }
    return activePage === linkPage;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#090B0E] text-[#F4F1EA]">
      <a
        href="#public-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-[#C9A45C] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#090B0E]"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090B0E]/95">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-5 lg:px-8">
          <button type="button" onClick={() => go('HOME')} className="shrink-0 text-left">
            <BrandWordmark size="md" />
          </button>

          <nav aria-label="Primary website navigation" className="hidden items-center gap-6 text-sm font-medium lg:flex">
            {HEADER_LINKS.map((link) => {
              const active = isNavActive(link.page);
              return (
                <button
                  key={link.page}
                  type="button"
                  onClick={() => go(link.page)}
                  aria-current={active ? 'page' : undefined}
                  className={`transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#C9A45C]' : 'text-[#A9A69E] hover:text-[#F4F1EA]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => go('CONTACT')}
              className="hidden rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C9A45C] hover:text-[#C9A45C] sm:inline-flex whitespace-nowrap"
            >
              Enquire
            </button>
            <button
              type="button"
              onClick={() => onOpenPortal('overview')}
              className="rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] transition-colors hover:bg-[#D8B772] whitespace-nowrap"
            >
              Member Portal
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-drawer"
              className="rounded-md border border-white/15 p-2 text-[#F4F1EA] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="public-mobile-drawer"
            aria-label="Mobile navigation"
            className="border-t border-white/10 bg-[#0D1015] px-5 py-4 lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {HEADER_LINKS.map((link) => (
                <button
                  key={link.page}
                  type="button"
                  onClick={() => go(link.page)}
                  className={`rounded-md px-3 py-2 text-left text-sm ${
                    isNavActive(link.page)
                      ? 'bg-[#C9A45C]/15 text-[#C9A45C]'
                      : 'text-[#A9A69E] hover:bg-white/[0.04] hover:text-[#F4F1EA]'
                  }`}
                >
                  {link.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => go('COMPANY_PROFILE')}
                className="rounded-md px-3 py-2 text-left text-sm text-[#A9A69E] hover:bg-white/[0.04]"
              >
                Company Profile
              </button>
              <button
                type="button"
                onClick={() => go('LEADERSHIP')}
                className="rounded-md px-3 py-2 text-left text-sm text-[#A9A69E] hover:bg-white/[0.04]"
              >
                Leadership
              </button>
              <button
                type="button"
                onClick={() => go('PROPERTIES')}
                className="rounded-md px-3 py-2 text-left text-sm text-[#A9A69E] hover:bg-white/[0.04]"
              >
                Property Listings
              </button>
              <button
                type="button"
                onClick={() => go('COMPARE')}
                className="rounded-md px-3 py-2 text-left text-sm text-[#A9A69E] hover:bg-white/[0.04]"
              >
                Compare Properties
              </button>
            </div>
          </nav>
        )}
      </header>

      <main id="public-main" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-white/10 bg-[#0B0E12] py-14 text-xs text-[#A9A69E]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div className="space-y-3">
            <BrandWordmark size="sm" subtitle="Plotted Ventures & Advisory" />
            <p className="leading-relaxed text-[#8C929C]">
              {COMPANY_PUBLIC_PROFILE.regionLabel}. Transparent 3D masterplans, structured enquiry management, and disciplined governance.
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
              Company
            </p>
            <ul className="space-y-1.5">
              <li><button type="button" onClick={() => go('ABOUT')} className="hover:text-[#F4F1EA]">About Us</button></li>
              <li><button type="button" onClick={() => go('COMPANY_PROFILE')} className="hover:text-[#F4F1EA]">Company Profile</button></li>
              <li><button type="button" onClick={() => go('LEADERSHIP')} className="hover:text-[#F4F1EA]">Leadership</button></li>
              <li><button type="button" onClick={() => go('SERVICES')} className="hover:text-[#F4F1EA]">Our Services</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
              Explore
            </p>
            <ul className="space-y-1.5">
              <li><button type="button" onClick={() => go('VENTURES')} className="hover:text-[#F4F1EA]">Featured Ventures</button></li>
              <li><button type="button" onClick={() => go('PROPERTIES')} className="hover:text-[#F4F1EA]">Property Listings</button></li>
              <li><button type="button" onClick={() => go('COMPARE')} className="hover:text-[#F4F1EA]">Compare Properties</button></li>
              <li><button type="button" onClick={() => go('EMI')} className="hover:text-[#F4F1EA]">EMI Planner</button></li>
              <li><button type="button" onClick={() => go('CONTACT')} className="hover:text-[#F4F1EA]">Contact &amp; Enquiry</button></li>
              <li><button type="button" onClick={() => onOpenPortal('overview')} className="text-[#C9A45C] hover:underline">Member Portal</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
              Contact &amp; Legal
            </p>
            <p className="text-[#8C929C]">{COMPANY_PUBLIC_PROFILE.officeAddressDisplay}</p>
            <p className="text-[#8C929C]">{COMPANY_PUBLIC_PROFILE.contactPhoneDisplay}</p>
            <div className="flex flex-wrap gap-4 pt-2">
              <button type="button" onClick={() => go('PRIVACY')} className="hover:text-[#F4F1EA]">
                Privacy Policy
              </button>
              <button type="button" onClick={() => go('TERMS')} className="hover:text-[#F4F1EA]">
                Terms &amp; Conditions
              </button>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-[1280px] border-t border-white/8 px-5 pt-6 text-[11px] text-[#6D737D] lg:px-8">
          © {new Date().getFullYear()} {COMPANY_PUBLIC_PROFILE.displayName}. Demonstration data shown for workflow review; verify project, pricing, and legal disclosures before live booking.
        </div>
      </footer>
    </div>
  );
}
