import { Check, Copy, MessageCircle, RotateCcw, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Booking, PaymentRecord, StoreSettings } from '../types';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  normalizePhoneToWA,
  suggestTemplateForBooking,
  WHATSAPP_TEMPLATES,
  type WhatsAppRecipient,
  type WhatsAppTemplateId,
} from '../utils/whatsapp';

interface WhatsAppModalProps {
  booking: Booking | null;
  payment?: PaymentRecord | null;
  storeSettings: Omit<StoreSettings, 'updatedAt'>;
  isAdmin: boolean;
  initialTemplate?: WhatsAppTemplateId;
  onClose: () => void;
}

export function WhatsAppModal({
  booking,
  payment,
  storeSettings,
  isAdmin,
  initialTemplate,
  onClose,
}: WhatsAppModalProps) {
  const [recipient, setRecipient] = useState<WhatsAppRecipient>(isAdmin ? 'customer' : 'admin');
  const [templateId, setTemplateId] = useState<WhatsAppTemplateId>('booking_created');
  const [phoneInput, setPhoneInput] = useState('');
  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);

  const bookingId = booking?.id ?? null;

  useEffect(() => {
    if (!bookingId || !booking) return;
    const defaultTpl = initialTemplate || suggestTemplateForBooking(booking, isAdmin);
    const defaultRec: WhatsAppRecipient = isAdmin
      ? defaultTpl === 'admin_new_order'
        ? 'admin'
        : 'customer'
      : 'admin';

    setTemplateId(defaultTpl);
    setRecipient(defaultRec);
    setPhoneInput(defaultRec === 'customer' ? booking.customerPhone : storeSettings.storePhone);
    setMessageText(
      buildWhatsAppMessage({
        templateId: defaultTpl,
        booking,
        payment,
        storeSettings,
      })
    );
    setCopied(false);
    // Reset only when opening for a new booking or explicit template
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, initialTemplate, isAdmin]);

  const normalizedPhone = useMemo(() => normalizePhoneToWA(phoneInput), [phoneInput]);
  const waUrl = useMemo(() => buildWhatsAppUrl(phoneInput, messageText), [phoneInput, messageText]);

  if (!booking) return null;

  const handleSelectRecipient = (nextRec: WhatsAppRecipient) => {
    setRecipient(nextRec);
    setPhoneInput(nextRec === 'customer' ? booking.customerPhone : storeSettings.storePhone);
    if (nextRec === 'admin' && templateId !== 'admin_new_order') {
      setTemplateId('admin_new_order');
      setMessageText(
        buildWhatsAppMessage({
          templateId: 'admin_new_order',
          booking,
          payment,
          storeSettings,
        })
      );
    } else if (nextRec === 'customer' && templateId === 'admin_new_order') {
      const nextTpl = suggestTemplateForBooking(booking, true);
      setTemplateId(nextTpl);
      setMessageText(
        buildWhatsAppMessage({
          templateId: nextTpl,
          booking,
          payment,
          storeSettings,
        })
      );
    }
  };

  const handleSelectTemplate = (nextId: WhatsAppTemplateId) => {
    setTemplateId(nextId);
    const nextRec: WhatsAppRecipient = nextId === 'admin_new_order' ? 'admin' : 'customer';
    if (isAdmin) {
      setRecipient(nextRec);
      setPhoneInput(nextRec === 'customer' ? booking.customerPhone : storeSettings.storePhone);
    }
    setMessageText(
      buildWhatsAppMessage({
        templateId: nextId,
        booking,
        payment,
        storeSettings,
      })
    );
  };

  const handleResetMessage = () => {
    setMessageText(
      buildWhatsAppMessage({
        templateId,
        booking,
        payment,
        storeSettings,
      })
    );
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = messageText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const visibleTemplates = isAdmin
    ? WHATSAPP_TEMPLATES
    : WHATSAPP_TEMPLATES.filter(
        (t) =>
          t.id === 'admin_new_order' ||
          t.id === 'booking_created' ||
          t.id === 'payment_confirmed'
      );

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Notifikasi WhatsApp Penyewaan"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-[#E6E6E1] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#111318] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#15803D] flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm md:text-base font-bold tracking-[-0.015em] truncate">
                Kirim Notifikasi via WhatsApp
              </h2>
              <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums truncate">
                {booking.bookingCode} · {booking.customerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Tutup WhatsApp"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Recipient toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelectRecipient('admin')}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                recipient === 'admin'
                  ? 'border-[#15803D] bg-[#F0FDF4]'
                  : 'border-[#E6E6E1] bg-white hover:bg-[#FAFAFA]'
              }`}
            >
              <p className="font-semibold text-[#14161A]">Kirim ke Admin Toko</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#52525B] truncate">
                {storeSettings.storePhone || 'Belum diatur'}
              </p>
            </button>
            <button
              type="button"
              onClick={() => handleSelectRecipient('customer')}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                recipient === 'customer'
                  ? 'border-[#15803D] bg-[#F0FDF4]'
                  : 'border-[#E6E6E1] bg-white hover:bg-[#FAFAFA]'
              }`}
            >
              <p className="font-semibold text-[#14161A]">Kirim ke Penyewa</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#52525B] truncate">
                {booking.customerPhone || 'Belum diisi'}
              </p>
            </button>
          </div>

          {/* Template selector */}
          <div>
            <p className="font-semibold text-[#3F3F46] mb-2">Pilih Template Pesan</p>
            <div className="flex flex-wrap gap-1.5">
              {visibleTemplates.map((tpl) => {
                const active = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl.id)}
                    className={`px-3 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#14161A] text-white border-[#14161A]'
                        : 'bg-[#F6F6F3] text-[#3F3F46] border-[#E2E2DC] hover:bg-[#EAEAE5]'
                    }`}
                  >
                    {tpl.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phone input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="wa-phone-input" className="font-semibold text-[#3F3F46]">
                Nomor WhatsApp Tujuan
              </label>
              <span className="font-mono text-[10px] text-[#71717A]">
                {normalizedPhone ? `Format: +${normalizedPhone}` : 'Kosong — pilih kontak di WA'}
              </span>
            </div>
            <input
              id="wa-phone-input"
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Contoh: 0812-3456-7890"
              className="w-full h-10 px-3.5 font-mono text-sm text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            />
          </div>

          {/* Message Editor */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="wa-message-input" className="font-semibold text-[#3F3F46]">
                Pratinjau & Edit Pesan
              </label>
              <button
                type="button"
                onClick={handleResetMessage}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#14161A] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Template</span>
              </button>
            </div>
            <textarea
              id="wa-message-input"
              rows={10}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full p-3.5 font-sans text-xs leading-relaxed text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            />
            <p className="mt-1.5 text-[11px] text-[#71717A]">
              Nomor WhatsApp toko dapat diubah kapan saja di menu{' '}
              <span className="font-medium text-[#14161A]">Admin → Identitas Toko</span>.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E6E6E1] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyMessage}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#14161A] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                <span className="text-[#15803D]">Pesan Disalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Pesan</span>
              </>
            )}
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Kirim via WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
