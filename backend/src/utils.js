const EARTH_RADIUS_KM = 6371;

export const RESERVATION_DURATION_MS = 3 * 60 * 60 * 1000; // 3 hours
export const NO_SHOW_GRACE_MS = 30 * 60 * 1000; // 30 minutes
export const REJECTED_UNDO_MS = 5 * 60 * 1000; // 5 minutes
export const ACTIVE_CAPACITY_STATUSES = ['pending', 'confirmed', 'arrived'];

/**
 * Compute peak occupied seats for a target 3-hour window [targetDateMs, targetDateMs + 3h).
 * Each active reservation occupies [rStart, rStart + 3h).
 * Exact boundary (e.g. 12:00-15:00 vs 15:00-18:00) does not overlap.
 * Pending/confirmed reservations older than 30 min past their start time are treated as expired no-shows.
 */
export function computeOccupiedSeats(reservations, targetDateMs, nowMs = Date.now()) {
  if (!Array.isArray(reservations) || !Number.isFinite(targetDateMs)) {
    return 0;
  }

  const targetStart = targetDateMs;
  const targetEnd = targetDateMs + RESERVATION_DURATION_MS;
  const events = [];

  for (const r of reservations) {
    if (!ACTIVE_CAPACITY_STATUSES.includes(r.status)) continue;

    const rStart = new Date(r.date_time).getTime();
    if (!Number.isFinite(rStart)) continue;

    // Ignore no-shows (> 30 min after scheduled start without 'arrived')
    if (r.status !== 'arrived' && nowMs > rStart + NO_SHOW_GRACE_MS) {
      continue;
    }

    const rEnd = rStart + RESERVATION_DURATION_MS;
    if (rStart < targetEnd && rEnd > targetStart) {
      const people = Number(r.people) || 0;
      if (people <= 0) continue;
      events.push({ time: Math.max(rStart, targetStart), delta: people });
      events.push({ time: Math.min(rEnd, targetEnd), delta: -people });
    }
  }

  if (events.length === 0) return 0;

  // Process departures (-delta) before arrivals (+delta) on identical timestamps
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let current = 0;
  let maxOccupied = 0;
  for (const ev of events) {
    current += ev.delta;
    if (current > maxOccupied) {
      maxOccupied = current;
    }
  }

  return maxOccupied;
}

/**
 * Annotate places with occupied_capacity, available_capacity, and is_full for targetDateMs.
 */
export function annotatePlacesAvailability(places, reservations, targetDateMs, nowMs = Date.now()) {
  const byPlace = new Map();
  for (const r of reservations || []) {
    if (!byPlace.has(r.place_id)) {
      byPlace.set(r.place_id, []);
    }
    byPlace.get(r.place_id).push(r);
  }

  return (places || []).map((place) => {
    const placeReservations = byPlace.get(place.id) || [];
    const occupied = computeOccupiedSeats(placeReservations, targetDateMs, nowMs);
    const available = Math.max(0, place.capacity - occupied);
    return {
      ...place,
      occupied_capacity: occupied,
      available_capacity: available,
      is_full: available <= 0
    };
  });
}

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
    .replace(/gj/g, 'g')
    .replace(/kj/g, 'k')
    .replace(/[^a-z0-9\s€]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePlaceType(type) {
  if (!type) return null;
  const t = normalizeText(type);
  if (['restaurant', 'restoran', 'hrana', 'food', 'jadenje'].includes(t)) {
    return 'restaurant';
  }
  if (['theater', 'theatre', 'teatar', 'pretstava'].includes(t)) {
    return 'theater';
  }
  if (['all', 'site', ''].includes(t)) {
    return null;
  }
  return null;
}

/**
 * Strip ```json ... ``` markdown code fences and parse JSON safely.
 */
export function parseLlmJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Празен одговор од AI моделот.');
  }

  let cleaned = rawText.trim();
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
    const tokens = cuisineQuery.split(' ').filter(Boolean);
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
