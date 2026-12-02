import React from 'react';
import { notFound } from 'next/navigation';
import { getFleaMarketById } from '@/lib/database';
import type { Metadata } from 'next';
import type { Locale } from '@/types';
import FleaMarketDetailClient from '@/components/FleaMarketDetailClient';
import {
  SITE_URL,
  buildSeoTitle,
  buildPageMetadata,
  generateEventSchema,
  generateBreadcrumbSchema,
  regionNameFor,
  eventDescription,
} from '@/lib/seo';
import { formatEventDate, isEventVisible } from '@/lib/eventStatus';

type Props = {
  params: Promise<{ locale: Locale; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const market = await getFleaMarketById(id);

  if (!market) {
    return { title: 'Flea Market Not Found' };
  }

  const name = market.name[locale] || market.name.en || market.name.ko || 'Flea Market';
  const city = regionNameFor(market.address, locale);

  const title = buildSeoTitle({
    name,
    city,
    type: 'festival',
    locale,
  });

  const description = eventDescription(
    name,
    city,
    formatEventDate(market.date, locale),
    market.description[locale] || market.description.en || market.description.ko || '',
    locale,
  );

  const image = market.posterUrl || (market.images && market.images[0]) || `${SITE_URL}/og-image.png`;

  const metadata = buildPageMetadata({
    title,
    description,
    pathname: `/fleamarkets/${id}`,
    image,
    locale,
    type: 'website',
    keywords: [
      name,
      'Artisan Flea Market',
      'Festival',
      city,
      'Local Craft Market',
    ],
  });

  // An event that is over (or switched off) should not keep showing up in search results
  if (!isEventVisible(market)) metadata.robots = { index: false, follow: true };
  return metadata;
}

export default async function FleaMarketPage({ params }: Props) {
  const { locale, id } = await params;
  const market = await getFleaMarketById(id);

  if (!market) {
    notFound();
  }

  const name = market.name[locale] || market.name.en || market.name.ko || 'Flea Market';

  // 1. Event Schema
  const eventSchema = generateEventSchema(market, locale);

  // 2. BreadcrumbList Schema
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: `${SITE_URL}/${locale}` },
    { name, url: `${SITE_URL}/${locale}/fleamarkets/${id}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(eventSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <FleaMarketDetailClient market={market} />
    </>
  );
}
