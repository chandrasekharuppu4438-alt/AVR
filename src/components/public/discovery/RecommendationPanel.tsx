import React, { useMemo, useState } from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import { Property } from '../../../types/discovery';
import { deterministicRecommendationService } from '../../../lib/propertyRecommendations';
import { formatINR } from '../../../lib/commissionEngine';
import { Badge, Button, Card, EmptyState, Input, Select } from '../../ui';

interface RecommendationPanelProps {
  properties: Property[];
  districts: string[];
  categories: string[];
  onViewProperty: (id: string) => void;
}

export function RecommendationPanel({
  properties,
  districts,
  categories,
  onViewProperty,
}: RecommendationPanelProps) {
  const [district, setDistrict] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [maxBudgetInput, setMaxBudgetInput] = useState('');
  const [minAreaInput, setMinAreaInput] = useState('');
  const [wantCorner, setWantCorner] = useState(false);

  const preferences = useMemo(() => {
    const maxB = maxBudgetInput.trim() ? Number(maxBudgetInput) : undefined;
    const minA = minAreaInput.trim() ? Number(minAreaInput) : undefined;
    return {
      preferredDistrict: district,
      preferredCategory: category,
      maxBudget: typeof maxB === 'number' && Number.isFinite(maxB) && maxB > 0 ? maxB : undefined,
      minAreaSqYd: typeof minA === 'number' && Number.isFinite(minA) && minA > 0 ? minA : undefined,
      requiredFeatures: wantCorner ? ['corner'] : [],
    };
  }, [district, category, maxBudgetInput, minAreaInput, wantCorner]);

  const recommendations = useMemo(
    () => deterministicRecommendationService.recommend(properties, preferences, 3),
    [properties, preferences]
  );

  const hasAnyPref =
    district !== 'ALL' ||
    category !== 'ALL' ||
    Boolean(maxBudgetInput.trim()) ||
    Boolean(minAreaInput.trim()) ||
    wantCorner;

  return (
    <section className="rounded-xl border border-white/10 bg-[#101318] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Deterministic Matching Engine
          </p>
          <h2 className="mt-1 font-display text-2xl text-[#F4F1EA]">
            Find plots matching your preferences
          </h2>
          <p className="mt-1 text-xs text-[#A9A69E]">
            Optional rule-based scoring over available public plots only. No AI assumptions, no invented budgets, and no appreciation promises.
          </p>
        </div>
        {hasAnyPref && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDistrict('ALL');
              setCategory('ALL');
              setMaxBudgetInput('');
              setMinAreaInput('');
              setWantCorner(false);
            }}
          >
            Clear Preferences
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          label="Preferred District"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          options={[
            { value: 'ALL', label: 'Any District' },
            ...districts.map((d) => ({ value: d, label: d })),
          ]}
        />
        <Select
          label="Venture Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={[
            { value: 'ALL', label: 'Any Category' },
            ...categories.map((c) => ({ value: c, label: c })),
          ]}
        />
        <Input
          label="Max Budget (₹)"
          type="number"
          min={0}
          step={100000}
          placeholder="Optional"
          value={maxBudgetInput}
          onChange={(e) => setMaxBudgetInput(e.target.value)}
        />
        <Input
          label="Min Area (sq yd)"
          type="number"
          min={0}
          step={10}
          placeholder="Optional"
          value={minAreaInput}
          onChange={(e) => setMinAreaInput(e.target.value)}
        />
        <div className="flex items-end pb-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#F4F1EA]">
            <input
              type="checkbox"
              checked={wantCorner}
              onChange={(e) => setWantCorner(e.target.checked)}
              className="h-4 w-4 rounded accent-[#C9A45C]"
            />
            Prefer Corner Plots
          </label>
        </div>
      </div>

      {!hasAnyPref ? (
        <div className="rounded-lg border border-dashed border-white/15 bg-[#090B0E] px-5 py-6 text-center text-xs text-[#A9A69E]">
          Select one or more preferences above to generate transparent, explainable plot matches.
        </div>
      ) : recommendations.length === 0 ? (
        <EmptyState
          title="No available matches found"
          description="Try raising your maximum budget or broadening district/feature filters."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {recommendations.map((rec) => (
            <Card key={rec.property.id} className="flex flex-col justify-between border-white/10 bg-[#090B0E] p-4 space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#C9A45C]">
                    {rec.property.plotNumber}
                  </span>
                  <Badge tone="success">{rec.matchPercentage}% Match</Badge>
                </div>
                <p className="mt-1 text-xs font-medium text-[#F4F1EA]">{rec.property.ventureName}</p>
                <p className="mt-0.5 font-mono text-xs text-[#A9A69E] tabular-nums">
                  {rec.property.areaSqYd} sq yd · {formatINR(rec.property.totalPrice)}
                </p>

                <ul className="mt-3 space-y-1.5 border-t border-white/8 pt-3 text-[11px] text-[#D6D2C9]">
                  {rec.reasons.map((r) => (
                    <li key={r.criterion} className="flex items-start gap-1.5">
                      <Check
                        className={`mt-0.5 h-3 w-3 shrink-0 ${
                          r.matched ? 'text-[#44B688]' : 'text-[#6D737D]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className={r.matched ? 'text-[#D6D2C9]' : 'text-[#8C929C]'}>
                        {r.label} ({r.score}/{r.maxScore})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button variant="outline" size="sm" onClick={() => onViewProperty(rec.property.id)}>
                Inspect Plot Details
              </Button>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
