import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: 'co.iswi.app',
  appName: 'Iswi-Linc',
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
