import React, { useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import html2canvas from 'html2canvas';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Download, Share2, ArrowLeft, CheckCircle2, MessageCircle, MoreHorizontal } from 'lucide-react';
import { type DbBill, type DbBillItem } from '../db/schema';
import { NeuSurface, NeuButton } from './neu';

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
  const [showShareMenu, setShowShareMenu] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const captureReceiptPng = async (): Promise<{ dataUrl: string; fileName: string }> => {
    if (!receiptRef.current) throw new Error('Receipt not ready');
    const canvas = await html2canvas(receiptRef.current, {
      scale: 3,
      backgroundColor: '#ffffff',
    });
    const safeName = (bill.customer_name || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Parihar_${safeName}_${bill.id.slice(0, 6).toUpperCase()}.png`;
    return { dataUrl: canvas.toDataURL('image/png'), fileName };
  };

  const handleDownload = async () => {
    if (!receiptRef.current) return;
    setIsExporting(true);
    try {
      const { dataUrl, fileName } = await captureReceiptPng();
      if (Capacitor.isNativePlatform()) {
        const base64Data = dataUrl.split(',')[1];
        await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Documents,
        });
        showToast(`Saved to Documents/${fileName}`);
      } else {
        const link = document.createElement('a');
        link.download = fileName;
        link.href = dataUrl;
        link.click();
        showToast(`Downloaded ${fileName}`);
      }
    } catch (err) {
      console.error('Image download error:', err);
      showToast('Failed to download image');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareImage = async () => {
    if (!receiptRef.current) return;
    setIsExporting(true);
    setShowShareMenu(false);
    try {
      const { dataUrl, fileName } = await captureReceiptPng();
      if (Capacitor.isNativePlatform()) {
        const base64Data = dataUrl.split(',')[1];
        const saved = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache,
        });
        await Share.share({
          title: `Parihar Brothers Bill`,
          text: `Bill for ${bill.customer_name || 'Customer'} - ₹${bill.total_amount}`,
          url: saved.uri,
          dialogTitle: 'Share Bill Image',
        });
      } else {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `Parihar Brothers Bill`,
            files: [file],
          });
        } else {
          const link = document.createElement('a');
          link.download = fileName;
          link.href = dataUrl;
          link.click();
          showToast(`Downloaded ${fileName}`);
        }
      }
    } catch (err: any) {
      if (err?.message !== 'Share canceled') {
        console.error('Share error:', err);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = handleShareImage;
  const handleNativeShare = handleShareImage;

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

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--surface-base)] overflow-y-auto p-4 pt-[max(1.5rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1.5rem))] animate-fade-in">
      {/* Toast Feedback on Bottom Center */}
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-60 animate-fade-in pointer-events-none">
          <NeuSurface
            variant="raised-lg"
            radius="full"
            className="px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold text-[var(--accent-success)]"
          >
            <CheckCircle2 size={15} />
            <span>{toastMessage}</span>
          </NeuSurface>
        </div>
      )}

      {/* Top Navbar — cleanly styled with theme-aware neumorphic design */}
      <div className="w-full max-w-sm mx-auto mb-4 flex items-center justify-between px-1">
        <NeuButton
          type="button"
          onClick={onClose}
          radius="full"
          className="flex items-center gap-1.5 text-xs font-bold px-4 py-2 text-[var(--text-hero)] hover:text-[var(--accent-primary)]"
        >
          <ArrowLeft size={14} className="text-[var(--accent-primary)]" />
          <span>Back to Cart</span>
        </NeuButton>

        {/* Action Icons (Download & Share) */}
        <div className="flex items-center gap-2.5 relative">
          <NeuButton
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            radius="full"
            className="w-9 h-9 !p-0 flex items-center justify-center text-[var(--text-hero)] hover:text-[var(--accent-primary)]"
            title="Download PDF"
          >
            <Download size={15} className="text-[var(--accent-primary)]" />
          </NeuButton>

          <NeuButton
            type="button"
            onClick={() => setShowShareMenu((v) => !v)}
            disabled={isExporting}
            radius="full"
            className="w-9 h-9 !p-0 flex items-center justify-center text-[var(--text-hero)] hover:text-[var(--accent-success)]"
            title="Share Options"
          >
            <Share2 size={15} className="text-[var(--accent-success)]" />
          </NeuButton>

          {/* Share Options Popup Menu */}
          {showShareMenu && (
            <>
              <div className="fixed inset-0 z-50" onClick={() => setShowShareMenu(false)} />
              <div className="absolute right-0 top-11 z-50 w-48 rounded-[var(--radius-md)] bg-[var(--surface-base)] shadow-[var(--shadow-raised-lg)] border border-black/10 dark:border-white/10 py-1 animate-scale-up">
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="w-full px-3 py-2.5 text-left text-xs font-bold text-[#25D366] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                >
                  <MessageCircle size={15} />
                  <span>Share via WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                >
                  <MoreHorizontal size={15} />
                  <span>Other Share Options</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Physical Receipt Container */}
      <div className="w-full max-w-sm mx-auto flex-1 flex flex-col justify-center items-center my-auto pb-4">
        {/* Status Pill on top of paper receipt */}
        <div className="mb-2">
          <span
            className={`px-3 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full shadow-sm ${
              isDraftPreview
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
            }`}
          >
            {isDraftPreview ? '✎ DRAFT PREVIEW' : '✓ TAX INVOICE GENERATED'}
          </span>
        </div>

        {/* Physical Paper Receipt Card */}
        <div className="w-full relative shadow-2xl rounded-t-sm rounded-b-md overflow-hidden bg-[#FAFAF7] text-[#1A1A1A]">
          {/* Gold Roller Dispenser Top Graphic */}
          <div className="w-full h-3.5 bg-gradient-to-r from-[#B38728] via-[#FBF5B7] to-[#DAA520] shadow-inner border-b border-[#996515]" />

          {/* Printable Thermal Receipt Surface */}
          <div
            ref={receiptRef}
            className="p-5 sm:p-6 font-mono text-xs leading-relaxed bg-[#FAFAF7] text-[#1A1A1A] select-text"
            style={{
              fontFamily: "'Courier New', Courier, monospace",
            }}
          >
            {/* Store Header */}
            <div className="text-center pb-3 border-b border-dashed border-gray-400">
              <h2 className="text-base font-black tracking-wider uppercase font-sans text-gray-900">
                PARIHAR BROTHERS
              </h2>
              <p className="mt-1.5 text-[11px] font-extrabold tracking-widest uppercase text-gray-800">
                {isDraftPreview ? 'DRAFT RECEIPT' : 'TAX INVOICE'}
              </p>
            </div>

            {/* Meta Details */}
            <div className="py-2.5 text-[11px] space-y-1 border-b border-dashed border-gray-400">
              <div className="flex justify-between">
                <span className="text-gray-600">Bill ID:</span>
                <span className="font-bold">{bill.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Customer:</span>
                <span className="font-bold text-gray-900">{bill.customer_name || 'Unknown Customer'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Date:</span>
                <span>{formattedDate}</span>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="py-2.5 border-b border-dashed border-gray-400">
              <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-gray-300">
                <span>ITEM</span>
                <span>QTY × RATE</span>
                <span>AMOUNT</span>
              </div>

              <div className="space-y-1.5 pt-1.5">
                {items.map((item, idx) => (
                  <div key={item.id || idx} className="flex justify-between items-start text-[11px]">
                    <div className="pr-2 flex-1">
                      <div className="font-semibold text-gray-900">
                        {idx + 1}. {item.product_name}
                      </div>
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

            {/* Totals Section (GST removed as requested) */}
            <div className="py-2.5 space-y-1 border-b border-dashed border-gray-400">
              <div className="flex justify-between text-xs font-bold text-gray-700">
                <span>Subtotal:</span>
                <span>₹{bill.total_amount}</span>
              </div>
              <div className="flex justify-between text-base font-black text-gray-950 pt-1 border-t border-gray-400">
                <span>TOTAL:</span>
                <span>₹{bill.total_amount}</span>
              </div>
            </div>

            {/* Barcode & Greeting (Removed bottom TXN number as requested) */}
            <div className="pt-4 pb-1 text-center">
              <div className="text-[10px] uppercase tracking-widest text-gray-600 mb-1">
                HAVE A NICE DAY!
              </div>
              <div className="font-mono text-xs tracking-tighter text-gray-700 select-none py-0.5">
                ||||| | |||| ||| || |||||| | ||||| |||||
              </div>
            </div>
          </div>

          {/* Jagged Receipt Cut Edge */}
          <div
            className="w-full h-3 bg-[#FAFAF7]"
            style={{
              clipPath:
                'polygon(0% 0%, 5% 100%, 10% 0%, 15% 100%, 20% 0%, 25% 100%, 30% 0%, 35% 100%, 40% 0%, 45% 100%, 50% 0%, 55% 100%, 60% 0%, 65% 100%, 70% 0%, 75% 100%, 80% 0%, 85% 100%, 90% 0%, 95% 100%, 100% 0%)',
            }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};
