import { useState } from 'react';
import { Bell, CheckCheck, Mail } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { COMM_TEMPLATES } from '../../../data/phase2Seeds';
import { NotificationItem } from '../../../types/aja';

export function NotificationsTab() {
  const {
    notifications,
    channelPrefs,
    markNotificationRead,
    markAllNotificationsRead,
    updateChannelPrefs,
  } = useAjaStore();
  const [category, setCategory] = useState<'ALL' | NotificationItem['category']>('ALL');

  const visible = notifications.filter(
    (n) => category === 'ALL' || n.category === category
  );
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            Notifications &amp; Communication Templates
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Live operational alerts across bookings, verified payments, differential commissions, KYC reviews, and outbound channel readiness.
          </p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-2 rounded-md border border-[#C9A45C]/50 px-3.5 py-2 text-xs font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E]"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read ({unread})
          </button>
        )}
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-[#101318] p-1 w-fit">
        {(['ALL', 'BOOKING', 'PAYMENT', 'COMMISSION', 'KYC', 'PROMOTION', 'SYSTEM'] as const).map(
          (cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                category === cat
                  ? 'bg-[#C9A45C] text-[#090B0E]'
                  : 'text-[#A9A69E] hover:text-[#F4F1EA]'
              }`}
            >
              {cat === 'ALL' ? 'All' : cat.charAt(0) + cat.slice(1).toLowerCase()}
            </button>
          )
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Feed */}
        <div className="space-y-2.5 lg:col-span-7">
          {visible.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#101318] p-8 text-center text-sm text-[#A9A69E]">
              No notifications in this category.
            </div>
          ) : (
            visible.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.read && markNotificationRead(n.id)}
                className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                  n.read
                    ? 'border-white/8 bg-[#101318]/70'
                    : 'border-[#C9A45C]/40 bg-[#13171E]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Bell
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        n.read ? 'text-[#6D737D]' : 'text-[#C9A45C]'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-medium text-[#F4F1EA]">{n.title}</p>
                      <p className="mt-0.5 text-xs text-[#A9A69E]">{n.message}</p>
                      <p className="mt-2 font-mono text-[11px] text-[#6D737D]">
                        {n.category} · {n.timestamp}
                        {n.refId ? ` · ${n.refId}` : ''}
                      </p>
                    </div>
                  </div>
                  {!n.read && (
                    <span className="shrink-0 font-mono text-[10px] uppercase text-[#C9A45C]">
                      New
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Channel Preferences & Templates */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-white/10 bg-[#101318] p-5 space-y-3">
            <h2 className="font-display text-xl text-[#F4F1EA]">Outbound Channel Readiness</h2>
            <p className="text-xs text-[#A9A69E]">
              Toggle integration readiness flags for future SMS, Email, and WhatsApp Business API delivery.
            </p>
            {(
              [
                ['emailEnabled', 'Email Notices & PDF Statements'],
                ['smsEnabled', 'SMS OTP & Payment Confirmations'],
                ['whatsappConsent', 'WhatsApp Customer Updates (Opt-in)'],
                ['autoReceiptEnabled', 'Auto-Prepare Printable Receipt on Verify'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between gap-3 border-t border-white/6 pt-3 text-xs text-[#D6D2C9]"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={channelPrefs[key]}
                  onChange={(e) => updateChannelPrefs({ [key]: e.target.checked })}
                  className="h-4 w-4 accent-[#C9A45C]"
                />
              </label>
            ))}
          </div>

          <div className="rounded-lg border border-white/10 bg-[#101318] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#C9A45C]" />
              <h2 className="font-display text-xl text-[#F4F1EA]">Message Templates</h2>
            </div>
            {COMM_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="rounded-md border border-white/8 bg-[#0B0E12] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#F4F1EA]">{tpl.event}</p>
                  <span className="font-mono text-[10px] text-[#C9A45C]">{tpl.channel}</span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-[#A9A69E]">{tpl.subject}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#7E8590]">{tpl.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
