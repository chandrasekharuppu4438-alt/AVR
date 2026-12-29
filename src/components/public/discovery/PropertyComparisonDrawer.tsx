import React, { useState } from 'react';
import { ArrowRight, Check, Scale, Share2, Trash2, X } from 'lucide-react';
import { Property } from '../../../types/discovery';
import { MAX_COMPARISON_ITEMS, encodeComparisonIds } from '../../../lib/propertyComparison';
import { formatINR } from '../../../lib/commissionEngine';
import { Badge, Button, EmptyState } from '../../ui';

interface ComparisonTrayProps {
  selectedProperties: Property[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onOpenCompare: () => void;
}

export function ComparisonTray({
  selectedProperties,
  onRemove,
  onClear,
  onOpenCompare,
}: ComparisonTrayProps) {
  if (selectedProperties.length === 0) return null;

  return (
    <aside
      aria-label="Selected properties for comparison"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 rounded-xl border border-[#C9A45C]/50 bg-[#101318]/98 px-4 py-3 shadow-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#C9A45C]">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            Compare ({selectedProperties.length}/{MAX_COMPARISON_ITEMS})
          </span>
          {selectedProperties.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#090B0E] px-2 py-0.5 font-mono text-[11px] text-[#F4F1EA]"
            >
              {p.plotNumber}
              <button
                type="button"
                onClick={() => onRemove(p.id)}
                aria-label={`Remove ${p.plotNumber} from comparison`}
                className="text-[#8C929C] hover:text-[#F4F1EA]"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="ghost" size="sm" onClick={onClear} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
            Clear
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenCompare}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            Compare Now
          </Button>
        </div>
      </div>
    </aside>
  );
}

interface PropertyComparisonTableProps {
  properties: Property[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onBrowse: () => void;
  onViewDetail: (id: string) => void;
}

export function PropertyComparisonTable({
  properties,
  onRemove,
  onClear,
  onBrowse,
  onViewDetail,
}: PropertyComparisonTableProps) {
  const [copied, setCopied] = useState(false);

  if (properties.length === 0) {
    return (
      <EmptyState
        title="No properties selected for comparison"
        description={`Select up to ${MAX_COMPARISON_ITEMS} plots from Property Listings or Plot Details to compare dimensions, pricing, orientation, and availability side by side.`}
        action={
          <Button variant="primary" onClick={onBrowse}>
            Browse Property Listings
          </Button>
        }
      />
    );
  }

  const shareUrl = `${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}#/compare?ids=${encodeComparisonIds(
    properties.map((p) => p.id)
  )}`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const rows: { label: string; render: (p: Property) => React.ReactNode }[] = [
    { label: 'Venture', render: (p) => <span className="font-medium text-[#F4F1EA]">{p.ventureName}</span> },
    { label: 'Location', render: (p) => `${p.location.locationLabel} (${p.location.district})` },
    { label: 'Property Type', render: (p) => p.category },
    { label: 'Plot Area', render: (p) => <span className="font-mono">{p.areaSqYd} sq yd</span> },
    { label: 'Dimensions', render: (p) => <span className="font-mono">{p.widthFt}×{p.lengthFt} ft</span> },
    {
      label: 'Published Price (Est.)',
      render: (p) => <span className="font-mono font-semibold text-[#C9A45C]">{formatINR(p.totalPrice)}</span>,
    },
    {
      label: 'Rate / sq yd',
      render: (p) => <span className="font-mono">{formatINR(p.pricePerSqYd)}</span>,
    },
    {
      label: 'Availability',
      render: (p) => (
        <Badge
          tone={
            p.availability === 'AVAILABLE'
              ? 'success'
              : p.availability === 'RESERVED'
              ? 'warning'
              : 'error'
          }
        >
          {p.availability}
        </Badge>
      ),
    },
    {
      label: 'Orientation & Corner',
      render: (p) => `${p.facing}${p.isCorner ? ' (Corner)' : ''}`,
    },
    {
      label: 'Road Access',
      render: (p) => p.location.roadAccessLabel || 'Not provided',
    },
    {
      label: 'Amenities (Public)',
      render: (p) =>
        p.amenities.length > 0 ? p.amenities.slice(0, 2).join(' · ') : 'Not provided',
    },
    {
      label: 'Approval Status',
      render: (p) => `${p.approvalLabel} (${p.approvalStatus.replace(/_/g, ' ')})`,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#A9A69E] tabular-nums">
          Comparing {properties.length} of {MAX_COMPARISON_ITEMS} maximum plots (public data only).
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyShareLink}
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
          >
            {copied ? 'Link Copied' : 'Copy Share Link'}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClear} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
            Clear All
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#101318]">
        <table className="w-full min-w-[680px] text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-white/10 bg-[#0D1015]">
              <th className="w-44 px-4 py-4 font-mono text-[11px] text-[#8C929C] uppercase">
                Attribute
              </th>
              {properties.map((p) => (
                <th key={p.id} className="px-4 py-4 align-top">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-semibold text-[#C9A45C]">{p.plotNumber}</p>
                      <button
                        type="button"
                        onClick={() => onViewDetail(p.id)}
                        className="mt-0.5 text-[11px] text-[#A9A69E] underline-offset-2 hover:text-[#F4F1EA] hover:underline"
                      >
                        View Details
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(p.id)}
                      aria-label={`Remove ${p.plotNumber}`}
                      className="rounded p-1 text-[#8C929C] hover:bg-white/5 hover:text-[#F4F1EA]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {rows.map((row) => (
              <tr key={row.label} className="hover:bg-white/[0.02]">
                <th scope="row" className="px-4 py-3 font-medium text-[#A9A69E]">
                  {row.label}
                </th>
                {properties.map((p) => (
                  <td key={p.id} className="px-4 py-3 text-[#D6D2C9]">
                    {row.render(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
