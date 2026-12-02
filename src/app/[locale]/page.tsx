import HomeClient from '@/components/HomeClient';
import type { Metadata } from 'next';
import type { Locale } from '@/types';
import { homeHeading, homeMetadata } from '@/lib/seo';

type Props = {
  params: Promise<{ locale: Locale }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return homeMetadata(locale);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  return (
    <>
      <h1 className="sr-only">{homeHeading(locale)}</h1>
      <HomeClient />
    </>
  );
}
