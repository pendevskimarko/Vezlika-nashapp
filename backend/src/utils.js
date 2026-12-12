const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Compute great-circle distance in kilometers between two lat/lng points.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

const CYRILLIC_TO_LATIN_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ѓ: 'gj', е: 'e', ж: 'zh',
  з: 'z', ѕ: 'dz', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm',
  н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ќ: 'kj',
  у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', џ: 'dzh', ш: 'sh'
};

/**
 * Normalize text (lowercase, transliterate Macedonian Cyrillic to ASCII Latin,
 * and normalize common digraph variants) so search matches regardless of script.
 */
export function normalizeText(value) {
  if (!value) return '';
  let out = String(value).toLowerCase().trim();
  let transliterated = '';
  for (const ch of out) {
    transliterated += CYRILLIC_TO_LATIN_MAP[ch] ?? ch;
  }
  return transliterated
    .replace(/č/g, 'ch')
    .replace(/š/g, 'sh')
    .replace(/ž/g, 'zh')
    .replace(/đ/g, 'dj')
    .replace(/ç/g, 'c')
    .replace(/ë/g, 'e')
    .replace(/ğ/g, 'g')
    .replace(/[ıi̇]/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 'sh')
    .replace(/ü/g, 'u')
    .replace(/gj/g, 'g')
    .replace(/kj/g, 'k')
    .replace(/[^a-z0-9\s€]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePlaceType(type) {
  if (!type) return null;
  const t = normalizeText(type);
  if (['restaurant', 'restoran', 'restorant', 'hrana', 'ushqim', 'yemek', 'food', 'jadenje'].includes(t)) {
    return 'restaurant';
  }
  if (['theater', 'theatre', 'teatar', 'teater', 'tiyatro', 'pretstava', 'shfaqje', 'oyun'].includes(t)) {
    return 'theater';
  }
  if (['all', 'site', 'te gjitha', 'hepsi', 'tumu', ''].includes(t)) {
    return null;
  }
  return null;
}

const CUISINE_SYNONYMS = {
  italian: 'italijanska',
  italiane: 'italijanska',
  italyan: 'italijanska',
  macedonian: 'makedonska',
  maqedonase: 'makedonska',
  maqedone: 'makedonska',
  makedon: 'makedonska',
  traditional: 'tradicionalna',
  tradicionale: 'tradicionalna',
  geleneksel: 'tradicionalna',
  mexican: 'meksikanska',
  meksikane: 'meksikanska',
  meksika: 'meksikanska',
  japanese: 'japonska',
  japoneze: 'japonska',
  japon: 'japonska',
  sushi: 'sushi',
  mediterranean: 'mediteranska',
  mesdhetare: 'mediteranska',
  akdeniz: 'mediteranska',
  international: 'internacionalna',
  nderkombetare: 'internacionalna',
  uluslararasi: 'internacionalna',
  seafood: 'morska',
  deti: 'morska',
  deniz: 'morska',
  grill: 'skara',
  zgare: 'skara',
  izgara: 'skara',
  comedy: 'komedija',
  komedi: 'komedija',
  drama: 'drama',
  drame: 'drama',
  dram: 'drama',
  opera: 'opera',
  ballet: 'balet',
  balet: 'balet',
  bale: 'balet',
  children: 'detski',
  kids: 'detski',
  femije: 'detski',
  cocuk: 'detski'
};

/**
 * Strip ```json ... ``` markdown code fences and parse JSON safely.
 */
export function parseLlmJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Празен одговор од AI моделот.');
  }

  let cleaned = rawText.trim();
  // Remove Qwen thinking blocks if present
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // Fallback: extract first JSON object if extra text surrounded it
  if (!cleaned.startsWith('{')) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      cleaned = cleaned.slice(start, end + 1);
    }
  }

  return JSON.parse(cleaned);
}

/**
 * Filter and annotate places in JS after fetching from Supabase so Haversine
 * distance and Cyrillic/Latin cuisine matching work uniformly.
 */
export function filterPlaces(places, params) {
  const normalizedType = normalizePlaceType(params.type);
  const priceLevels = params.price_level
    ? String(params.price_level)
        .split(',')
        .map((s) => s.trim())
        .filter((s) => ['€', '€€', '€€€'].includes(s))
    : [];
  const maxPrice = Number(params.max_price);
  const people = Number(params.people);
  const maxDistanceKm = Number(params.max_distance_km);
  const userLat = Number(params.lat);
  const userLng = Number(params.lng);
  const hasCoords = Number.isFinite(userLat) && Number.isFinite(userLng);
  const cuisineQuery = normalizeText(params.cuisine);

  let results = places.map((place) => {
    const copy = { ...place };
    if (hasCoords) {
      copy.distance_km = haversineKm(userLat, userLng, place.lat, place.lng);
    }
    return copy;
  });

  if (normalizedType) {
    results = results.filter((p) => p.type === normalizedType);
  }

  if (priceLevels.length > 0) {
    results = results.filter((p) => priceLevels.includes(p.price_level));
  }

  if (Number.isFinite(maxPrice) && maxPrice > 0) {
    results = results.filter((p) => p.avg_price <= maxPrice);
  }

  if (Number.isFinite(people) && people > 0) {
    results = results.filter((p) => p.capacity >= people);
  }

  if (cuisineQuery) {
    const tokens = cuisineQuery
      .split(' ')
      .filter(Boolean)
      .map((tok) => CUISINE_SYNONYMS[tok] || tok);
    results = results.filter((p) => {
      const hay = `${normalizeText(p.cuisine)} ${normalizeText(p.name)}`;
      return tokens.some((tok) => hay.includes(tok));
    });
  }

  if (hasCoords && Number.isFinite(maxDistanceKm) && maxDistanceKm > 0) {
    results = results.filter((p) => p.distance_km <= maxDistanceKm);
  }

  if (hasCoords) {
    results.sort((a, b) => a.distance_km - b.distance_km);
  }

  return results;
}

/**
 * Find the best matching place in DB from a user/LLM-provided place_name.
 */
export function findMatchingPlace(places, placeName) {
  if (!placeName) return null;
  const target = normalizeText(placeName);
  if (!target) return null;

  // 1. Exact normalized match
  const exact = places.find((p) => normalizeText(p.name) === target);
  if (exact) return exact;

  // 2. Substring match either way
  const substring = places.find((p) => {
    const norm = normalizeText(p.name);
    return norm.includes(target) || target.includes(norm);
  });
  if (substring) return substring;

  // 3. Token overlap score
  const targetTokens = target.split(' ').filter((t) => t.length >= 2);
  let best = null;
  let bestScore = 0;

  for (const place of places) {
    const normTokens = normalizeText(place.name).split(' ').filter((t) => t.length >= 2);
    let score = 0;
    for (const tok of targetTokens) {
      if (normTokens.some((nt) => nt.includes(tok) || tok.includes(nt))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = place;
    }
  }

  return bestScore > 0 ? best : null;
}
