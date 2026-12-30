import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yevhenii.gh',
  appName: 'Мой помощник',
  webDir: 'www',
  plugins: {
    CapacitorHttp: { enabled: true }
  }
};

export default config;
