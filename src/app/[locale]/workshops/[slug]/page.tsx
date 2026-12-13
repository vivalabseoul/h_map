import React from 'react';
import { notFound } from 'next/navigation';
import { getCoursesByWorkshop, getWorkshopBySlug } from '@/lib/database';
import { craftKeyOf, craftLabel, landingHeading, landingPathFor } from '@/lib/landing';
import { permanentRedirect } from 'next/navigation';
import { isHiddenWorkshop } from '@/lib/serverWorkshop';
import HiddenWorkshopLoader from '@/components/HiddenWorkshopLoader';
import type { Metadata } from 'next';
import type { Locale } from '@/types';
import WorkshopDetailClient from '@/components/WorkshopDetailClient';
import {
  SITE_URL,
  buildSeoTitle,
  buildPageMetadata,
  generateLocalBusinessSchema,
  generateCourseSchemas,
  generateBreadcrumbSchema,
  regionNameFor,
  workshopDescription,
  privateWorkshopMetadata,
} from '@/lib/seo';

type Props = {
  params: Promise<{ locale: Locale; slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const workshop = await getWorkshopBySlug(slug);

  if (!workshop) {
    // A hidden (private) workshop must not be indexed or described
    if (await isHiddenWorkshop(slug)) return privateWorkshopMetadata(locale);
    return { title: 'Workshop Not Found' };
  }

  const name = workshop.name[locale] || workshop.name.en || workshop.name.ko || 'Workshop';
  const city = regionNameFor(workshop.address, locale);
  // One studio, one address: the slug (or the id when there is no slug yet), whichever the visitor typed
  const canonicalSlug = workshop.slug || workshop.id;

  const title = buildSeoTitle({
    name,
    city,
    type: 'workshop',
    locale,
  });

  const description = workshopDescription(
    name,
    city,
    workshop.description[locale] || workshop.description.en || workshop.description.ko || '',
    locale,
  );

  const image = workshop.images?.[0] || `${SITE_URL}/og-image.png`;

  return buildPageMetadata({
    title,
    description,
    pathname: `/workshops/${canonicalSlug}`,
    image,
    locale,
    type: 'website',
    keywords: [
      name,
      workshop.category || 'Craft',
      city,
      'One-day Class',
      'Workshop Experience',
    ],
  });
}

export default async function WorkshopPage({ params }: Props) {
  const { locale, slug } = await params;
  const workshop = await getWorkshopBySlug(slug);

  if (!workshop) {
    // Exists but hidden from anonymous readers (private/unapproved): let the browser try with the visitor's session
    if (await isHiddenWorkshop(slug)) return <HiddenWorkshopLoader slug={slug} />;
    notFound();
  }

  // Every studio has one address: a visit by id (or by an old slug) is sent to it permanently
  const canonicalSlug = workshop.slug || workshop.id;
  if (slug !== canonicalSlug) permanentRedirect(`/${locale}/workshops/${canonicalSlug}`);

  const name = workshop.name[locale] || workshop.name.en || workshop.name.ko || 'Workshop';
  const city = regionNameFor(workshop.address, locale);

  const landingPath = landingPathFor(workshop);

  // 1. LocalBusiness / EducationalOrganization Schema
  const localBusinessSchema = generateLocalBusinessSchema(workshop, locale);

  // 1b. One Course per public open class (with offers only when the class has a real price)
  const courseSchemas = generateCourseSchemas(workshop, await getCoursesByWorkshop(workshop.id).catch(() => []), locale);

  // 2. BreadcrumbList Schema
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: `${SITE_URL}/${locale}` },
    ...(landingPath
      ? [{ name: landingHeading(city, craftLabel(craftKeyOf(workshop.category), locale), locale, landingPath?.split('/').pop()), url: `${SITE_URL}/${locale}${landingPath}` }]
      : []),
    { name, url: `${SITE_URL}/${locale}/workshops/${canonicalSlug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
      />
      {courseSchemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      ))}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <WorkshopDetailClient workshop={workshop} />
    </>
  );
}
