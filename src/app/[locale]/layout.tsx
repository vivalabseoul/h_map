import type { Metadata } from 'next';
import { Playfair_Display } from 'next/font/google';
import '../globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { FilterProvider } from '@/context/FilterContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import NoticePopup from '@/components/NoticePopup';
import MobileBackHandler from '@/components/MobileBackHandler';
import PushRegistrar from '@/components/PushRegistrar';
import ScrollToTop from '@/components/ScrollToTop';
import PageViewTracker from '@/components/PageViewTracker';

const playfair = Playfair_Display({ 
  subsets: ['latin'],
  variable: '--font-playfair',
  weight: ['600', '700'],
  style: ['normal', 'italic']
});

export const metadata: Metadata = {
  metadataBase: new URL('https://www.artflowmap.com'),
  title: 'ArtFlowMap — Discover Local Craft Workshops & Artisan Markets',
  description:
    'A visual-first, location-based platform helping travelers discover local handmade craft workshops worldwide. Pottery, leather, perfume, candle, textile, jewelry classes & artisan flea markets.',
  keywords: 'art flow map, ArtFlowMap, handmade, workshop, craft, pottery, leather, perfume, map, travel, Seoul, Korea, 원데이클래스, 공방, 이색데이트, 서울 공방, 로컬 축제',
  openGraph: {
    title: 'ArtFlowMap — Discover Local Craft Workshops & Artisan Markets',
    description: 'Find the perfect handmade craft workshop and artisan festival for your trip. Explore pottery, leather crafting, perfume making and more on our interactive map.',
    url: 'https://www.artflowmap.com',
    siteName: 'ArtFlowMap',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'ArtFlowMap - Discover Local Craft Workshops',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ArtFlowMap — Discover Local Craft Workshops & Artisan Markets',
    description: 'Find the perfect handmade craft workshop and artisan festival for your trip.',
    images: ['/og-image.png'],
  },
  alternates: {
    canonical: 'https://www.artflowmap.com',
    languages: {
      'ko': 'https://www.artflowmap.com/ko',
      'en': 'https://www.artflowmap.com/en',
      'ja': 'https://www.artflowmap.com/ja',
      'zh': 'https://www.artflowmap.com/zh',
      'x-default': 'https://www.artflowmap.com/en',
    },
  },
  robots: {
    index: true,
    follow: true,
  }
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Art flow map',
  url: 'https://www.artflowmap.com/',
  description: 'A visual-first, location-based platform helping tourists discover local handmade craft workshops worldwide.',
  potentialAction: {
    '@type': 'SearchAction',
    target: 'https://www.artflowmap.com/?q={search_term_string}',
    'query-input': 'required name=search_term_string'
  }
};

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  return (
    <html lang={locale} className={playfair.variable} data-scroll-behavior="smooth">
      <head>
        {/* Web fonts: <link> instead of CSS @import so the preload scanner
            can discover and fetch them in parallel with globals.css */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Nanum+Gothic:wght@400;700;800&family=Noto+Sans+KR:wght@400;500;700&display=swap"
        />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
        />
        {/* Google tag (gtag.js) */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-EF65WVBN5E" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());

  gtag('config', 'G-EF65WVBN5E');
            `
          }}
        />
        {/* Google Tag Manager */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-N8GV9QL5');`
          }}
        />
        {/* End Google Tag Manager */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body>
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-N8GV9QL5"
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
        {/* End Google Tag Manager (noscript) */}
        <ScrollToTop />
        <AuthProvider>
          <LanguageProvider>
            <FilterProvider>
              <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
                <Header />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' }}>
                  {children}
                </div>
                <Footer />
                <NoticePopup />
                <MobileBackHandler />
                <PushRegistrar />
                <PageViewTracker />
              </div>
            </FilterProvider>
          </LanguageProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
