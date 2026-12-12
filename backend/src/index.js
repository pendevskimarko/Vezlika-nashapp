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

// 3. Create reservation (always starts as "pending")
app.post('/api/reservations', async (req, res) => {
  try {
    const { place_id, date_time, people, name, phone } = req.body || {};
    const numPeople = Number(people);

    if (!place_id || !date_time || !Number.isInteger(numPeople) || numPeople <= 0 || !name?.trim() || !phone?.trim()) {
      return res.status(400).json({
        error: 'Сите полиња се задолжителни: место, датум и време, број на луѓе, име и телефон.'
      });
    }

    const parsedDate = new Date(date_time);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        error: 'Невалиден формат за датум и време.'
      });
    }

    const supabase = getSupabase();
    const { data: place, error: placeError } = await supabase
      .from('places')
      .select('id, name, capacity, type, address')
      .eq('id', place_id)
      .single();

    if (placeError || !place) {
      return res.status(404).json({ error: 'Избраното место не е пронајдено.' });
    }

    if (numPeople > place.capacity) {
      return res.status(400).json({
        error: `Капацитетот на ${place.name} е ${place.capacity} лица. Ве молиме намалете го бројот на луѓе.`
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
  const { query, lat, lng } = req.body || {};

  if (!query || !String(query).trim()) {
    return res.status(400).json({
      error: 'Внесете текст за AI пребарување.'
    });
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
      error: 'AI пребарувањето не успеа да го разбере барањето или AI серверот е недостапен. Можете слободно да ги користите обичните филтри.',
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
    res.status(500).json({ error: err.message || 'Грешка при филтрирање на местата.' });
  }
});

// 7. AI Reservation: natural language -> parsed fields -> missing question OR confirmation preview
app.post('/api/ai/reserve', async (req, res) => {
  const { query, draft } = req.body || {};

  if (!query || !String(query).trim()) {
    return res.status(400).json({
      error: 'Напишете што сакате да резервирате.'
    });
  }

  let allPlaces;
  try {
    allPlaces = await fetchAllPlaces();
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Грешка при читање на местата.' });
  }

  let extracted;
  try {
    extracted = await parseReserveQueryWithLlm(String(query).trim(), allPlaces, draft || null);
  } catch (err) {
    console.error('POST /api/ai/reserve LLM error:', err);
    return res.status(502).json({
      error: 'AI асистентот моментално не е достапен или врати невалиден одговор. Обидете се повторно или користете ја рачната резервација.',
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
    missingLabels.push('место (ресторан или театар)');
  } else if (!matchedPlace) {
    missingLabels.push(`точно име на место од листата („${merged.place_name}“ не е пронајдено во Скопје демо местата)`);
  }

  let validDate = null;
  if (!merged.date_time) {
    missingLabels.push('датум и време');
  } else {
    const d = new Date(merged.date_time);
    if (Number.isNaN(d.getTime())) {
      missingLabels.push('валиден датум и време');
    } else {
      validDate = d;
    }
  }

  if (!merged.people || merged.people <= 0) {
    missingLabels.push('број на луѓе');
  } else if (matchedPlace && merged.people > matchedPlace.capacity) {
    return res.json({
      status: 'needs_info',
      question: `Капацитетот на ${matchedPlace.name} е најмногу ${matchedPlace.capacity} лица. За колку луѓе да направиме резервација?`,
      draft: { ...merged, place_name: matchedPlace.name, people: null },
      matched_place: matchedPlace
    });
  }

  if (!merged.name) {
    missingLabels.push('име за резервацијата');
  }
  if (!merged.phone) {
    missingLabels.push('телефонски број');
  }

  if (missingLabels.length > 0) {
    return res.json({
      status: 'needs_info',
      question: `За да ја подготвам резервацијата, ве молам наведете: ${missingLabels.join(', ')}.`,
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
