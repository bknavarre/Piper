import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mypiperapp.piper',
  appName: 'Piper',
  webDir: 'dist',
  // Pass 35: Piper's cream background, so there's no white flash between the launch screen and the app.
  backgroundColor: '#FCF8F1',
};

export default config;
