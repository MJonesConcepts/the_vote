import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: 'co.iswi_linc.app',
  appName: 'Iswi-Linc',
  webDir: 'capacitor-web',
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: serverUrl.startsWith('http://'),
        errorPath: 'error.html',
      }
    : undefined,
};

export default config;
