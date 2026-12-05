import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mybudget.fcfa',
  appName: 'MyBudget',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0F3D91',
    allowMixedContent: false,
  },
};

export default config;
