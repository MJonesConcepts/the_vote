import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: 'co.za.iswi.app',
  appName: 'Iswi',
  webDir: 'capacitor-web',
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: serverUrl.startsWith('http://'),
        errorPath: 'error.html',
      }
    : undefined,
};

export default config;
