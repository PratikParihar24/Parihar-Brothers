import { compressImage } from './imageCompressionService';

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

export interface UploadedPhotoResult {
  url: string;
  isCloud: boolean;
  sizeBytes: number;
}

/**
 * Compresses the image on-device and uploads to Cloudinary if configured
 * and online. Falls back to the compressed base64 Data URL when offline or
 * when Cloudinary env vars are not yet set.
 */
export const uploadKhataPhoto = async (file: File): Promise<UploadedPhotoResult> => {
  const compressed = await compressImage(file, 1024, 0.6);

  if (CLOUD_NAME && UPLOAD_PRESET && navigator.onLine) {
    try {
      const formData = new FormData();
      formData.append('file', compressed.blob, 'bill.jpg');
      formData.append('upload_preset', UPLOAD_PRESET);
      formData.append('folder', 'parihar-brothers/khata');

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
        {
          method: 'POST',
          body: formData,
        }
      );

      if (res.ok) {
        const data = await res.json();
        if (data.secure_url) {
          return {
            url: data.secure_url,
            isCloud: true,
            sizeBytes: compressed.sizeBytes,
          };
        }
      }
    } catch (err) {
      console.warn('Cloudinary upload failed, using local compressed image:', err);
    }
  }

  return {
    url: compressed.dataUrl,
    isCloud: false,
    sizeBytes: compressed.sizeBytes,
  };
};
