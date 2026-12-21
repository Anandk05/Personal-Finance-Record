import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.anandkumar.personalfinance',
  appName: 'Personal Finance Record',
  webDir: 'dist',
  backgroundColor: '#060b16',
  android: {
    allowMixedContent: false,
  },
};

export default config;
