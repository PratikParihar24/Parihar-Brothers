import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { type DbBill, type DbBillItem } from '../db/schema';
import { sanitizeFilename, formatReceiptText } from './billingService';
import {
  isNativePlatform,
  writeNativeFile,
  shareNativeContent,
} from './nativeService';

export interface ShareResult {
  success: boolean;
  method: 'native-file-share' | 'web-share-file' | 'web-share-text' | 'whatsapp-link' | 'downloaded';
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
 * Downloads or saves a generated PDF of the receipt.
 * Supports both Native Android device storage and standard Web browser download.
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

  if (isNativePlatform()) {
    const pdfBase64 = pdf.output('datauristring');
    const written = await writeNativeFile(filename, pdfBase64);
    if (written?.uri) {
      // Trigger native share sheet with the saved PDF
      await shareNativeContent({
        title: `Parihar Brothers Bill #${shortId}`,
        fileUri: written.uri,
        dialogTitle: 'Open / Save Receipt PDF',
      });
      return filename;
    }
  }

  // Browser fallback
  pdf.save(filename);
  return filename;
};

/**
 * Progressively shares receipt:
 * 1. Native Capacitor Share (Android native share sheet -> WhatsApp, Drive, Bluetooth, etc.)
 * 2. Web Share API with File (Browser)
 * 3. Web Share API with Text
 * 4. WhatsApp Direct URL fallback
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

  // 1. If running natively in Android/iOS, use Capacitor native file & share sheet
  if (isNativePlatform() && element) {
    try {
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#FAFAF7',
        logging: false,
      });

      const base64Data = canvas.toDataURL('image/png');
      const written = await writeNativeFile(filename, base64Data);

      if (written?.uri) {
        const shared = await shareNativeContent({
          title: `Parihar Brothers Bill #${shortId}`,
          text: receiptText,
          fileUri: written.uri,
          dialogTitle: 'Share Bill via WhatsApp or App',
        });
        if (shared) {
          return { success: true, method: 'native-file-share' };
        }
      }
    } catch (nativeErr) {
      console.warn('Native file share failed, proceeding to fallback:', nativeErr);
    }
  }

  // 2. Try file-based sharing if element is available and supported by browser Web Share
  if (element && typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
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

  // 3. Try standard Web Share text
  if (typeof navigator !== 'undefined' && navigator.share) {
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

  // 4. WhatsApp text link fallback
  try {
    const encodedText = encodeURIComponent(receiptText);
    const whatsappUrl = `https://wa.me/?text=${encodedText}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    return { success: true, method: 'whatsapp-link' };
  } catch (err: any) {
    return { success: false, method: 'whatsapp-link', error: err.message };
  }
};

