import { Plot, Venture } from '../types/aja';
import {
  Property,
  PropertyFeature,
  PropertyImage,
  PropertyLocation,
  VentureCategory,
  VerificationStatus,
} from '../types/discovery';

/**
 * Strict Public-Data Projection Layer (Hardened in Chapter 5.1)
 *
 * Strips ALL internal/sensitive attributes before rendering on public pages:
 * - No internal commissionRateColumn / defaultRateColumn exposure
 * - No commission-rate-column marketing bullets inside venture.highlights
 * - No reservedByMemberId, customerName, or bookingId (prevents PII leakage)
 * - No internal management notes, audit logs, member directory, or private docs
 * - No fabricated coordinates or fake site photographs
 */

export interface PublicVentureProjection {
  id: string;
  ventureCode: string;
  name: string;
  location: string;
  district: string;
  state: string;
  reraNumber: string;
  reraVerificationStatus: VerificationStatus;
  totalAcres: number;
  totalPlots: number;
  pricePerSqYd: number;
  priceRange: { min: number; max: number } | null;
  plotSizeRange: { minSqYd: number; maxSqYd: number } | null;
  status: 'ACTIVE' | 'PRE_LAUNCH' | 'COMPLETED';
  isPublicVisible: boolean;
  isFeatured: boolean;
  category: VentureCategory;
  launchDate: string;
  tagline: string;
  description: string;
  highlights: string[];
  availablePlotCount: number;
  locationMeta: PropertyLocation;
  images: PropertyImage[];
  dataSourceLabel: string;
}

export interface PublicPlotProjection {
  id: string;
  plotNumber: string;
  ventureId: string;
  ventureName: string;
  ventureCode: string;
  widthFt: number;
  lengthFt: number;
  areaSqYd: number;
  facing: Plot['facing'];
  pricePerSqYd: number;
  totalPrice: number;
  status: Plot['status'];
  isCorner: boolean;
}

const INTERNAL_HIGHLIGHT_PATTERN = /commission\s*rate|rate\s*column|\bcc\b|tds|payout|uplines?|differential/i;

export function sanitizePublicHighlights(highlights: string[]): string[] {
  return highlights.filter((item) => !INTERNAL_HIGHLIGHT_PATTERN.test(item));
}

export function deriveVentureCategory(venture: Venture): VentureCategory {
  const text = `${venture.name} ${venture.tagline} ${venture.description}`.toLowerCase();
  if (text.includes('approved') || text.includes('crda') || text.includes('tuda') || text.includes('vmrda')) {
    return 'Approved Layouts';
  }
  if (text.includes('open plot')) {
    return 'Open Plot Projects';
  }
  if (text.includes('enclave') || text.includes('estate') || text.includes('terrace') || text.includes('greens')) {
    return 'Residential Ventures';
  }
  return 'Residential Plots';
}

export function buildPublicLocation(venture: Venture, isCornerPlot = false): PropertyLocation {
  const hasAvenueHint = venture.highlights.some((h) => /\b\d+-ft\b/i.test(h));
  const roadMatch = venture.highlights.find((h) => /\b\d+-ft\b/i.test(h));

  return {
    locationLabel: venture.location,
    district: venture.district,
    state: venture.state,
    // Coordinates are strictly null until verified against authoritative records.
    coordinates: null,
    roadAccessLabel: isCornerPlot
      ? 'Corner dual-road access (layout preview)'
      : roadMatch
      ? roadMatch
      : 'Road width pending verification',
    roadAccessStatus: hasAvenueHint || isCornerPlot ? 'PENDING_VERIFICATION' : 'NOT_PROVIDED',
    landmarks: [],
  };
}

export function buildPublicFeaturesForPlot(plot: Plot, venture: Venture): PropertyFeature[] {
  const features: PropertyFeature[] = [
    {
      id: `facing-${plot.facing.toLowerCase()}`,
      label: `${plot.facing} Facing`,
      group: 'Orientation',
      verificationStatus: 'PENDING_VERIFICATION',
    },
    {
      id: plot.areaSqYd >= 240 ? 'size-large' : 'size-standard',
      label: plot.areaSqYd >= 240 ? 'Large Plot (240+ sq yd)' : 'Standard Plot (<240 sq yd)',
      group: 'Dimensions',
      verificationStatus: 'PENDING_VERIFICATION',
    },
  ];
  if (plot.isCorner) {
    features.push({
      id: 'corner-plot',
      label: 'Corner Plot',
      group: 'Access',
      verificationStatus: 'PENDING_VERIFICATION',
    });
  }
  if (venture.highlights.some((h) => /park|clubhouse|courtyard/i.test(h))) {
    features.push({
      id: 'community-amenity',
      label: 'Park / Community Zone (Demo)',
      group: 'Community',
      verificationStatus: 'PENDING_VERIFICATION',
    });
  }
  return features;
}

export function projectVentureForPublic(
  venture: Venture,
  plots: Plot[]
): PublicVentureProjection {
  const venturePlots = plots.filter((p) => p.ventureId === venture.id);
  const availablePlotCount = venturePlots.filter((p) => p.status === 'AVAILABLE').length;
  const publicHighlights = sanitizePublicHighlights(venture.highlights);

  const prices = venturePlots.map((p) => p.totalPrice).filter((n) => Number.isFinite(n) && n > 0);
  const sizes = venturePlots.map((p) => p.areaSqYd).filter((n) => Number.isFinite(n) && n > 0);

  return {
    id: venture.id,
    ventureCode: venture.ventureCode,
    name: venture.name,
    location: venture.location,
    district: venture.district,
    state: venture.state,
    reraNumber: venture.reraNumber,
    reraVerificationStatus: 'PENDING_VERIFICATION',
    totalAcres: venture.totalAcres,
    totalPlots: venturePlots.length || venture.totalPlots,
    pricePerSqYd: venture.pricePerSqYd,
    priceRange:
      prices.length > 0
        ? { min: Math.min(...prices), max: Math.max(...prices) }
        : null,
    plotSizeRange:
      sizes.length > 0
        ? { minSqYd: Math.min(...sizes), maxSqYd: Math.max(...sizes) }
        : null,
    status: venture.status,
    // Pre-launch & Active demo records visible; no draft/unpublished flag in current schema
    isPublicVisible: venture.status === 'ACTIVE' || venture.status === 'PRE_LAUNCH' || venture.status === 'COMPLETED',
    isFeatured: venture.status === 'ACTIVE' && venture.totalAcres >= 28,
    category: deriveVentureCategory(venture),
    launchDate: venture.launchDate,
    tagline: venture.tagline,
    description: venture.description,
    highlights: publicHighlights,
    availablePlotCount,
    locationMeta: buildPublicLocation(venture, false),
    // Zero fabricated photographs: approved public image list remains empty until verified assets are uploaded.
    images: [],
    dataSourceLabel: 'Illustrative Demonstration Dataset — Pending Official Verification',
  };
}

export function projectPlotForPublic(
  plot: Plot,
  venture: Venture
): PublicPlotProjection {
  return {
    id: plot.id,
    plotNumber: plot.plotNumber,
    ventureId: plot.ventureId,
    ventureName: venture.name,
    ventureCode: venture.ventureCode,
    widthFt: plot.widthFt,
    lengthFt: plot.lengthFt,
    areaSqYd: plot.areaSqYd,
    facing: plot.facing,
    pricePerSqYd: plot.pricePerSqYd,
    totalPrice: plot.totalPrice,
    status: plot.status,
    isCorner: plot.isCorner,
  };
}

export function projectPropertyForPublic(plot: Plot, venture: Venture): Property {
  const category = deriveVentureCategory(venture);
  const amenities = sanitizePublicHighlights(venture.highlights);

  return {
    id: plot.id,
    publicRef: `${venture.ventureCode}-${plot.plotNumber}`,
    title: `Plot ${plot.plotNumber} — ${venture.name}`,
    plotNumber: plot.plotNumber,
    ventureId: venture.id,
    ventureName: venture.name,
    ventureCode: venture.ventureCode,
    category,
    widthFt: plot.widthFt,
    lengthFt: plot.lengthFt,
    areaSqYd: plot.areaSqYd,
    facing: plot.facing,
    pricePerSqYd: plot.pricePerSqYd,
    totalPrice: plot.totalPrice,
    availability: plot.status,
    status: plot.status,
    isCorner: plot.isCorner,
    location: buildPublicLocation(venture, plot.isCorner),
    features: buildPublicFeaturesForPlot(plot, venture),
    amenities,
    approvalLabel: venture.reraNumber ? `RERA Ref: ${venture.reraNumber}` : 'Approval reference not provided',
    approvalStatus: venture.reraNumber ? 'PENDING_VERIFICATION' : 'NOT_PROVIDED',
    description: `${plot.areaSqYd} sq yd (${plot.widthFt}×${plot.lengthFt} ft) ${plot.facing}-facing ${
      plot.isCorner ? 'corner ' : ''
    }plot located within ${venture.name}, ${venture.location}.`,
    // Approved public gallery starts empty — UI displays clearly identified placeholders.
    images: [],
    createdAt: venture.launchDate,
    dataSourceLabel: 'Illustrative Demonstration Dataset — Pending Official Verification',
  };
}
