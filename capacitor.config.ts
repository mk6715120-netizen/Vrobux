import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bloxcraft.mobile',
  appName: 'BloxCraft Mobile',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
