/**
 * Native Platform Helper & Device Utilities.
 * Detects whether the app is executing inside a native Android/iOS container (Capacitor) or a browser.
 */

import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';

/**
 * Checks whether the current runtime is a native mobile device (Android / iOS).
 */
export const isNativePlatform = (): boolean => {
  return Capacitor.isNativePlatform();
};

/**
 * Gets the current operating platform: 'android' | 'ios' | 'web'.
 */
export const getPlatform = (): string => {
  return Capacitor.getPlatform();
};

/**
 * Updates the native Android/iOS Status Bar color and icon theme.
 */
export const setNativeStatusBarTheme = async (theme: 'light' | 'dark'): Promise<void> => {
  if (!isNativePlatform()) return;

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    if (theme === 'dark') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#13161A' });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#E8ECEF' });
    }
  } catch (err) {
    console.warn('Native status bar adjustment unavailable:', err);
  }
};

/**
 * Hides the native splash screen if still visible after React hydration.
 */
export const hideNativeSplashScreen = async (): Promise<void> => {
  if (!isNativePlatform()) return;

  try {
    await SplashScreen.hide();
  } catch (err) {
    console.warn('Splash screen hide error:', err);
  }
};

/**
 * Native File Saver: Writes base64 data or blobs to the device cache/documents directory and returns a content URI.
 */
export const writeNativeFile = async (
  filename: string,
  base64Data: string
): Promise<{ uri: string } | null> => {
  if (!isNativePlatform()) return null;

  try {
    // Strip metadata prefix if present (e.g. data:image/png;base64,)
    const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');

    const result = await Filesystem.writeFile({
      path: filename,
      data: cleanBase64,
      directory: Directory.Cache,
    });

    return { uri: result.uri };
  } catch (err) {
    console.error('Failed to write native file:', err);
    return null;
  }
};

/**
 * Native Share Sheet: Invokes native Android ShareSheet with file URI or fallback text.
 */
export const shareNativeContent = async (options: {
  title: string;
  text?: string;
  url?: string;
  fileUri?: string;
  dialogTitle?: string;
}): Promise<boolean> => {
  if (!isNativePlatform()) return false;

  try {
    const canShareResult = await Share.canShare();
    if (!canShareResult.value) return false;

    await Share.share({
      title: options.title,
      text: options.text,
      url: options.fileUri || options.url,
      dialogTitle: options.dialogTitle || 'Share Receipt via...',
    });
    return true;
  } catch (err: any) {
    if (err?.message?.includes('canceled') || err?.message?.includes('cancelled')) {
      return false;
    }
    console.warn('Native share error:', err);
    return false;
  }
};

/**
 * Sets up Android Back Button and App Lifecycle listeners (Resume / Background).
 */
export const initNativeAppListeners = (callbacks: {
  onBackButton?: () => boolean | void; // Return true if handled internally
  onResume?: () => void;
  onPause?: () => void;
}): (() => void) => {
  if (!isNativePlatform()) return () => {};

  let backListener: any = null;
  let stateListener: any = null;

  CapacitorApp.addListener('backButton', (event) => {
    if (callbacks.onBackButton) {
      const handled = callbacks.onBackButton();
      if (handled) return;
    }

    if (event.canGoBack) {
      window.history.back();
    } else {
      CapacitorApp.exitApp();
    }
  }).then((handle) => {
    backListener = handle;
  });

  CapacitorApp.addListener('appStateChange', (state) => {
    if (state.isActive && callbacks.onResume) {
      callbacks.onResume();
    } else if (!state.isActive && callbacks.onPause) {
      callbacks.onPause();
    }
  }).then((handle) => {
    stateListener = handle;
  });

  return () => {
    if (backListener) backListener.remove();
    if (stateListener) stateListener.remove();
  };
};
