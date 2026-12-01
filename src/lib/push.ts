// ==========================================
// App push notifications on the phone (Android app only; on the website everything here does nothing).
//  - asks for permission, creates the notification channel, registers with Firebase,
//    and hands the phone's address to the database (register_device_token)
//  - tapping a push opens the page it points to; a push arriving while the app is open refreshes the bell
// If Firebase is not set up in the build (no google-services.json), registering simply fails quietly.
// ==========================================
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './supabase';
import { safePushPath } from './pushPath';

const TOKEN_KEY = 'afm_push_token';
export const PUSH_CHANNEL_ID = 'booking';
/** Fired on window when a push arrives while the app is open, so the bell can reload at once. */
export const NOTIFICATIONS_REFRESH_EVENT = 'afm:notifications-refresh';

export type PushStatus = 'unsupported' | 'denied' | 'registered' | 'error';

export const isPushSupported = (): boolean => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

let listening = false;

async function saveToken(token: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('register_device_token', { p_token: token, p_platform: 'android' });
  if (error) {
    console.warn('Could not save the push address', error.message);
    return;
  }
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // storage unavailable: the address is saved on the server anyway
  }
}

/** Call once a user is signed in. `onOpen` receives the site path a tapped push points to. */
export async function registerForPush(onOpen: (path: string) => void): Promise<PushStatus> {
  if (!isPushSupported() || !supabase) return 'unsupported';

  try {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale') {
      permission = await PushNotifications.requestPermissions();
    }
    if (permission.receive !== 'granted') return 'denied';

    await PushNotifications.createChannel({
      id: PUSH_CHANNEL_ID,
      name: '예약 알림',
      description: '예약 신청, 승인, 거절, 취소 소식',
      importance: 4,
      visibility: 1,
      vibration: true,
    });

    if (!listening) {
      listening = true;
      await PushNotifications.addListener('registration', (token) => {
        void saveToken(token.value);
      });
      await PushNotifications.addListener('registrationError', (error) => {
        console.warn('Push registration failed', error.error);
      });
      await PushNotifications.addListener('pushNotificationReceived', () => {
        window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
      });
      await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        const data = action.notification.data as { url?: string } | undefined;
        onOpen(safePushPath(data?.url));
      });
    }

    await PushNotifications.register();
    return 'registered';
  } catch (error) {
    console.warn('Push setup failed', error);
    return 'error';
  }
}

/** Before signing out: forget this phone for the account (best effort). */
export async function unregisterPushToken(): Promise<void> {
  if (!isPushSupported() || !supabase) return;
  try {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    await supabase.rpc('unregister_device_token', { p_token: token });
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // never block signing out
  }
}
