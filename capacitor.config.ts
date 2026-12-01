import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.artflowmap.app',
  appName: 'ArtFlow Map',
  webDir: 'public',
  server: {
    url: 'https://www.artflowmap.com/',
    cleartext: true
  },
  plugins: {
    PushNotifications: {
      // While the app is open the in-app pop-up shows the news, so the system notification stays quiet then
      presentationOptions: ['badge'],
    },
  },
};

export default config;
