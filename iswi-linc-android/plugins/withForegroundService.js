const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withForegroundService(config) {
  return withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;

    // FOREGROUND_SERVICE_DATA_SYNC required for Android 14+
    if (!manifest['uses-permission']) manifest['uses-permission'] = [];
    const perms = manifest['uses-permission'];
    const needed = 'android.permission.FOREGROUND_SERVICE_DATA_SYNC';
    if (!perms.some(p => p.$?.['android:name'] === needed)) {
      perms.push({ $: { 'android:name': needed } });
    }

    // Declare the VIForegroundService in the application
    const app = manifest.application[0];
    if (!app.service) app.service = [];
    const svcName = 'com.voximplant.foregroundservice.VIForegroundService';
    if (!app.service.some(s => s.$?.['android:name'] === svcName)) {
      app.service.push({
        $: {
          'android:name':                svcName,
          'android:enabled':             'true',
          'android:exported':            'false',
          'android:foregroundServiceType': 'dataSync',
        },
      });
    }

    return config;
  });
};
