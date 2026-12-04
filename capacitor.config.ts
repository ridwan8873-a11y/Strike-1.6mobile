import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.prafka.strike16mobile',
  appName: 'Strike 1.6 Mobile',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
