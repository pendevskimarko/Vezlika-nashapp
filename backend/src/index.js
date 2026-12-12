import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getSupabase } from './supabase.js';
import { filterPlaces, findMatchingPlace, normalizePlaceType } from './utils.js';
import { parseReserveQueryWithLlm, parseSearchQueryWithLlm, transcribeAudioWithWhisper } from './llm.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

async function fetchAllPlaces() {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('places')
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Грешка при читање на местата од базата: ${error.message}`);
  }
  return data || [];
}

// 1. Health check
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

// 2. List places with optional filters
app.get('/api/places', async (req, res) => {
  try {
    const places = await fetchAllPlaces();
    const filtered = filterPlaces(places, req.query);
    res.json({ places: filtered });
  } catch (err) {
    console.error('GET /api/places error:', err);
    res.status(500).json({ error: err.message || 'Грешка при вчитување на местата.' });
  }
});

const SUPPORTED_LANGS = ['mk', 'sq', 'tr', 'en'];

function normalizeLang(lang) {
  return SUPPORTED_LANGS.includes(lang) ? lang : 'mk';
}

const AI_MESSAGES = {
  mk: {
    searchEmpty: 'Внесете текст за AI пребарување.',
    searchLlmError: 'AI пребарувањето не успеа да го разбере барањето или AI серверот е недостапен. Можете слободно да ги користите обичните филтри.',
    searchDbError: 'Грешка при филтрирање на местата.',
    reserveEmpty: 'Напишете што сакате да резервирате.',
    reserveLlmError: 'AI асистентот моментално не е достапен или врати невалиден одговор. Обидете се повторно или користете ја рачната резервација.',
    place: 'место (ресторан или театар)',
    exactPlace: (name) => `точно име на место од листата („${name}“ не е пронајдено во Скопје демо местата)`,
    dateTime: 'датум и време',
    validDateTime: 'валиден датум и време',
    people: 'број на луѓе',
    name: 'име за резервацијата',
    phone: 'телефонски број',
    capacityExceeded: (placeName, cap) =>
      `Капацитетот на ${placeName} е најмногу ${cap} лица. За колку луѓе да направиме резервација?`,
    missingInfo: (fields) =>
      `За да ја подготвам резервацијата, ве молам наведете: ${fields.join(', ')}.`,
    createMissing: 'Сите полиња се задолжителни: место, датум и време, број на луѓе, име и телефон.',
    createInvalidDate: 'Невалиден формат за датум и време.',
    createPlaceNotFound: 'Избраното место не е пронајдено.',
    createCapacityExceeded: (placeName, cap) =>
      `Капацитетот на ${placeName} е ${cap} лица. Ве молиме намалете го бројот на луѓе.`
  },
  sq: {
    searchEmpty: 'Shkruani tekst për kërkim me AI.',
    searchLlmError: 'Kërkimi me AI nuk e kuptoi kërkesën ose serveri AI nuk është i disponueshëm. Mund të përdorni filtrat standardë.',
    searchDbError: 'Gabim gjatë filtrimit të vendeve.',
    reserveEmpty: 'Shkruani çfarë dëshironi të rezervoni.',
    reserveLlmError: 'Asistenti AI nuk është i disponueshëm ose ktheu një përgjigje të pavlefshme. Provoni përsëri ose përdorni rezervimin manual.',
    place: 'vend (restorant ose teatër)',
    exactPlace: (name) => `emri i saktë i vendit nga lista („${name}“ nuk u gjet në vendet demo të Shkupit)`,
    dateTime: 'data dhe ora',
    validDateTime: 'datë dhe orë e vlefshme',
    people: 'numri i personave',
    name: 'emri për rezervimin',
    phone: 'numri i telefonit',
    capacityExceeded: (placeName, cap) =>
      `Kapaciteti i ${placeName} është maksimumi ${cap} persona. Për sa persona të bëjmë rezervimin?`,
    missingInfo: (fields) =>
      `Për të përgatitur rezervimin, ju lutem specifikoni: ${fields.join(', ')}.`,
    createMissing: 'Të gjitha fushat janë të detyrueshme: vendi, data dhe ora, numri i personave, emri dhe telefoni.',
    createInvalidDate: 'Format i pavlefshëm i datës dhe orës.',
    createPlaceNotFound: 'Vendi i zgjedhur nuk u gjet.',
    createCapacityExceeded: (placeName, cap) =>
      `Kapaciteti i ${placeName} është ${cap} persona. Ju lutem ulni numrin e personave.`
  },
  tr: {
    searchEmpty: 'AI araması için metin girin.',
    searchLlmError: 'AI araması isteğinizi anlayamadı veya AI sunucusu şu anda kullanılamıyor. Standart filtreleri kullanabilirsiniz.',
    searchDbError: 'Mekanlar filtrelenirken hata oluştu.',
    reserveEmpty: 'Ne rezerve etmek istediğinizi yazın.',
    reserveLlmError: 'AI asistanı şu anda kullanılamıyor veya geçersiz bir yanıt döndürdü. Tekrar deneyin veya manuel rezervasyon kullanın.',
    place: 'mekan (restoran veya tiyatro)',
    exactPlace: (name) => `listeden tam mekan adı („${name}“ Üsküp demo mekanlarında bulunamadı)`,
    dateTime: 'tarih ve saat',
    validDateTime: 'geçerli tarih ve saat',
    people: 'kişi sayısı',
    name: 'rezervasyon adı',
    phone: 'telefon numarası',
    capacityExceeded: (placeName, cap) =>
      `${placeName} kapasitesi en fazla ${cap} kişidir. Kaç kişi için rezervasyon yapalım?`,
    missingInfo: (fields) =>
      `Rezervasyonu hazırlayabilmem için lütfen belirtin: ${fields.join(', ')}.`,
    createMissing: 'Tüm alanlar zorunludur: mekan, tarih ve saat, kişi sayısı, ad ve telefon.',
    createInvalidDate: 'Geçersiz tarih ve saat formatı.',
    createPlaceNotFound: 'Seçilen mekan bulunamadı.',
    createCapacityExceeded: (placeName, cap) =>
      `${placeName} kapasitesi ${cap} kişidir. Lütfen kişi sayısını azaltın.`
  },
  en: {
    searchEmpty: 'Enter text for AI search.',
    searchLlmError: 'AI search could not understand the request or the AI server is unavailable. You can use the standard filters.',
    searchDbError: 'Error filtering places.',
    reserveEmpty: 'Write what you would like to reserve.',
    reserveLlmError: 'The AI assistant is currently unavailable or returned an invalid response. Try again or use manual booking.',
    place: 'place (restaurant or theater)',
    exactPlace: (name) => `exact place name from the list ("${name}" was not found in the Skopje demo places)`,
    dateTime: 'date and time',
    validDateTime: 'valid date and time',
    people: 'number of guests',
    name: 'guest name',
    phone: 'phone number',
    capacityExceeded: (placeName, cap) =>
      `${placeName} has a maximum capacity of ${cap} guests. How many guests should we book for?`,
    missingInfo: (fields) =>
      `To prepare your reservation, please provide: ${fields.join(', ')}.`,
    createMissing: 'All fields are required: place, date & time, guests, name, and phone.',
    createInvalidDate: 'Invalid date and time format.',
    createPlaceNotFound: 'Selected place was not found.',
    createCapacityExceeded: (placeName, cap) =>
      `${placeName} has a capacity of ${cap} guests. Please reduce the party size.`
  }
};

// 3. Create reservation (always starts as "pending")
app.post('/api/reservations', async (req, res) => {
  try {
    const { place_id, date_time, people, name, phone, lang } = req.body || {};
    const msg = AI_MESSAGES[normalizeLang(lang)];
    const numPeople = Number(people);

    if (!place_id || !date_time || !Number.isInteger(numPeople) || numPeople <= 0 || !name?.trim() || !phone?.trim()) {
      return res.status(400).json({ error: msg.createMissing });
    }

    const parsedDate = new Date(date_time);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: msg.createInvalidDate });
    }

    const supabase = getSupabase();
    const { data: place, error: placeError } = await supabase
      .from('places')
      .select('id, name, capacity, type, address')
      .eq('id', place_id)
      .single();

    if (placeError || !place) {
      return res.status(404).json({ error: msg.createPlaceNotFound });
    }

    if (numPeople > place.capacity) {
      return res.status(400).json({
        error: msg.createCapacityExceeded(place.name, place.capacity)
      });
    }

    const { data: created, error: insertError } = await supabase
      .from('reservations')
      .insert({
        place_id: place.id,
        date_time: parsedDate.toISOString(),
        people: numPeople,
        name: name.trim(),
        phone: phone.trim(),
        status: 'pending'
      })
      .select('*, places(id, name, type, address)')
      .single();

    if (insertError) {
      throw new Error(insertError.message);
    }

    res.status(201).json({ reservation: created });
  } catch (err) {
    console.error('POST /api/reservations error:', err);
    res.status(500).json({ error: err.message || 'Грешка при зачувување на резервацијата.' });
  }
});

// 4. List reservations (for partner view)
app.get('/api/reservations', async (req, res) => {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from('reservations')
      .select('*, places(id, name, type, address)')
      .order('created_at', { ascending: false });

    if (req.query.place_id) {
      query = query.eq('place_id', req.query.place_id);
    }
    if (req.query.status && ['pending', 'confirmed', 'rejected'].includes(req.query.status)) {
      query = query.eq('status', req.query.status);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    res.json({ reservations: data || [] });
  } catch (err) {
    console.error('GET /api/reservations error:', err);
    res.status(500).json({ error: err.message || 'Грешка при вчитување на резервациите.' });
  }
});

// 5. Update reservation status (confirmed / rejected)
app.patch('/api/reservations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!['confirmed', 'rejected'].includes(status)) {
      return res.status(400).json({
        error: 'Статусот мора да биде "confirmed" или "rejected".'
      });
    }

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('reservations')
      .update({ status })
      .eq('id', id)
      .select('*, places(id, name, type, address)')
      .single();

    if (error || !data) {
      return res.status(404).json({ error: 'Резервацијата не е пронајдена.' });
    }

    res.json({ reservation: data });
  } catch (err) {
    console.error('PATCH /api/reservations/:id error:', err);
    res.status(500).json({ error: err.message || 'Грешка при ажурирање на статусот.' });
  }
});

// 6. AI Search: natural language -> JSON filters -> matching places
app.post('/api/ai/search', async (req, res) => {
  const { query, lat, lng, lang } = req.body || {};
  const msg = AI_MESSAGES[normalizeLang(lang)];

  if (!query || !String(query).trim()) {
    return res.status(400).json({ error: msg.searchEmpty });
  }

  let parsedFilters;
  try {
    const rawFilters = await parseSearchQueryWithLlm(String(query).trim());
    parsedFilters = {
      type: normalizePlaceType(rawFilters?.type),
      people: Number.isFinite(Number(rawFilters?.people)) && Number(rawFilters?.people) > 0
        ? Math.round(Number(rawFilters.people))
        : null,
      max_price: Number.isFinite(Number(rawFilters?.max_price)) && Number(rawFilters?.max_price) > 0
        ? Math.round(Number(rawFilters.max_price))
        : null,
      price_level: ['€', '€€', '€€€'].includes(rawFilters?.price_level)
        ? rawFilters.price_level
        : null,
      max_distance_km: Number.isFinite(Number(rawFilters?.max_distance_km)) && Number(rawFilters?.max_distance_km) > 0
        ? Number(rawFilters.max_distance_km)
        : null,
      cuisine: rawFilters?.cuisine ? String(rawFilters.cuisine).trim() : null
    };
  } catch (err) {
    console.error('POST /api/ai/search LLM error:', err);
    return res.status(502).json({
      error: msg.searchLlmError,
      details: err.message
    });
  }

  try {
    const allPlaces = await fetchAllPlaces();
    const matchedPlaces = filterPlaces(allPlaces, {
      ...parsedFilters,
      lat,
      lng
    });

    res.json({
      filters: parsedFilters,
      places: matchedPlaces
    });
  } catch (err) {
    console.error('POST /api/ai/search DB error:', err);
    res.status(500).json({ error: err.message || msg.searchDbError });
  }
});

// 7. AI Reservation: natural language -> parsed fields -> missing question OR confirmation preview
app.post('/api/ai/reserve', async (req, res) => {
  const { query, draft, lang } = req.body || {};
  const msg = AI_MESSAGES[normalizeLang(lang)];

  if (!query || !String(query).trim()) {
    return res.status(400).json({ error: msg.reserveEmpty });
  }

  let allPlaces;
  try {
    allPlaces = await fetchAllPlaces();
  } catch (err) {
    return res.status(500).json({ error: err.message || msg.searchDbError });
  }

  let extracted;
  try {
    extracted = await parseReserveQueryWithLlm(String(query).trim(), allPlaces, draft || null);
  } catch (err) {
    console.error('POST /api/ai/reserve LLM error:', err);
    return res.status(502).json({
      error: msg.reserveLlmError,
      details: err.message
    });
  }

  // Merge safely with previous draft if any field wasn't repeated in follow-up
  const merged = {
    place_name: extracted?.place_name || draft?.place_name || null,
    date_time: extracted?.date_time || draft?.date_time || null,
    people: Number(extracted?.people) > 0 ? Math.round(Number(extracted.people)) : (Number(draft?.people) > 0 ? Math.round(Number(draft.people)) : null),
    name: extracted?.name || draft?.name || null,
    phone: extracted?.phone || draft?.phone || null
  };

  const matchedPlace = merged.place_name ? findMatchingPlace(allPlaces, merged.place_name) : null;

  const missingLabels = [];
  if (!merged.place_name) {
    missingLabels.push(msg.place);
  } else if (!matchedPlace) {
    missingLabels.push(msg.exactPlace(merged.place_name));
  }

  let validDate = null;
  if (!merged.date_time) {
    missingLabels.push(msg.dateTime);
  } else {
    const d = new Date(merged.date_time);
    if (Number.isNaN(d.getTime())) {
      missingLabels.push(msg.validDateTime);
    } else {
      validDate = d;
    }
  }

  if (!merged.people || merged.people <= 0) {
    missingLabels.push(msg.people);
  } else if (matchedPlace && merged.people > matchedPlace.capacity) {
    return res.json({
      status: 'needs_info',
      question: msg.capacityExceeded(matchedPlace.name, matchedPlace.capacity),
      draft: { ...merged, place_name: matchedPlace.name, people: null },
      matched_place: matchedPlace
    });
  }

  if (!merged.name) {
    missingLabels.push(msg.name);
  }
  if (!merged.phone) {
    missingLabels.push(msg.phone);
  }

  if (missingLabels.length > 0) {
    return res.json({
      status: 'needs_info',
      question: msg.missingInfo(missingLabels),
      draft: {
        ...merged,
        place_name: matchedPlace ? matchedPlace.name : merged.place_name
      },
      matched_place: matchedPlace
    });
  }

  return res.json({
    status: 'ready',
    reservation_preview: {
      place_id: matchedPlace.id,
      place_name: matchedPlace.name,
      place_type: matchedPlace.type,
      address: matchedPlace.address,
      date_time: validDate.toISOString(),
      people: merged.people,
      name: String(merged.name).trim(),
      phone: String(merged.phone).trim()
    }
  });
});

// 8. Whisper Speech-to-Text fallback (for browsers without Web Speech API)
app.post('/api/ai/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body || {};
    if (!audioBase64) {
      return res.status(400).json({ error: 'Недостасува аудио запис.' });
    }
    const buffer = Buffer.from(audioBase64, 'base64');
    const ext = mimeType?.includes('mp4') ? 'm4a' : mimeType?.includes('ogg') ? 'ogg' : 'webm';
    const text = await transcribeAudioWithWhisper(buffer, mimeType || 'audio/webm', `speech.${ext}`);
    res.json({ text });
  } catch (err) {
    console.error('POST /api/ai/transcribe error:', err);
    res.status(502).json({ error: err.message || 'Грешка при препознавање на говор.' });
  }
});

app.listen(PORT, () => {
  console.log(`Skopje Reservations API listening on port ${PORT}`);
});
