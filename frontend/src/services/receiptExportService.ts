import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { type DbBill, type DbBillItem } from '../db/schema';
import { sanitizeFilename, formatReceiptText } from './billingService';

export interface ShareResult {
  success: boolean;
  method: 'web-share-file' | 'web-share-text' | 'whatsapp-link' | 'downloaded';
  error?: string;
}

/**
 * Renders an HTML receipt element into a PNG Blob.
 */
export const captureReceiptAsBlob = async (element: HTMLElement): Promise<Blob | null> => {
  try {
    const canvas = await html2canvas(element, {
      scale: 2, // High resolution for crisp receipt print/display
      useCORS: true,
      backgroundColor: '#FAFAF7', // Warm paper background
      logging: false,
    });

    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    });
  } catch (err) {
    console.error('Failed to capture receipt canvas:', err);
    return null;
  }
};

/**
 * Downloads a generated PDF of the receipt locally.
 */
export const downloadReceiptPdf = async (element: HTMLElement, bill: DbBill): Promise<string> => {
  const safeCustName = sanitizeFilename(bill.customer_name || 'Customer');
  const shortId = bill.id.slice(0, 8);
  const filename = `Parihar_Brothers_${safeCustName}_BILL_${shortId}.pdf`;

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#FAFAF7',
    logging: false,
  });

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 200], // 80mm thermal receipt roll format
  });

  const imgWidth = 80;
  const pageHeight = 200;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, Math.min(imgHeight, pageHeight));
  pdf.save(filename);
  return filename;
};

/**
 * Progressively shares receipt:
 * 1. Web Share API with File (if supported by device/browser)
 * 2. Web Share API with Text
 * 3. WhatsApp Direct URL fallback
 */
export const shareReceipt = async (
  element: HTMLElement | null,
  bill: DbBill,
  items: DbBillItem[]
): Promise<ShareResult> => {
  const receiptText = formatReceiptText(bill, items);
  const safeCustName = sanitizeFilename(bill.customer_name || 'Customer');
  const shortId = bill.id.slice(0, 8);
  const filename = `Parihar_Brothers_${safeCustName}_BILL_${shortId}.png`;

  // 1. Try file-based sharing if element is available and supported
  if (element && navigator.share && navigator.canShare) {
    try {
      const blob = await captureReceiptAsBlob(element);
      if (blob) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `Parihar Brothers Bill #${shortId}`,
            text: receiptText,
            files: [file],
          });
          return { success: true, method: 'web-share-file' };
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { success: false, method: 'web-share-file', error: 'Share cancelled' };
      }
      console.warn('File share failed, falling back to text share:', err);
    }
  }

  // 2. Try standard Web Share text
  if (navigator.share) {
    try {
      await navigator.share({
        title: `Parihar Brothers Bill #${shortId}`,
        text: receiptText,
      });
      return { success: true, method: 'web-share-text' };
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { success: false, method: 'web-share-text', error: 'Share cancelled' };
      }
      console.warn('Text Web Share failed, falling back to WhatsApp link:', err);
    }
  }

  // 3. WhatsApp text link fallback
  try {
    const encodedText = encodeURIComponent(receiptText);
    const whatsappUrl = `https://wa.me/?text=${encodedText}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    return { success: true, method: 'whatsapp-link' };
  } catch (err: any) {
    return { success: false, method: 'whatsapp-link', error: err.message };
  }
};
