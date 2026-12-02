import HomeClient from '@/components/HomeClient';
import type { Metadata } from 'next';
import type { Locale } from '@/types';
import { homeMetadata } from '@/lib/seo';

type Props = {
  params: Promise<{ locale: Locale }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return homeMetadata(locale);
}

export default function Page() {
  return <HomeClient />;
}
