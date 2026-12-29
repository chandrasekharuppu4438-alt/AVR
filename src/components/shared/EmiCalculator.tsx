import { useMemo, useState } from 'react';
import { Calculator, Printer } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatINR } from '../../lib/commissionEngine';

interface EmiCalculatorProps {
  compact?: boolean;
}

export function EmiCalculator({ compact = false }: EmiCalculatorProps) {
  const [areaSqYd, setAreaSqYd] = useState(183);
  const [ratePerSqYd, setRatePerSqYd] = useState(22000);
  const [downPaymentPct, setDownPaymentPct] = useState(25);
  const [annualRatePct, setAnnualRatePct] = useState(8.75);
  const [tenureMonths, setTenureMonths] = useState(60);
  const [showSchedule, setShowSchedule] = useState(false);

  const calc = useMemo(() => {
    const plotValue = Math.round(areaSqYd * ratePerSqYd);
    const downPayment = Math.round((plotValue * downPaymentPct) / 100);
    const principal = Math.max(0, plotValue - downPayment);
    const r = annualRatePct / 12 / 100;
    const n = tenureMonths;
    const emi =
      principal === 0
        ? 0
        : r === 0
        ? Math.round(principal / n)
        : Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
    const totalPayment = emi * n;
    const totalInterest = Math.max(0, totalPayment - principal);

    // Annualized amortization summary
    const yearly: { year: number; principalPaid: number; interestPaid: number; balance: number }[] = [];
    let balance = principal;
    for (let yr = 1; yr <= Math.ceil(n / 12); yr++) {
      let yp = 0;
      let yi = 0;
      const monthsInYear = Math.min(12, n - (yr - 1) * 12);
      for (let m = 0; m < monthsInYear; m++) {
        const interest = balance * r;
        const princ = Math.min(balance, Math.max(0, emi - interest));
        yi += interest;
        yp += princ;
        balance = Math.max(0, balance - princ);
      }
      yearly.push({
        year: yr,
        principalPaid: Math.round(yp),
        interestPaid: Math.round(yi),
        balance: Math.round(balance),
      });
    }

    return { plotValue, downPayment, principal, emi, totalInterest, totalPayment, yearly };
  }, [areaSqYd, ratePerSqYd, downPaymentPct, annualRatePct, tenureMonths]);

  const chartData = [
    { name: 'Down Payment', value: calc.downPayment, color: '#1E7E5A' },
    { name: 'Loan Principal', value: calc.principal, color: '#C9A45C' },
    { name: 'Total Interest', value: calc.totalInterest, color: '#6E5A36' },
  ];

  return (
    <div className={compact ? 'space-y-6' : 'space-y-8'}>
      {!compact && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
              Plot Financing &amp; EMI Planner
            </h1>
            <p className="mt-1 text-sm text-[#A9A69E]">
              Estimate monthly installments, down payment equity, and annualized payoff schedules before booking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Estimate
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-5 rounded-lg border border-white/10 bg-[#101318] p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#C9A45C]" />
            <h2 className="font-display text-2xl text-[#F4F1EA]">Configure Plot Payment Plan</h2>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#A9A69E]">Plot Area (sq yd)</span>
                <span className="font-mono text-[#F4F1EA] tabular-nums">{areaSqYd} sq yd</span>
              </div>
              <input
                type="range"
                min={100}
                max={600}
                step={5}
                value={areaSqYd}
                onChange={(e) => setAreaSqYd(Number(e.target.value))}
                className="w-full accent-[#C9A45C]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#A9A69E]">Rate per sq yd</span>
                <span className="font-mono text-[#F4F1EA] tabular-nums">{formatINR(ratePerSqYd)}</span>
              </div>
              <input
                type="range"
                min={10000}
                max={45000}
                step={500}
                value={ratePerSqYd}
                onChange={(e) => setRatePerSqYd(Number(e.target.value))}
                className="w-full accent-[#C9A45C]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#A9A69E]">Down Payment Equity</span>
                <span className="font-mono text-[#C9A45C] tabular-nums">{downPaymentPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={75}
                step={5}
                value={downPaymentPct}
                onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                className="w-full accent-[#C9A45C]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[#A9A69E]">Interest Rate (p.a.)</span>
                <span className="font-mono text-[#F4F1EA] tabular-nums">{annualRatePct.toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={6}
                max={14}
                step={0.25}
                value={annualRatePct}
                onChange={(e) => setAnnualRatePct(Number(e.target.value))}
                className="w-full accent-[#C9A45C]"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-[#A9A69E]">Tenure</span>
              <span className="font-mono text-[#F4F1EA] tabular-nums">
                {tenureMonths} months ({(tenureMonths / 12).toFixed(1)} yrs)
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={120}
              step={6}
              value={tenureMonths}
              onChange={(e) => setTenureMonths(Number(e.target.value))}
              className="w-full accent-[#C9A45C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-white/8 pt-4 sm:grid-cols-4 text-xs tabular-nums">
            <div>
              <p className="text-[#A9A69E]">Plot Value</p>
              <p className="mt-1 font-mono font-semibold text-[#F4F1EA]">{formatINR(calc.plotValue)}</p>
            </div>
            <div>
              <p className="text-[#A9A69E]">Down Payment</p>
              <p className="mt-1 font-mono font-semibold text-[#44B688]">{formatINR(calc.downPayment)}</p>
            </div>
            <div>
              <p className="text-[#A9A69E]">Financed Amount</p>
              <p className="mt-1 font-mono font-semibold text-[#F4F1EA]">{formatINR(calc.principal)}</p>
            </div>
            <div>
              <p className="text-[#A9A69E]">Est. Interest</p>
              <p className="mt-1 font-mono font-semibold text-[#C9A45C]">{formatINR(calc.totalInterest)}</p>
            </div>
          </div>
        </div>

        {/* Result & Chart */}
        <div className="flex flex-col justify-between rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-6 lg:col-span-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-[#C9A45C]">
              Estimated Monthly EMI
            </p>
            <p className="mt-2 font-mono text-4xl font-semibold text-[#F4F1EA] tabular-nums">
              {formatINR(calc.emi)}
            </p>
            <p className="mt-1 text-xs text-[#A9A69E]">
              Illustrative bank-partner estimate. Verify final terms with your lender.
            </p>
          </div>

          <div className="my-4 h-[170px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
                  stroke="#101318"
                  strokeWidth={2}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => formatINR(Number(v ?? 0))}
                  contentStyle={{
                    backgroundColor: '#0B0E12',
                    borderColor: 'rgba(201,164,92,0.35)',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#F4F1EA',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A9A69E]">
            {chartData.map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} />
                {item.name}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSchedule((s) => !s)}
            className="mt-5 w-full rounded-md border border-[#C9A45C]/50 py-2 text-xs font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E]"
          >
            {showSchedule ? 'Hide Annual Amortization' : 'View Annual Amortization'}
          </button>
        </div>
      </div>

      {showSchedule && (
        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[540px] text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-white/10 text-[#A9A69E]">
                <th className="px-4 py-3">Year</th>
                <th className="px-4 py-3 text-right">Principal Paid</th>
                <th className="px-4 py-3 text-right">Interest Paid</th>
                <th className="px-4 py-3 text-right">Closing Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {calc.yearly.map((row) => (
                <tr key={row.year} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 font-mono text-[#C9A45C]">Year {row.year}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#F4F1EA]">
                    {formatINR(row.principalPaid)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#A9A69E]">
                    {formatINR(row.interestPaid)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#44B688]">
                    {formatINR(row.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
