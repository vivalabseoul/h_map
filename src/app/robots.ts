import { MetadataRoute } from 'next';

// Every public page lives under a language prefix (/ko, /en, /ja, /zh), so the private areas must be blocked
// with a wildcard for that prefix. (The old rules blocked "/admin/" at the root, which matches nothing.)
const PRIVATE_PATHS = [
  '/*/admin/',
  '/*/my/',
  '/*/instructor/',
  '/*/market_coordinator/',
  '/*/login',
  '/*/register',
  '/*/find-account',
  '/*/reset-password',
  '/api/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: 'https://www.artflowmap.com/sitemap.xml',
    host: 'https://www.artflowmap.com',
  };
}
