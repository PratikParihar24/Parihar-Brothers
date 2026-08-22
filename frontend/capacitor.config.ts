import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pariharbrothers.app',
  appName: 'Parihar Brothers',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true, // Allows HTTP communication during local LAN development (e.g. 192.168.x.x)
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#E8ECEF',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
