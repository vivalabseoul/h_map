// ==========================================
// Region + craft landing pages: "서울 도자기 원데이클래스", "Pottery workshops in Busan"...
//
//  - /explore/<city>/<craft> exists for every region and craft that is known to the site;
//    the pages that are listed in the sitemap are the ones where at least one studio really is
//  - a studio belongs to a page by its ADDRESS (region) and its category (craft), nothing fuzzy
//  - festivals on a page are those in the same region that are not over
//  - the texts are written per language, so ja/zh visitors do not get English
// ==========================================
import type { FleaMarket, Locale, Workshop } from '@/types';
import { KOREA_REGIONS, getKoreaRegion, type KoreaRegion } from './koreaRegions';
import { getEventStatus, isEventVisible } from './eventStatus';

/** URL word -> region key used by the address matcher. Keep the three old addresses (seoul, busan, jeju) working. */
export const CITY_SLUGS: Record<string, string> = {
  seoul: '서울',
  gyeonggi: '경기',
  incheon: '인천',
  busan: '부산',
  daegu: '대구',
  daejeon: '대전',
  ulsan: '울산',
  sejong: '세종',
  jeju: '제주',
  gangwon: '강원',
  chungbuk: '충북',
  chungnam: '충남',
  jeonbuk: '전북',
  'jeonnam-gwangju': '전남광주',
  gyeongbuk: '경북',
  gyeongnam: '경남',
};

/** The craft word of a page that lists every craft of a region. */
export const ALL_CRAFTS = 'all';

type LocaleText = Record<Locale, string>;

export const CRAFT_LABEL: Record<string, LocaleText> = {
  // used inside sentences such as "서울에서 예약할 수 있는 다양한 공방 12곳" / "12 craft studios"
  [ALL_CRAFTS]: { ko: '다양한', en: 'Craft', ja: '各種', zh: '各类' },
  pottery: { ko: '도자기', en: 'Pottery', ja: '陶芸', zh: '陶艺' },
  leather: { ko: '가죽', en: 'Leather', ja: 'レザー', zh: '皮革' },
  perfume: { ko: '향수', en: 'Perfume', ja: '香水', zh: '香水' },
  candle: { ko: '캔들', en: 'Candle', ja: 'キャンドル', zh: '蜡烛' },
  textile: { ko: '자수·직물', en: 'Textile', ja: 'テキスタイル', zh: '纺织' },
  jewelry: { ko: '주얼리', en: 'Jewelry', ja: 'ジュエリー', zh: '珠宝' },
  cooking: { ko: '쿠킹', en: 'Cooking', ja: '料理', zh: '烹饪' },
  baking: { ko: '베이킹', en: 'Baking', ja: 'ベーキング', zh: '烘焙' },
  'resin-art': { ko: '레진 아트', en: 'Resin art', ja: 'レジンアート', zh: '树脂艺术' },
  glass: { ko: '유리 공예', en: 'Glass craft', ja: 'ガラス工芸', zh: '玻璃工艺' },
  soap: { ko: '비누', en: 'Soap making', ja: '石鹸作り', zh: '手工皂' },
  flower: { ko: '플라워', en: 'Flower', ja: 'フラワー', zh: '花艺' },
  'wood-working': { ko: '목공', en: 'Woodworking', ja: '木工', zh: '木工' },
  calligraphy: { ko: '캘리그라피', en: 'Calligraphy', ja: 'カリグラフィー', zh: '书法' },
  'visual-art': { ko: '미술·드로잉', en: 'Art and drawing', ja: 'アート・ドローイング', zh: '绘画艺术' },
  'toy-crafts': { ko: '장난감 만들기', en: 'Toy making', ja: 'おもちゃ作り', zh: '玩具制作' },
  'k-craft': { ko: 'K-공예', en: 'K-craft', ja: 'K工芸', zh: '韩国传统工艺' },
};

/** The crafts that have a page of their own (the "all" page is separate). */
export const CRAFT_KEYS: string[] = Object.keys(CRAFT_LABEL).filter((k) => k !== ALL_CRAFTS);

/** Category names are typed by hand ("GLASS", "WOOD WORKING", "Resin Art"): this turns them into one key ("glass", "wood-working", "resin-art"). */
export const craftKeyOf = (category: string | null | undefined): string =>
  (category || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** What a class of this craft is like, one sentence per language: the part of a landing page that is unique to the craft. */
const CRAFT_BLURB: Record<string, LocaleText> = {
  [ALL_CRAFTS]: {
    ko: '도자기, 가죽, 향수, 캔들, 유리, 레진 등 다양한 공방의 원데이클래스를 한 번에 비교하고 예약할 수 있어요.',
    en: 'Compare and book one-day classes at pottery, leather, perfume, candle, glass, resin and many other studios in one place.',
    ja: '陶芸・レザー・香水・キャンドル・ガラス・レジンなど、さまざまな工房のワンデイクラスをまとめて比較して予約できます。',
    zh: '可一次比较并预约陶艺、皮革、香水、蜡烛、玻璃、树脂等各类工坊的一日体验课。',
  },
  'resin-art': {
    ko: '레진과 건조 꽃, 안료를 섞어 키링, 트레이, 액세서리를 굳혀 만드는 체험이에요. 색 조합에 따라 완성품이 전부 달라져요.',
    en: 'You mix resin with dried flowers and pigments and cure it into a key ring, tray or accessory. Every colour mix turns out different.',
    ja: 'レジンにドライフラワーや顔料を混ぜ、キーリングやトレイ、アクセサリーを固めて作る体験です。色の組み合わせで仕上がりが変わります。',
    zh: '把树脂与干花、颜料混合，固化成钥匙扣、托盘或饰品。不同的配色会做出独一无二的作品。',
  },
  glass: {
    ko: '유리를 녹이거나 붙여 컵, 접시, 장식품을 만드는 체험이에요. 불을 쓰는 공정까지 강사가 곁에서 도와줘요.',
    en: 'You melt or fuse glass into a cup, plate or ornament, with the instructor beside you for the steps that use fire.',
    ja: 'ガラスを溶かしたり接着したりして、コップやお皿、オーナメントを作る体験です。火を使う工程も講師がそばでサポートします。',
    zh: '通过熔化或熔接玻璃，制作杯子、盘子或摆件。涉及用火的步骤由老师在一旁协助。',
  },
  soap: {
    ko: '천연 재료와 오일을 섞어 나만의 비누를 만드는 체험이에요. 향과 모양을 고르고 숙성해서 가져가요.',
    en: 'You blend natural ingredients and oils into a soap of your own, choosing scent and shape, and take it home to cure.',
    ja: '天然素材とオイルを混ぜて自分だけの石鹸を作る体験です。香りや形を選び、熟成させて持ち帰ります。',
    zh: '用天然原料和精油调制专属手工皂，选择香味和形状，带回家继续熟成。',
  },
  flower: {
    ko: '계절 꽃으로 꽃다발, 센터피스, 드라이플라워 소품을 만드는 체험이에요. 선물용으로도 좋아요.',
    en: 'You arrange seasonal flowers into a bouquet, centrepiece or dried-flower piece. It also makes a lovely gift.',
    ja: '季節の花でブーケやセンターピース、ドライフラワー小物を作る体験です。ギフトにもおすすめです。',
    zh: '用时令鲜花制作花束、桌花或干花小物，也很适合送礼。',
  },
  'wood-working': {
    ko: '나무를 자르고 다듬어 도마, 트레이, 소품을 만드는 체험이에요. 사포질부터 마감까지 직접 해 봐요.',
    en: 'You cut and shape wood into a board, tray or small item yourself, from sanding to finishing.',
    ja: '木を切って削り、まな板やトレイ、小物を作る体験です。やすりがけから仕上げまで自分で行います。',
    zh: '亲手切割、打磨木材，制作砧板、托盘或小物件，从打磨到收尾全程体验。',
  },
  calligraphy: {
    ko: '붓과 펜으로 글씨를 쓰고 엽서, 액자, 이름 작품을 완성하는 체험이에요. 글씨를 잘 못 써도 괜찮아요.',
    en: 'You write with brush and pen and finish a postcard, framed piece or name artwork. No need for good handwriting.',
    ja: '筆やペンで文字を書き、ポストカードや額、名前の作品を仕上げる体験です。字に自信がなくても大丈夫です。',
    zh: '用毛笔和钢笔书写，完成明信片、画框或姓名作品。字写得不好也没关系。',
  },
  'visual-art': {
    ko: '드로잉, 수채화, 아크릴 같은 그림을 그려 보는 체험이에요. 완성한 작품은 바로 가져갈 수 있어요.',
    en: 'You try drawing, watercolour or acrylic painting and take your finished artwork home right away.',
    ja: 'ドローイング、水彩、アクリルなどの絵を描く体験です。完成した作品はその場で持ち帰れます。',
    zh: '体验素描、水彩或丙烯绘画，完成的作品可当场带走。',
  },
  'toy-crafts': {
    ko: '나무, 천, 점토로 장난감과 인형을 만드는 체험이에요. 아이와 함께 참여하기 좋아요.',
    en: 'You make toys and dolls from wood, fabric or clay. A good activity to do with children.',
    ja: '木や布、粘土でおもちゃや人形を作る体験です。お子さまと一緒の参加にも向いています。',
    zh: '用木头、布料或黏土制作玩具和玩偶，适合与孩子一起参加。',
  },
  'k-craft': {
    ko: '매듭, 한지, 자개 같은 한국 전통 공예를 현대적인 소품으로 만들어 보는 체험이에요.',
    en: 'You make small modern items with traditional Korean crafts such as knotting, hanji paper and mother-of-pearl.',
    ja: '組紐、韓紙、螺鈿など韓国の伝統工芸を、現代的な小物として作る体験です。',
    zh: '用编结、韩纸、螺钿等韩国传统工艺，制作富有现代感的小物件。',
  },
  pottery: {
    ko: '흙을 직접 빚어 머그컵, 접시, 화병을 만들어 보는 체험이에요. 물레와 핸드빌딩 중에 고를 수 있고 초보자도 한 번에 완성해요.',
    en: 'You shape clay into a mug, plate or vase yourself, on the wheel or by hand. Beginners finish a piece in a single class.',
    ja: '土をこねてマグカップ・お皿・花瓶を作る体験です。ろくろでも手びねりでも、初心者が一度で完成できます。',
    zh: '亲手捏制马克杯、盘子或花瓶，可选拉坯或手捏，新手一次课就能完成作品。',
  },
  leather: {
    ko: '가죽을 자르고 박음질해 카드지갑, 키링, 파우치를 만드는 체험이에요. 이니셜 각인으로 나만의 물건이 돼요.',
    en: 'You cut and stitch leather into a card holder, key ring or pouch, and stamp your initials on it.',
    ja: '革を裁断して縫い、カードケースやキーリング、ポーチを作る体験です。イニシャルの刻印も入れられます。',
    zh: '亲手裁剪、缝制皮革，制作卡包、钥匙扣或小包，还可以刻上自己的名字缩写。',
  },
  perfume: {
    ko: '향료를 직접 맡아보고 섞어 나만의 향수를 만드는 체험이에요. 내 취향의 향을 병에 담아 가져가요.',
    en: 'You smell and blend fragrance notes to create a perfume of your own and take the bottle home.',
    ja: '香料を試しながらブレンドして、自分だけの香水を作る体験です。完成した香水は持ち帰れます。',
    zh: '亲自闻香、调配香料，调制属于自己的香水，并把成品带回家。',
  },
  candle: {
    ko: '왁스를 녹여 색과 향을 고르고 나만의 캔들을 만드는 체험이에요. 선물용으로도 인기가 많아요.',
    en: 'You melt wax, choose colour and scent and pour a candle of your own. It also makes a popular gift.',
    ja: 'ワックスを溶かし、色と香りを選んで自分だけのキャンドルを作る体験です。ギフトにも人気です。',
    zh: '融化蜡，选择颜色和香味，亲手制作专属蜡烛，也很适合当作礼物。',
  },
  textile: {
    ko: '실과 천으로 자수, 위빙, 염색 같은 작업을 해 보는 체험이에요. 작은 소품 하나를 완성해 가져가요.',
    en: 'You work with thread and fabric (embroidery, weaving or dyeing) and finish a small piece to take home.',
    ja: '糸と布で刺繍・織り・染めなどに挑戦する体験です。小物をひとつ仕上げて持ち帰れます。',
    zh: '用线和布料体验刺绣、编织或染色，完成一件小物品带回家。',
  },
  jewelry: {
    ko: '은이나 비즈로 반지, 목걸이, 귀걸이를 만드는 체험이에요. 기념일 선물로 많이 찾아요.',
    en: 'You make a ring, necklace or earrings from silver or beads, often as an anniversary gift.',
    ja: '銀やビーズでリング・ネックレス・ピアスを作る体験です。記念日のプレゼントにも選ばれています。',
    zh: '用银或珠子制作戒指、项链或耳环，常被选作纪念日礼物。',
  },
  cooking: {
    ko: '현지 재료로 한식이나 디저트를 직접 만들어 보고 함께 맛보는 쿠킹 클래스예요.',
    en: 'A cooking class where you prepare Korean dishes or desserts with local ingredients and eat them together.',
    ja: '地元の食材で韓国料理やデザートを作り、みんなで味わう料理クラスです。',
    zh: '使用当地食材亲手制作韩餐或甜点，并一起品尝的烹饪课。',
  },
  baking: {
    ko: '쿠키, 케이크, 마카롱 같은 디저트를 반죽부터 데코레이션까지 직접 만드는 베이킹 클래스예요.',
    en: 'A baking class where you make cookies, cakes or macarons from dough to decoration.',
    ja: 'クッキー、ケーキ、マカロンなどを生地作りからデコレーションまで体験できるベーキングクラスです。',
    zh: '从揉面到装饰，亲手制作饼干、蛋糕或马卡龙的烘焙课。',
  },
};

// ------------------------------------------------------------------ matching
export interface Landing {
  citySlug: string;
  region: KoreaRegion;
  craft: string;
}

/** The region and craft behind /explore/<city>/<craft>, or null when either word is not known (-> 404). */
export function parseLanding(city: string, craft: string): Landing | null {
  const citySlug = decodeURIComponent(city || '').toLowerCase();
  const craftKey = decodeURIComponent(craft || '').toLowerCase();
  const regionKey = CITY_SLUGS[citySlug];
  const region = KOREA_REGIONS.find((r) => r.key === regionKey);
  if (!region || (craftKey !== ALL_CRAFTS && !CRAFT_KEYS.includes(craftKey))) return null;
  return { citySlug, region, craft: craftKey };
}

const isListed = (w: Workshop) => w.status === 'active' && !w.isPrivate;

export const regionKeyOf = (item: { address: Workshop['address'] }): string | null => getKoreaRegion(item.address)?.key ?? null;

/** Studios of this region and craft: studios with pictures first, then the ones with most reviews, then the newest. */
export function landingWorkshops(workshops: Workshop[], regionKey: string, craft: string): Workshop[] {
  return workshops
    .filter((w) => isListed(w) && (craft === ALL_CRAFTS || craftKeyOf(w.category) === craft) && regionKeyOf(w) === regionKey)
    .sort(
      (a, b) =>
        Number(Boolean(b.images?.[0])) - Number(Boolean(a.images?.[0])) ||
        (b.reviewCount || 0) - (a.reviewCount || 0) ||
        Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''),
    );
}

/** Festivals of this region that are not over: limited-time ones first, then year-round ones. */
export function landingEvents(events: FleaMarket[], regionKey: string, limit = 6, today?: string): FleaMarket[] {
  return events
    .filter((m) => isEventVisible(m, today) && regionKeyOf(m) === regionKey)
    .sort((a, b) => Number(getEventStatus(a.date, today) === 'permanent') - Number(getEventStatus(b.date, today) === 'permanent'))
    .slice(0, limit);
}

export interface LandingCombo {
  citySlug: string;
  craft: string;
  count: number;
  lastModified: string;
}

const SLUG_OF_REGION = Object.fromEntries(Object.entries(CITY_SLUGS).map(([slug, key]) => [key, slug]));

/** Every region + craft pair that has at least one studio: these are the pages worth listing in the sitemap. */
export function landingCombos(workshops: Workshop[]): LandingCombo[] {
  const found = new Map<string, LandingCombo>();
  const add = (citySlug: string, craft: string, when: string) => {
    const key = `${citySlug}|${craft}`;
    const entry = found.get(key) ?? { citySlug, craft, count: 0, lastModified: when };
    entry.count += 1;
    if (when > entry.lastModified) entry.lastModified = when;
    found.set(key, entry);
  };

  for (const w of workshops) {
    if (!isListed(w)) continue;
    const regionKey = regionKeyOf(w);
    const citySlug = regionKey ? SLUG_OF_REGION[regionKey] : undefined;
    if (!citySlug) continue;

    const when = w.createdAt || '';
    add(citySlug, ALL_CRAFTS, when); // the page of the whole region
    const craft = craftKeyOf(w.category);
    if (CRAFT_KEYS.includes(craft)) add(citySlug, craft, when);
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.citySlug.localeCompare(b.citySlug) || a.craft.localeCompare(b.craft));
}

/** The landing page a studio belongs to (for a link from its own page), or null when it has none. */
export function landingPathFor(workshop: Pick<Workshop, 'address' | 'category'>): string | null {
  const regionKey = regionKeyOf(workshop);
  const citySlug = regionKey ? SLUG_OF_REGION[regionKey] : undefined;
  if (!citySlug) return null;
  const craft = craftKeyOf(workshop.category);
  return `/explore/${citySlug}/${CRAFT_KEYS.includes(craft) ? craft : ALL_CRAFTS}`;
}

/** Links to neighbours: other crafts in the same region and the same craft in other regions (only pages that have studios). */
export function relatedLandings(combos: LandingCombo[], current: Landing, limit = 8) {
  return {
    sameCity: combos.filter((c) => c.citySlug === current.citySlug && c.craft !== current.craft && c.craft !== ALL_CRAFTS).slice(0, limit),
    sameCraft: combos.filter((c) => c.craft === current.craft && c.citySlug !== current.citySlug).slice(0, limit),
  };
}

// ------------------------------------------------------------------ texts
export const regionLabel = (region: KoreaRegion, locale: Locale) => region.label[locale] || region.label.ko;
export const craftLabel = (craft: string, locale: Locale) => CRAFT_LABEL[craft]?.[locale] || CRAFT_LABEL[craft]?.en || craft;

export function landingHeading(region: string, craft: string, locale: Locale, craftKey?: string): string {
  if (craftKey === ALL_CRAFTS) {
    return {
      ko: `${region} 공방 원데이클래스`,
      en: `Craft workshops and one-day classes in ${region}`,
      ja: `${region}の工房・ワンデイクラス`,
      zh: `${region}工坊一日体验课`,
    }[locale];
  }
  switch (locale) {
    case 'ko':
      return `${region} ${craft} 원데이클래스 공방`;
    case 'ja':
      return `${region}の${craft}ワンデイクラス・工房`;
    case 'zh':
      return `${region}${craft}一日体验课工坊`;
    default:
      return `${craft} workshops and one-day classes in ${region}`;
  }
}

export function landingTitle(region: string, craft: string, count: number, locale: Locale, craftKey?: string): string {
  const heading = landingHeading(region, craft, locale, craftKey);
  switch (locale) {
    case 'ko':
      return `${heading}${count > 0 ? ` ${count}곳` : ''} | 아트플로우맵`;
    case 'ja':
      return `${heading}${count > 0 ? ` ${count}件` : ''} | ArtFlowMap`;
    case 'zh':
      return `${heading}${count > 0 ? ` ${count}家` : ''} | ArtFlowMap`;
    default:
      return `${heading}${count > 0 ? ` (${count})` : ''} | ArtFlowMap`;
  }
}

export function landingDescription(region: string, craftKey: string, craft: string, count: number, locale: Locale): string {
  const blurb = CRAFT_BLURB[craftKey]?.[locale] ?? '';
  switch (locale) {
    case 'ko':
      return `${region}의 ${craft} 공방 ${count > 0 ? `${count}곳의 ` : ''}원데이클래스를 한눈에 보고 예약하세요. ${blurb} 근처에서 열리는 축제 정보도 함께 알려드려요.`;
    case 'ja':
      return `${region}の${craft}工房${count > 0 ? `${count}件の` : ''}ワンデイクラスをまとめて確認して予約。${blurb} 近くのお祭り情報もご案内します。`;
    case 'zh':
      return `一次查看并预约${region}${count > 0 ? `${count}家` : ''}${craft}工坊的一日体验课。${blurb}还提供附近的庆典信息。`;
    default:
      return `See${count > 0 ? ` ${count}` : ''} ${craft.toLowerCase()} studios and their one-day classes in ${region} and book online. ${blurb} Festivals nearby are listed too.`;
  }
}

/** Two short paragraphs for the top of the page: how many studios, what the class is, and what else is nearby. */
export function landingIntro(region: string, craftKey: string, craft: string, count: number, eventCount: number, locale: Locale): string[] {
  const blurb = CRAFT_BLURB[craftKey]?.[locale] ?? '';
  const festivals =
    eventCount > 0
      ? { ko: `${region}에서 열리는 축제와 마켓 ${eventCount}곳도 아래에서 함께 볼 수 있어요.`, en: `${eventCount} festivals and markets in ${region} are listed below as well.`, ja: `${region}で開催中のお祭りやマーケット${eventCount}件も下でご覧いただけます。`, zh: `下方还列出了${region}的${eventCount}个庆典与市集。` }[locale]
      : { ko: '클래스를 들은 뒤에 둘러볼 수 있는 근처 축제는 곧 소개할게요.', en: 'Nearby festivals to visit after your class will be added soon.', ja: 'クラスの後に立ち寄れる近くのお祭りは近日ご紹介します。', zh: '课程结束后可以顺路逛的附近庆典即将上线。' }[locale];

  const first =
    count > 0
      ? { ko: `${region}에서 예약할 수 있는 ${craft} 공방 ${count}곳을 모았어요.`, en: `We have gathered ${count} ${craft.toLowerCase()} studios you can book in ${region}.`, ja: `${region}で予約できる${craft}工房を${count}件集めました。`, zh: `汇集了${region}可预约的${count}家${craft}工坊。` }[locale]
      : { ko: `${region}의 ${craft} 공방은 아직 등록 중이에요.`, en: `${craft} studios in ${region} are still being added.`, ja: `${region}の${craft}工房は現在登録中です。`, zh: `${region}的${craft}工坊正在登记中。` }[locale];

  return [`${first} ${blurb}`.trim(), festivals];
}

export const LANDING_BADGE: LocaleText = { ko: '지역별 공방', en: 'Local studios', ja: '地域の工房', zh: '本地工坊' };
