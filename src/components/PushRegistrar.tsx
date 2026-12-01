'use client';
import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { registerForPush } from '@/lib/push';
import { localizePath } from '@/lib/pushPath';

/** Mounted once: once someone is signed in, the Android app registers for push. Renders nothing; does nothing on the website. */
export default function PushRegistrar() {
  const { user } = useAuth();
  const { locale } = useLanguage();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    void registerForPush((path) => window.location.assign(localizePath(path, locale)));
  }, [userId, locale]);

  return null;
}
