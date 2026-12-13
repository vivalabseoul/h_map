import type { Metadata } from 'next';
import type { Locale, Workshop, FleaMarket, Course } from '@/types';
import { getKoreaRegion } from './koreaRegions';
import { plainText } from './text';

export const SITE_URL = 'https://www.artflowmap.com';

export function buildSeoTitle({
  name: rawName,
  city = 'Seoul',
  type = 'workshop',
  locale = 'en',
}: {
  name: string;
  city?: string;
  type?: 'workshop' | 'festival' | 'course';
  locale?: Locale;
}): string {
  const name = plainText(rawName);
  if (locale === 'ko') {
    const itemTypeLabel = type === 'festival' ? '축제' : '공방';
    return `${name} - ${city} 로컬 ${itemTypeLabel} 체험 & 축제 완벽 동선 | 아트플로우맵`;
  }

  if (locale === 'ja') {
    return `${name} - ${city}クラフト体験＆フェスティバルツアー | ArtFlowMap`;
  }

  if (locale === 'zh') {
    return `${name} - ${city}手作工坊体验与市集游览 | ArtFlowMap`;
  }

  // English default
  const craftLabel = type === 'festival' ? 'Festival' : 'Workshop';
  return `${name} - Local ${craftLabel} & Festival Tour in ${city} | ArtFlowMap`;
}

export function buildHreflangAlternates(pathname: string) {
  // Ensure path starts with /
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  
  // Strip existing locale prefix if any (e.g. /ko/about -> /about)
  const pathWithoutLocale = cleanPath.replace(/^\/(ko|en|ja|zh)(\/|$)/, '$2');
  const formattedPath = pathWithoutLocale.startsWith('/') ? pathWithoutLocale : `/${pathWithoutLocale}`;
  const suffix = formattedPath === '/' ? '' : formattedPath;

  return {
    canonical: `${SITE_URL}/en${suffix}`,
    languages: {
      'ko': `${SITE_URL}/ko${suffix}`,
      'en': `${SITE_URL}/en${suffix}`,
      'ja': `${SITE_URL}/ja${suffix}`,
      'zh': `${SITE_URL}/zh${suffix}`,
      'x-default': `${SITE_URL}/en${suffix}`,
    },
  };
}

export function buildPageMetadata({
  title,
  description,
  pathname,
  image = `${SITE_URL}/og-image.png`,
  locale = 'en',
  type = 'website',
  keywords = [],
}: {
  title: string;
  description: string;
  pathname: string;
  image?: string;
  locale?: Locale;
  type?: 'website' | 'article';
  keywords?: string[];
}): Metadata {
  const alternates = buildHreflangAlternates(pathname);
  const cleanPathname = pathname === '/' || pathname === '' ? '' : pathname.startsWith('/') ? pathname : `/${pathname}`;
  const currentUrl = `${SITE_URL}/${locale}${cleanPathname}`;

  const ogLocaleMap: Record<Locale, string> = {
    ko: 'ko_KR',
    en: 'en_US',
    ja: 'ja_JP',
    zh: 'zh_CN',
  };

  return {
    title,
    description,
    keywords: [
      'ArtFlowMap',
      '아트플로우맵',
      'handmade craft',
      'workshop',
      'flea market',
      'one day class',
      'Seoul travel',
      ...keywords,
    ],
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical: currentUrl,
      languages: alternates.languages,
    },
    openGraph: {
      title,
      description,
      url: currentUrl,
      siteName: 'ArtFlowMap',
      locale: ogLocaleMap[locale] || 'en_US',
      type,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

// -------------------------------------------------------------
// Schema.org JSON-LD Generators
// -------------------------------------------------------------

const INSTAGRAM_RESERVED = new Set(['p', 'reel', 'reels', 'tv', 'explore', 'stories', 'accounts', 'direct']);

/**
 * "@lunant_studio", " lunant_studio ", "instagram.com/lunant_studio/?hl=ko", "https://www.instagram.com/lunant_studio/"
 * -> "lunant_studio". Returns null when no real account name can be read (empty, a post or reel link, odd characters).
 */
export function normalizeInstagramHandle(value: string | null | undefined): string | null {
  let v = (value || '').trim();
  if (!v) return null;
  const noScheme = v.replace(/^https?:\/\//i, '');
  v = noScheme.replace(/^(www\.|m\.)?instagram\.com\//i, '');
  // A link to some other site (or a bare "example.com/me") is not an Instagram account
  if (v === noScheme && (/^https?:\/\//i.test((value || '').trim()) || /[^/]\/[^/]/.test(noScheme))) return null;
  v = v.split(/[?#]/)[0].replace(/^@+/, '');
  const first = v.split('/').filter(Boolean)[0] || '';
  const handle = first.replace(/^@+/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle) || INSTAGRAM_RESERVED.has(handle.toLowerCase())) return null;
  return handle;
}

/** Only facts we hold go in: nothing is guessed (no price range, no default address, no stock image). */
export function generateLocalBusinessSchema(workshop: Workshop, locale: Locale = 'en') {
  const name = plainText(workshop.name[locale] || workshop.name.en || 'Craft Workshop');
  const description = plainText(workshop.description[locale] || workshop.description.en || '');
  const address = plainText(workshop.address[locale] || workshop.address.en || workshop.address.ko || '');
  const slug = workshop.slug || workshop.id;
  const pageUrl = `${SITE_URL}/${locale}/workshops/${slug}`;
  const images = (workshop.images || []).filter(Boolean);
  const instagram = normalizeInstagramHandle(workshop.snsLinks?.instagram);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': ['LocalBusiness', 'EducationalOrganization'],
    name,
    url: pageUrl,
  };
  if (description) schema.description = description;
  if (images.length > 0) schema.image = images;
  if (workshop.phone) schema.telephone = workshop.phone;
  if (workshop.email) schema.email = workshop.email;
  if (address) {
    schema.address = {
      '@type': 'PostalAddress',
      streetAddress: address,
      // the platform lists Korean studios; for any other region the country is simply left out
      ...(workshop.region === 'korea' ? { addressCountry: 'KR' } : {}),
    };
  }
  if (Number.isFinite(workshop.lat) && Number.isFinite(workshop.lng) && (workshop.lat !== 0 || workshop.lng !== 0)) {
    schema.geo = { '@type': 'GeoCoordinates', latitude: workshop.lat, longitude: workshop.lng };
  }
  if (instagram) schema.sameAs = [`https://www.instagram.com/${instagram}`];

  if (workshop.rating && workshop.reviewCount && workshop.reviewCount > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: workshop.rating,
      reviewCount: workshop.reviewCount,
    };
  }

  return schema;
}

/**
 * One Course per public, open class of the studio. A class without a real price (priceKrw) gets no offers.
 * A studio without public classes gives an empty list.
 */
export function generateCourseSchemas(workshop: Workshop, courses: Course[], locale: Locale = 'en') {
  const slug = workshop.slug || workshop.id;
  const pageUrl = `${SITE_URL}/${locale}/workshops/${slug}`;
  const provider = { '@type': 'Organization', name: plainText(workshop.name[locale] || workshop.name.en || ''), url: pageUrl };

  return courses
    .filter((c) => !c.isPrivate && c.status === 'open')
    .map((c) => {
      const name = plainText(c.title?.[locale] || c.title?.en || c.title?.ko || '');
      if (!name) return null;
      const desc = c.description?.[locale];
      const raw = typeof desc === 'string' ? desc : desc?.intro;
      const description = plainText(typeof raw === 'string' ? raw : '');

      const course: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Course',
        name,
        provider,
        url: pageUrl,
      };
      if (description) course.description = description;
      if (typeof c.priceKrw === 'number' && Number.isFinite(c.priceKrw) && c.priceKrw > 0) {
        course.offers = {
          '@type': 'Offer',
          price: c.priceKrw,
          priceCurrency: 'KRW',
          url: pageUrl,
        };
      }
      return course;
    })
    .filter((c): c is Record<string, unknown> => c !== null);
}

export function generateEventSchema(market: FleaMarket, locale: Locale = 'en') {
  const name = plainText(market.name[locale] || market.name.en || 'Artisan Flea Market');
  const description = plainText(market.description[locale] || market.description.en || '');
  const address = market.address[locale] || market.address.en || 'Seoul, Korea';
  const pageUrl = `${SITE_URL}/${locale}/fleamarkets/${market.id}`;
  const images = market.posterUrl ? [market.posterUrl] : (market.images && market.images.length > 0 ? market.images : [`${SITE_URL}/og-image.png`]);

  // Parse or set fallback dates
  let eventDate = new Date().toISOString();
  if (market.date) {
    const match = market.date.match(/(\d{4})[-.](\d{2})[-.](\d{2})/);
    if (match) {
      const parsedDate = new Date(`${match[1]}-${match[2]}-${match[3]}`);
      if (!isNaN(parsedDate.getTime())) {
        eventDate = parsedDate.toISOString();
      }
    }
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name,
    description,
    url: pageUrl,
    image: images,
    startDate: eventDate,
    endDate: eventDate,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: name,
      address: {
        '@type': 'PostalAddress',
        streetAddress: address,
        addressCountry: 'KR',
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: market.lat,
        longitude: market.lng,
      },
    },
    organizer: {
      '@type': 'Organization',
      name: market.creatorName || 'ArtFlowMap',
      url: SITE_URL,
    },
  };
}

export function generateBreadcrumbSchema(
  items: { name: string; url: string }[]
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

// -------------------------------------------------------------
// Pages without their own data: home and the static pages
// -------------------------------------------------------------
type LocaleText = Record<Locale, string>;

const HOME: { title: LocaleText; description: LocaleText; keywords: Record<Locale, string[]> } = {
  title: {
    ko: '아트플로우맵 - 공방 원데이클래스 예약과 주변 축제 안내',
    en: 'ArtFlowMap - Book Korean craft workshops and find festivals nearby',
    ja: 'ArtFlowMap - 韓国の工房体験予約と周辺のお祭り案内',
    zh: 'ArtFlowMap - 韩国手作工坊预约与周边庆典指南',
  },
  description: {
    ko: '도자기, 가죽, 향수, 캔들 공방의 원데이클래스를 지도에서 찾아 예약하고, 근처에서 열리는 축제와 플리마켓까지 한 번에 둘러보세요.',
    en: 'Find and book one-day classes at pottery, leather, perfume and candle studios on a map, and explore the festivals and flea markets happening nearby.',
    ja: '陶芸・レザー・香水・キャンドル工房のワンデイクラスを地図で探して予約し、近くのお祭りやフリーマーケットも一緒に巡れます。',
    zh: '在地图上查找并预约陶艺、皮革、香水、蜡烛工坊的一日体验课，并顺路逛逛附近的庆典与市集。',
  },
  keywords: {
    ko: ['공방 원데이클래스', '한국 공방', '도자기 공방', '가죽 공방', '서울 공방', '지역 축제', '플리마켓'],
    en: ['Korean craft workshop', 'one-day class Korea', 'Seoul workshop', 'Korean festival', 'flea market Korea'],
    ja: ['韓国 工房 体験', 'ワンデイクラス 韓国', 'ソウル 工房', '韓国 お祭り'],
    zh: ['韩国 手作工坊', '一日体验课 韩国', '首尔 工坊', '韩国 庆典'],
  },
};

export function homeMetadata(locale: Locale): Metadata {
  return buildPageMetadata({
    title: HOME.title[locale],
    description: HOME.description[locale],
    pathname: '/',
    locale,
    keywords: HOME.keywords[locale],
  });
}

export type StaticPageKey = 'about' | 'faq' | 'contact' | 'notices' | 'privacy' | 'terms' | 'sitemap';
export type PrivatePageKey = 'login' | 'register' | 'find-account' | 'reset-password';

const STATIC_PAGES: Record<StaticPageKey, { title: LocaleText; description: LocaleText }> = {
  about: {
    title: {
      ko: '서비스 소개 | 아트플로우맵',
      en: 'About ArtFlowMap | Craft workshops and local festivals on one map',
      ja: 'サービス紹介 | ArtFlowMap',
      zh: '服务介绍 | ArtFlowMap',
    },
    description: {
      ko: '공방 원데이클래스 예약과 주변 축제 안내를 한 지도에서. 지역 소상공인과 지역 축제를 잇는 아트플로우맵을 소개합니다.',
      en: 'Book craft workshops and discover nearby festivals on one map. Learn how ArtFlowMap connects local small businesses with local festivals.',
      ja: '工房体験の予約と周辺のお祭り案内をひとつの地図で。地域の小規模事業者と地域のお祭りをつなぐ ArtFlowMap をご紹介します。',
      zh: '在一张地图上预约工坊体验并发现周边庆典。了解 ArtFlowMap 如何连接本地小商家与地方庆典。',
    },
  },
  faq: {
    title: {
      ko: '자주 묻는 질문 | 아트플로우맵',
      en: 'FAQ | ArtFlowMap',
      ja: 'よくある質問 | ArtFlowMap',
      zh: '常见问题 | ArtFlowMap',
    },
    description: {
      ko: '공방 클래스 예약, 취소, 회원가입, 공방 등록 방법 등 아트플로우맵 이용에 대한 자주 묻는 질문과 답변입니다.',
      en: 'Answers to common questions about booking classes, cancelling, signing up and listing your studio on ArtFlowMap.',
      ja: 'クラスの予約・キャンセル、会員登録、工房の登録方法など、ArtFlowMap のご利用に関するよくある質問です。',
      zh: '关于预约与取消课程、注册账号、登记工坊等 ArtFlowMap 使用方法的常见问题解答。',
    },
  },
  contact: {
    title: {
      ko: '문의하기 | 아트플로우맵',
      en: 'Contact us | ArtFlowMap',
      ja: 'お問い合わせ | ArtFlowMap',
      zh: '联系我们 | ArtFlowMap',
    },
    description: {
      ko: '서비스 이용, 공방 등록, 제휴·광고 문의는 아트플로우맵 문의하기에서 남겨 주세요.',
      en: 'Questions about the service, listing a studio, partnerships or advertising? Get in touch with the ArtFlowMap team.',
      ja: 'サービスのご利用、工房の登録、提携・広告に関するお問い合わせはこちらから。',
      zh: '关于服务使用、工坊登记、合作与广告的咨询，请通过此页面联系 ArtFlowMap。',
    },
  },
  notices: {
    title: {
      ko: '공지사항 | 아트플로우맵',
      en: 'Announcements | ArtFlowMap',
      ja: 'お知らせ | ArtFlowMap',
      zh: '公告 | ArtFlowMap',
    },
    description: {
      ko: '아트플로우맵의 새 소식, 서비스 점검, 업데이트 안내를 확인하세요.',
      en: 'News, maintenance notices and updates from ArtFlowMap.',
      ja: 'ArtFlowMap の最新情報、メンテナンス、アップデートのお知らせ。',
      zh: 'ArtFlowMap 的最新消息、维护通知与更新公告。',
    },
  },
  privacy: {
    title: {
      ko: '개인정보 처리방침 | 아트플로우맵',
      en: 'Privacy Policy | ArtFlowMap',
      ja: 'プライバシーポリシー | ArtFlowMap',
      zh: '隐私政策 | ArtFlowMap',
    },
    description: {
      ko: '아트플로우맵이 수집하는 개인정보 항목, 이용 목적, 보유 기간과 이용자의 권리를 안내합니다.',
      en: 'What personal data ArtFlowMap collects, why, how long it is kept and your rights.',
      ja: 'ArtFlowMap が収集する個人情報の項目、利用目的、保有期間、利用者の権利についてご案内します。',
      zh: '说明 ArtFlowMap 收集的个人信息项目、使用目的、保存期限以及用户的权利。',
    },
  },
  terms: {
    title: {
      ko: '이용약관 | 아트플로우맵',
      en: 'Terms of Service | ArtFlowMap',
      ja: '利用規約 | ArtFlowMap',
      zh: '服务条款 | ArtFlowMap',
    },
    description: {
      ko: '아트플로우맵 서비스 이용 조건, 회원의 권리와 의무, 예약과 취소에 관한 약관입니다.',
      en: 'The terms for using ArtFlowMap: member rights and duties, bookings and cancellations.',
      ja: 'ArtFlowMap のご利用条件、会員の権利と義務、予約とキャンセルに関する規約です。',
      zh: 'ArtFlowMap 的使用条件、会员的权利与义务、预约与取消条款。',
    },
  },
  sitemap: {
    title: {
      ko: '사이트맵 | 아트플로우맵',
      en: 'Site map | ArtFlowMap',
      ja: 'サイトマップ | ArtFlowMap',
      zh: '网站地图 | ArtFlowMap',
    },
    description: {
      ko: '아트플로우맵의 주요 페이지를 한눈에 찾아보세요.',
      en: 'Find all the main pages of ArtFlowMap at a glance.',
      ja: 'ArtFlowMap の主なページを一覧でご覧いただけます。',
      zh: '一览 ArtFlowMap 的主要页面。',
    },
  },
};

const PRIVATE_PAGE_TITLE: Record<PrivatePageKey, LocaleText> = {
  login: { ko: '로그인 | 아트플로우맵', en: 'Sign in | ArtFlowMap', ja: 'ログイン | ArtFlowMap', zh: '登录 | ArtFlowMap' },
  register: { ko: '회원가입 | 아트플로우맵', en: 'Create account | ArtFlowMap', ja: '会員登録 | ArtFlowMap', zh: '注册 | ArtFlowMap' },
  'find-account': { ko: '계정 찾기 | 아트플로우맵', en: 'Find account | ArtFlowMap', ja: 'アカウント検索 | ArtFlowMap', zh: '找回账号 | ArtFlowMap' },
  'reset-password': { ko: '비밀번호 재설정 | 아트플로우맵', en: 'Reset password | ArtFlowMap', ja: 'パスワード再設定 | ArtFlowMap', zh: '重置密码 | ArtFlowMap' },
};

/** Indexable static page: its own title, description, self-canonical and the four-language hreflang set. */
export function staticPageMetadata(key: StaticPageKey, locale: Locale): Metadata {
  const page = STATIC_PAGES[key];
  return buildPageMetadata({
    title: page.title[locale],
    description: page.description[locale],
    pathname: `/${key}`,
    locale,
  });
}

/** Account pages: useful for people, useless in search results. */
export function privatePageMetadata(key: PrivatePageKey, locale: Locale): Metadata {
  return {
    title: PRIVATE_PAGE_TITLE[key][locale],
    robots: { index: false, follow: false },
  };
}

// -------------------------------------------------------------
// Detail pages: where it is, and a description in the visitor's language
// -------------------------------------------------------------
const KOREA: LocaleText = { ko: '한국', en: 'Korea', ja: '韓国', zh: '韩国' };

/** "서울" / "Seoul" / "ソウル" / "首尔" from the address; "Korea" in that language when the address says nothing. */
export function regionNameFor(address: Partial<Record<Locale, string>> | string | null | undefined, locale: Locale): string {
  const region = getKoreaRegion(address);
  return region ? region.label[locale] || region.label.ko : KOREA[locale];
}

const clip = (text: string, max = 150) => (text.length > max ? `${text.slice(0, max - 3)}...` : text);

export function workshopDescription(rawName: string, region: string, rawIntro: string, locale: Locale): string {
  const name = plainText(rawName);
  const about = clip(plainText(rawIntro));
  switch (locale) {
    case 'ko':
      return `${region} 공방 ${name}의 원데이클래스를 확인하고 바로 예약하세요. 근처에서 열리는 축제 정보도 함께 안내해요. ${about}`.trim();
    case 'ja':
      return `${region}の工房「${name}」のワンデイクラスを確認して予約できます。近くのお祭り情報もご案内。${about}`.trim();
    case 'zh':
      return `查看并预约${region}工坊「${name}」的一日体验课，还能看到附近的庆典信息。${about}`.trim();
    default:
      return `See and book one-day classes at ${name} in ${region}, with festivals happening nearby. ${about}`.trim();
  }
}

export function eventDescription(rawName: string, region: string, date: string, rawIntro: string, locale: Locale): string {
  const name = plainText(rawName);
  const about = clip(plainText(rawIntro));
  const when = date ? ` ${date}` : '';
  switch (locale) {
    case 'ko':
      return `${region} ${name}${when} 일정, 장소, 입장 정보와 근처 공방 클래스를 한 번에 확인하세요. ${about}`.trim();
    case 'ja':
      return `${region}「${name}」${when}の日程・場所・入場情報と、近くの工房クラスをまとめて確認。${about}`.trim();
    case 'zh':
      return `一次查看${region}「${name}」${when}的日程、地点、入场信息以及附近的工坊课程。${about}`.trim();
    default:
      return `Dates, place and entry details for ${name} in ${region}${when}, plus workshop classes nearby. ${about}`.trim();
  }
}

const PRIVATE_STUDIO_TITLE: LocaleText = {
  ko: '비공개 공방 | 아트플로우맵',
  en: 'Private studio | ArtFlowMap',
  ja: '非公開の工房 | ArtFlowMap',
  zh: '未公开的工坊 | ArtFlowMap',
};

/** A studio that is not public: no description, not indexed. (To list it in search results, make the studio public.) */
export function privateWorkshopMetadata(locale: Locale): Metadata {
  return { title: PRIVATE_STUDIO_TITLE[locale] || PRIVATE_STUDIO_TITLE.en, robots: { index: false, follow: false } };
}

/** The one heading of the home page. It is hidden from the eye (the map is the page) but present for search engines and screen readers. */
export function homeHeading(locale: Locale): string {
  return HOME.title[locale];
}
