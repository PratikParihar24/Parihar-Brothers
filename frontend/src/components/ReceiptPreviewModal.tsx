import React, { useRef, useState } from 'react';
import { Download, Share2, ArrowLeft, CheckCircle2, MessageCircle } from 'lucide-react';
import { type DbBill, type DbBillItem } from '../db/schema';
import { NeuButton, NeuSurface } from './neu';
import { downloadReceiptPdf, shareReceipt } from '../services/receiptExportService';

interface ReceiptPreviewModalProps {
  bill: DbBill;
  items: DbBillItem[];
  onClose: () => void;
  isDraftPreview?: boolean;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  bill,
  items,
  onClose,
  isDraftPreview = false,
}) => {
  const receiptRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleDownload = async () => {
    if (!receiptRef.current) return;
    setIsExporting(true);
    try {
      const filename = await downloadReceiptPdf(receiptRef.current, bill);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error('PDF download error:', err);
      showToast('Failed to download PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    setIsExporting(true);
    try {
      const res = await shareReceipt(receiptRef.current, bill, items);
      if (res.method === 'whatsapp-link') {
        showToast('Opening WhatsApp...');
      } else if (res.success) {
        showToast('Receipt shared successfully');
      } else if (res.error && res.error !== 'Share cancelled') {
        showToast(res.error);
      }
    } catch (err: any) {
      console.error('WhatsApp share error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleShare = async () => {
    setIsExporting(true);
    try {
      const res = await shareReceipt(receiptRef.current, bill, items);
      if (res.success) {
        showToast('Receipt shared successfully');
      } else if (res.error && res.error !== 'Share cancelled') {
        showToast(res.error);
      }
    } catch (err: any) {
      console.error('Share error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const formattedDate = bill.generated_at
    ? new Date(bill.generated_at).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 animate-fade-in">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-60 animate-fade-in">
          <NeuSurface
            variant="raised-lg"
            radius="full"
            className="px-4 py-2 flex items-center gap-2 text-xs font-semibold text-[var(--accent-success)] bg-white dark:bg-slate-900 border border-[var(--accent-success)]/40 shadow-xl"
          >
            <CheckCircle2 size={15} />
            <span>{toastMessage}</span>
          </NeuSurface>
        </div>
      )}

      {/* Top Navbar — themed with NeuSurface */}
      <div className="w-full max-w-md mx-auto mb-3">
        <NeuSurface
          variant="raised"
          radius="md"
          className="flex items-center justify-between px-3 py-2"
        >
          <NeuButton
            variant="neutral"
            radius="full"
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5"
            onClick={onClose}
          >
            <ArrowLeft size={14} />
            <span>Back to Cart</span>
          </NeuButton>

          <span
            className={`text-xs font-black uppercase tracking-wider ${
              isDraftPreview ? 'text-[var(--accent-warning)]' : 'text-[var(--accent-success)]'
            }`}
          >
            {isDraftPreview ? '✎ DRAFT PREVIEW' : '✓ BILL GENERATED'}
          </span>
        </NeuSurface>
      </div>

      {/* Main Physical Receipt Container */}
      <div className="w-full max-w-sm mx-auto flex-1 flex flex-col justify-center items-center my-auto">
        {/* Physical Paper Receipt Card */}
        <div className="w-full relative shadow-2xl rounded-t-sm rounded-b-md overflow-hidden bg-[#FAFAF7] text-[#1A1A1A]">
          {/* Gold Roller Dispenser Top Graphic */}
          <div className="w-full h-4 bg-gradient-to-r from-[#B38728] via-[#FBF5B7] to-[#DAA520] shadow-inner border-b border-[#996515]" />

          {/* Printable Thermal Receipt Surface */}
          <div
            ref={receiptRef}
            className="p-6 font-mono text-xs leading-relaxed bg-[#FAFAF7] text-[#1A1A1A] select-text"
            style={{
              fontFamily: "'Courier New', Courier, monospace",
            }}
          >
            {/* Store Header */}
            <div className="text-center pb-4 border-b border-dashed border-gray-400">
              <h2 className="text-base font-extrabold tracking-wider uppercase font-sans text-gray-900">
                PARIHAR BROTHERS
              </h2>
              <p className="text-[11px] text-gray-600 mt-0.5 font-sans">
                Wholesale Trading Shop
              </p>
              <div className="mt-3 inline-block px-2.5 py-0.5 border border-gray-800 text-[10px] font-bold uppercase">
                {isDraftPreview ? 'DRAFT RECEIPT' : 'TAX INVOICE'}
              </div>
            </div>

            {/* Meta Details */}
            <div className="py-3 text-[11px] space-y-1 border-b border-dashed border-gray-400">
              <div className="flex justify-between">
                <span className="text-gray-600">Bill ID:</span>
                <span className="font-bold">{bill.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Customer:</span>
                <span className="font-bold text-gray-900">{bill.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Date:</span>
                <span>{formattedDate}</span>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="py-3 border-b border-dashed border-gray-400">
              <div className="flex justify-between font-bold text-[11px] pb-1.5 border-b border-gray-300">
                <span>ITEM</span>
                <span>QTY × RATE</span>
                <span>AMOUNT</span>
              </div>

              <div className="space-y-2 pt-2">
                {items.map((item, idx) => (
                  <div key={item.id || idx} className="flex justify-between items-start text-[11px]">
                    <div className="pr-2 flex-1">
                      <div className="font-semibold text-gray-900">{item.product_name}</div>
                      <div className="text-[10px] text-gray-500">
                        {item.quantity} {item.unit_name} × ₹{item.unit_price}
                      </div>
                    </div>
                    <div className="font-bold text-gray-900 whitespace-nowrap">
                      ₹{item.subtotal}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals Section */}
            <div className="py-3 space-y-1.5 border-b border-dashed border-gray-400">
              <div className="flex justify-between text-xs font-bold text-gray-700">
                <span>Subtotal:</span>
                <span>₹{bill.total_amount}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-600">
                <span>GST / Taxes:</span>
                <span>₹0.00</span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-gray-950 pt-1 border-t border-gray-400">
                <span>TOTAL:</span>
                <span>₹{bill.total_amount}</span>
              </div>
            </div>

            {/* Barcode & Footer Greeting */}
            <div className="pt-5 pb-1 text-center">
              <div className="text-[10px] uppercase tracking-widest text-gray-600 mb-1">
                HAVE A NICE DAY!
              </div>
              {/* Monospace Barcode Simulation */}
              <div className="font-mono text-xs tracking-tighter text-gray-700 select-none py-1">
                ||||| | |||| ||| || |||||| | ||||| |||||
              </div>
              <div className="text-[9px] text-gray-500 mt-0.5">
                TXN-{bill.id.slice(0, 12)}
              </div>
            </div>
          </div>

          {/* Jagged / Perforated Receipt Cut Edge */}
          <div
            className="w-full h-3 bg-[#FAFAF7]"
            style={{
              clipPath:
                'polygon(0% 0%, 5% 100%, 10% 0%, 15% 100%, 20% 0%, 25% 100%, 30% 0%, 35% 100%, 40% 0%, 45% 100%, 50% 0%, 55% 100%, 60% 0%, 65% 100%, 70% 0%, 75% 100%, 80% 0%, 85% 100%, 90% 0%, 95% 100%, 100% 0%)',
            }}
          />
        </div>

        {/* Floating Actions Below Receipt */}
        <div className="w-full mt-4 space-y-2">
          {/* Download + Share row */}
          <div className="grid grid-cols-2 gap-3">
            <NeuButton
              variant="neutral"
              radius="md"
              className="py-3 px-4 text-xs font-bold flex items-center justify-center gap-1.5"
              onClick={handleDownload}
              disabled={isExporting}
            >
              <Download size={15} />
              <span>Download PDF</span>
            </NeuButton>

            <NeuButton
              variant="neutral"
              radius="md"
              className="py-3 px-4 text-xs font-bold flex items-center justify-center gap-1.5"
              onClick={handleShare}
              disabled={isExporting}
            >
              <Share2 size={15} />
              <span>Share</span>
            </NeuButton>
          </div>

          {/* WhatsApp button — full width */}
          <NeuButton
            variant="neutral"
            radius="md"
            className="w-full py-3 px-4 text-xs font-bold flex items-center justify-center gap-2"
            style={{
              backgroundColor: 'var(--surface-base)',
              color: '#25D366',
              boxShadow: 'var(--shadow-raised)',
            }}
            onClick={handleShareWhatsApp}
            disabled={isExporting}
          >
            <MessageCircle size={16} />
            <span>Share via WhatsApp</span>
          </NeuButton>
        </div>
      </div>
    </div>
  );
};
