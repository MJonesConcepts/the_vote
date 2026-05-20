import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId:   'co.iswi.app',
  appName: 'Iswi',
  // No local web dir — we load the live site directly
  server: {
    url:             'https://home.iswi.co.za',
    cleartext:       false,
    androidScheme:   'https',
  },
  android: {
    backgroundColor: '#0c1410',
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
