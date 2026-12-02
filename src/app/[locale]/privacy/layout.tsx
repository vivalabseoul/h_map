import type { Metadata } from 'next';
import type { Locale } from '@/types';
import { staticPageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return staticPageMetadata('privacy', locale);
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
