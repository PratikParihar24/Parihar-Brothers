import React, { useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { X, Download, Share2, Printer } from 'lucide-react';
import { NeuButton, NeuSurface } from './neu';
import { type DbDailySale, type DbDailyExpense } from '../db/schema';
import { type DailySummary } from '../services/dailyBusinessService';
import { formatCurrency, formatNumberClean } from '../services/billingService';
import { useToast } from '../context/ToastContext';

interface DailySummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string;
  sales: DbDailySale[];
  expenses: DbDailyExpense[];
  summary: DailySummary;
}

export const DailySummaryModal: React.FC<DailySummaryModalProps> = ({
  isOpen,
  onClose,
  date,
  sales,
  expenses,
  summary,
}) => {
  const { showToast } = useToast();
  const slipRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  if (!isOpen) return null;

  const handleDownloadImage = async () => {
    if (!slipRef.current) return;
    setIsExporting(true);
    try {
      const canvas = await html2canvas(slipRef.current, {
        scale: 3,
        backgroundColor: '#ffffff',
      });
      const dataUrl = canvas.toDataURL('image/png');
      const fileName = `Parihar-Daily-${date}.png`;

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
        showToast('Daily summary image downloaded!');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to save image');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShare = async () => {
    if (!slipRef.current) return;
    setIsExporting(true);
    try {
      const canvas = await html2canvas(slipRef.current, {
        scale: 3,
        backgroundColor: '#ffffff',
      });
      const dataUrl = canvas.toDataURL('image/png');
      const fileName = `Parihar-Daily-${date}.png`;

      if (Capacitor.isNativePlatform()) {
        const base64Data = dataUrl.split(',')[1];
        const saved = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache,
        });
        await Share.share({
          title: `Parihar Brothers - ${date}`,
          text: `Daily Sales & Expense Summary (${date})`,
          url: saved.uri,
          dialogTitle: 'Share Daily Summary',
        });
      } else {
        canvas.toBlob(async (blob) => {
          if (!blob) return;
          const file = new File([blob], fileName, { type: 'image/png' });
          if (navigator.share && navigator.canShare?.({ files: [file] })) {
            await navigator.share({
              title: `Parihar Brothers - ${date}`,
              files: [file],
            });
          } else {
            handleDownloadImage();
          }
        }, 'image/png');
      }
    } catch {
      showToast('Share cancelled or unavailable');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pb-28 md:pb-4 bg-black/50 backdrop-blur-xs overflow-y-auto">
      <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-md p-4 my-auto max-h-[82vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Printer size={16} className="text-[var(--accent-primary)]" />
            <h2 className="text-sm font-extrabold text-[var(--text-hero)]">
              Daily Business Slip
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Printable / Exportable Receipt Paper */}
        <div
          ref={slipRef}
          className="bg-white text-slate-900 p-4 rounded-lg border border-slate-200 text-xs font-mono space-y-3"
        >
          <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
            <h3 className="text-sm font-black tracking-wider uppercase">
              PARIHAR BROTHERS
            </h3>
            <p className="text-[11px] text-slate-500">Daily Sales & Expense Summary</p>
            <p className="mt-1.5 text-xs font-black tracking-wider text-slate-900">
              Date: {date}
            </p>
          </div>

          {/* Sales Section */}
          <div>
            <div className="flex justify-between font-bold text-emerald-700 border-b border-slate-200 pb-1 mb-1">
              <span>SALES ({sales.length})</span>
              <span>+₹{formatNumberClean(summary.totalSales)}</span>
            </div>
            {sales.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic">No sales recorded</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {sales.map((s) => (
                  <div
                    key={s.id}
                    className="p-1.5 rounded border border-emerald-200 bg-emerald-50/70 flex flex-col justify-between"
                  >
                    <span className="font-bold text-emerald-700 text-[11px]">
                      +₹{formatNumberClean(parseFloat(s.amount))}
                    </span>
                    <span className="text-[9px] text-slate-600 truncate">
                      {s.customer_name && s.customer_name !== 'Unknown Customer'
                        ? s.customer_name
                        : 'Cash'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Expenses Section (in Red) */}
          <div>
            <div className="flex justify-between font-bold text-red-600 border-b border-slate-200 pb-1 mb-1.5">
              <span>EXPENSES ({expenses.length})</span>
              <span>-₹{formatNumberClean(summary.totalExpenses)}</span>
            </div>
            {expenses.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic">No expenses recorded</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {expenses.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-1.5 rounded border border-red-200 bg-red-50/70 flex flex-col justify-between"
                  >
                    <span className="font-bold text-red-600 text-[11px]">
                      -₹{formatNumberClean(parseFloat(ex.amount))}
                    </span>
                    <span className="text-[9px] text-red-500 truncate">
                      {ex.description || 'Expense'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Final Balances */}
          <div className="border-t-2 border-dashed border-slate-300 pt-2 space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-600">Previous Balance:</span>
              <span className="font-bold">{formatCurrency(summary.previousBalance)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Total Sales:</span>
              <span className="font-bold">+₹{formatNumberClean(summary.totalSales)}</span>
            </div>
            <div className="flex justify-between text-red-600">
              <span>Total Expenses:</span>
              <span className="font-bold">-₹{formatNumberClean(summary.totalExpenses)}</span>
            </div>
            <div className="flex justify-between text-sm font-black border-t border-slate-300 pt-1.5 mt-1">
              <span>CURRENT BALANCE:</span>
              <span>{formatCurrency(summary.currentBalance)}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 mt-3">
          <NeuButton
            variant="neutral"
            radius="md"
            className="flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
            onClick={handleDownloadImage}
            disabled={isExporting}
          >
            <Download size={14} />
            <span>Save Image</span>
          </NeuButton>
          <NeuButton
            variant="primary"
            radius="md"
            className="flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
            onClick={handleShare}
            disabled={isExporting}
          >
            <Share2 size={14} />
            <span>Share</span>
          </NeuButton>
        </div>
      </NeuSurface>
    </div>
  );
};
