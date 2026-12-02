import React from 'react';
import { notFound } from 'next/navigation';
import Link from '@/components/LocalizedLink';
import { getWorkshops, getFleaMarkets } from '@/lib/database';
import { formatEventDate } from '@/lib/eventStatus';
import type { Metadata } from 'next';
import type { Locale } from '@/types';
import SubPageLayout from '@/components/SubPageLayout';
import { SITE_URL, buildPageMetadata, generateBreadcrumbSchema } from '@/lib/seo';
import { KOREA_REGIONS } from '@/lib/koreaRegions';
import {
  ALL_CRAFTS,
  CITY_SLUGS,
  LANDING_BADGE,
  craftLabel,
  landingCombos,
  landingDescription,
  landingEvents,
  landingHeading,
  landingIntro,
  landingTitle,
  landingWorkshops,
  parseLanding,
  regionLabel,
  relatedLandings,
} from '@/lib/landing';
import { ratingText } from '@/lib/rating';

type Props = {
  params: Promise<{ locale: Locale; city: string; 'craft-type': string }>;
};

const UI: Record<Locale, {
  studios: string; festivals: string; otherCrafts: (r: string) => string; otherCities: (c: string) => string; otherRegions: string;
  view: string; empty: string; owner: string; ownerLink: string; count: (n: number) => string;
}> = {
  ko: {
    studios: '공방과 원데이클래스',
    festivals: '근처에서 열리는 축제와 마켓',
    otherCrafts: (r) => `${r}의 다른 체험`,
    otherCities: (c) => `다른 지역의 ${c} 공방`,
    otherRegions: '다른 지역에서 찾기',
    view: '공방 상세보기 →',
    empty: '아직 등록된 공방이 없어요. 곧 업데이트됩니다.',
    owner: '이 지역에서 공방을 운영하세요?',
    ownerLink: '공방 등록 문의하기',
    count: (n) => `${n}곳`,
  },
  en: {
    studios: 'Studios and one-day classes',
    festivals: 'Festivals and markets nearby',
    otherCrafts: (r) => `More to try in ${r}`,
    otherCities: (c) => `${c} studios in other regions`,
    otherRegions: 'Other regions',
    view: 'View studio →',
    empty: 'No studios are listed here yet. Check back soon.',
    owner: 'Do you run a studio here?',
    ownerLink: 'Ask to list your studio',
    count: (n) => `${n}`,
  },
  ja: {
    studios: '工房とワンデイクラス',
    festivals: '近くで開催されるお祭りとマーケット',
    otherCrafts: (r) => `${r}のほかの体験`,
    otherCities: (c) => `ほかの地域の${c}工房`,
    otherRegions: 'ほかの地域',
    view: '工房の詳細を見る →',
    empty: 'まだ登録された工房がありません。まもなく更新されます。',
    owner: 'この地域で工房を運営していますか？',
    ownerLink: '工房の登録を相談する',
    count: (n) => `${n}件`,
  },
  zh: {
    studios: '工坊与一日体验课',
    festivals: '附近的庆典与市集',
    otherCrafts: (r) => `${r}的其他体验`,
    otherCities: (c) => `其他地区的${c}工坊`,
    otherRegions: '其他地区',
    view: '查看工坊 →',
    empty: '这里还没有登记的工坊，敬请期待。',
    owner: '您在这个地区经营工坊吗？',
    ownerLink: '咨询工坊登记',
    count: (n) => `${n}家`,
  },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, city, 'craft-type': craftParam } = await params;
  const landing = parseLanding(city, craftParam);
  if (!landing) return { title: 'Not found', robots: { index: false, follow: false } };

  const region = regionLabel(landing.region, locale);
  const craft = craftLabel(landing.craft, locale);
  const count = landingWorkshops(await getWorkshops(), landing.region.key, landing.craft).length;

  const metadata = buildPageMetadata({
    title: landingTitle(region, craft, count, locale, landing.craft),
    description: landingDescription(region, landing.craft, craft, count, locale),
    pathname: `/explore/${landing.citySlug}/${landing.craft}`,
    locale,
    keywords: [`${region} ${craft} 원데이클래스`, `${region} 공방`, `${craft} workshop ${region}`],
  });
  // A page without any studio is not worth showing in search results (it stays reachable for people)
  if (count === 0) metadata.robots = { index: false, follow: true };
  return metadata;
}

export default async function LandingPage({ params }: Props) {
  const { locale, city, 'craft-type': craftParam } = await params;
  const landing = parseLanding(city, craftParam);
  if (!landing) notFound();

  const [allWorkshops, allEvents] = await Promise.all([getWorkshops(), getFleaMarkets()]);
  const studios = landingWorkshops(allWorkshops, landing.region.key, landing.craft);
  const events = landingEvents(allEvents, landing.region.key);
  const related = relatedLandings(landingCombos(allWorkshops), landing);

  const text = UI[locale] || UI.en;
  const region = regionLabel(landing.region, locale);
  const craft = craftLabel(landing.craft, locale);
  const heading = landingHeading(region, craft, locale, landing.craft);
  const pageUrl = `${SITE_URL}/${locale}/explore/${landing.citySlug}/${landing.craft}`;
  const [intro, festivalLine] = landingIntro(region, landing.craft, craft, studios.length, events.length, locale);

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: `${SITE_URL}/${locale}` },
    { name: heading, url: pageUrl },
  ]);
  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: heading,
    url: pageUrl,
    itemListElement: studios.slice(0, 20).map((w, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE_URL}/${locale}/workshops/${w.slug || w.id}`,
      name: w.name[locale] || w.name.en || w.name.ko,
    })),
  };

  const sectionTitle: React.CSSProperties = { fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '12px' };
  const chipStyle: React.CSSProperties = { display: 'inline-block', padding: '6px 12px', border: '1px solid var(--color-border)', borderRadius: '999px', fontSize: '0.85rem', color: 'var(--color-text-secondary)', textDecoration: 'none', background: 'var(--color-surface)' };

  return (
    <SubPageLayout title={heading} subtitle={intro} categoryBadge={LANDING_BADGE[locale]} icon="about">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      {studios.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }} />
      )}

      <section style={{ marginBottom: '32px' }}>
        <h2 style={sectionTitle}>{text.studios} <span style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)', fontWeight: 500 }}>{text.count(studios.length)}</span></h2>
        <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.7, marginBottom: '20px' }}>{festivalLine}</p>

        {studios.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', background: 'var(--color-bg-alt)', borderRadius: 'var(--radius-md)' }}>
            <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>{text.empty}</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px' }}>
            {studios.slice(0, 30).map((w) => {
              const name = w.name[locale] || w.name.ko || w.name.en;
              const rating = ratingText(w.rating, w.reviewCount);
              return (
                <article key={w.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: '16px', background: 'var(--color-surface)', display: 'flex', flexDirection: 'column' }}>
                  {w.images?.[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={w.images[0]} alt={name} loading="lazy" style={{ width: '100%', height: '150px', objectFit: 'cover', borderRadius: 'var(--radius-sm)', marginBottom: '12px' }} />
                  )}
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 4px', color: 'var(--color-text-primary)' }}>{name}</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
                    {w.address[locale] || w.address.ko || w.address.en}{rating ? ` · ${rating}` : ''}
                  </div>
                  <p style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', margin: '0 0 12px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {w.description[locale] || w.description.ko || w.description.en}
                  </p>
                  <Link href={`/workshops/${w.slug || w.id}`} style={{ marginTop: 'auto', fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-accent)', textDecoration: 'none' }}>
                    {text.view}
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {events.length > 0 && (
        <section style={{ borderTop: '1px solid var(--color-border)', paddingTop: '24px', marginBottom: '32px' }}>
          <h2 style={sectionTitle}>{text.festivals}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '16px' }}>
            {events.map((m) => (
              <Link key={m.id} href={`/fleamarkets/${m.id}`} style={{ textDecoration: 'none', color: 'inherit', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: '12px', background: 'var(--color-bg-alt)' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 4px', color: 'var(--color-text-primary)' }}>{m.name[locale] || m.name.ko || m.name.en}</h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-accent)', fontWeight: 600 }}>📅 {formatEventDate(m.date, locale)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(related.sameCity.length > 0 || related.sameCraft.length > 0) && (
        <nav style={{ borderTop: '1px solid var(--color-border)', paddingTop: '24px', display: 'grid', gap: '20px' }}>
          {related.sameCity.length > 0 && (
            <div>
              <h2 style={{ ...sectionTitle, fontSize: '1.05rem' }}>{text.otherCrafts(region)}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {related.sameCity.map((c) => (
                  <Link key={c.craft} href={`/explore/${c.citySlug}/${c.craft}`} style={chipStyle}>
                    {craftLabel(c.craft, locale)} · {text.count(c.count)}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {related.sameCraft.length > 0 && (
            <div>
              <h2 style={{ ...sectionTitle, fontSize: '1.05rem' }}>{landing.craft === ALL_CRAFTS ? text.otherRegions : text.otherCities(craft)}</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {related.sameCraft.map((c) => (
                  <Link key={c.citySlug} href={`/explore/${c.citySlug}/${c.craft}`} style={chipStyle}>
                    {regionLabel(landingRegion(c.citySlug) ?? landing.region, locale)} · {text.count(c.count)}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </nav>
      )}

      <p style={{ marginTop: '32px', fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
        {text.owner}{' '}
        <Link href="/contact" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>{text.ownerLink}</Link>
      </p>
    </SubPageLayout>
  );
}

/** The region behind a city word, for the label of a neighbour link. */
function landingRegion(citySlug: string) {
  return KOREA_REGIONS.find((r) => r.key === CITY_SLUGS[citySlug]);
}
