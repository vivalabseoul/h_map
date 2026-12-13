import HomeClient from '@/components/HomeClient';
import HomeDirectory from '@/components/HomeDirectory';
import type { Metadata } from 'next';
import type { Locale } from '@/types';
import { homeHeading, homeMetadata } from '@/lib/seo';
import { todayInKorea } from '@/lib/workshopRequest';

// The studio list under the map is rebuilt at most once an hour
export const revalidate = 3600;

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
      {/* The map box keeps its own positioning context; the folded studio list sits under it and never covers it */}
      <div style={{ flex: '1 1 0', minHeight: '60svh', position: 'relative', display: 'flex', flexDirection: 'column' }}>
        {/* the day's order seed is decided here, once, so the browser never recomputes the date */}
        <HomeClient orderSeed={todayInKorea()} />
      </div>
      <HomeDirectory locale={locale} />
    </>
  );
}
