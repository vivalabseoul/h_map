'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { takeReturnPath } from '@/lib/returnPath';

/**
 * Mounted once: brings a visitor who has just signed in back to where they were (Google and the email
 * confirmation link both land on the home page). The login and register pages handle it themselves.
 */
export default function ResumeAfterLogin() {
  const { user } = useAuth();
  const pathname = usePathname();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || /\/(login|register|reset-password)\/?$/.test(pathname)) return;
    const back = takeReturnPath();
    if (back) window.location.assign(back);
  }, [userId, pathname]);

  return null;
}
