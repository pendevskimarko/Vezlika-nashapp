import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getSupabase } from './supabase.js';
import {
  ACTIVE_CAPACITY_STATUSES,
  NO_SHOW_GRACE_MS,
  REJECTED_UNDO_MS,
  RESERVATION_DURATION_MS,
  annotatePlacesAvailability,
  computeOccupiedSeats,
  filterPlaces,
  findMatchingPlace,
  normalizePlaceType
} from './utils.js';
import { parseReserveQueryWithLlm, parseSearchQueryWithLlm } from './llm.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const CLEANUP_INTERVAL_MS = 60 * 1000; // run every 1 minute
let isCleaningReservations = false;
let warnedMissingRejectedAt = false;

function isMissingRejectedAtColumnError(error) {
  const msg = String(error?.message || '').toLowerCase();
  return error?.code === '42703' || (msg.includes('rejected_at') && msg.includes('column'));
}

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

async function fetchActiveReservationsInWindow(targetDateMs, placeId = null) {
  const supabase = getSupabase();
  const windowStartIso = new Date(targetDateMs - RESERVATION_DURATION_MS).toISOString();
  const windowEndIso = new Date(targetDateMs + RESERVATION_DURATION_MS).toISOString();

  let query = supabase
    .from('reservations')
    .select('id, place_id, date_time, people, status')
    .in('status', ACTIVE_CAPACITY_STATUSES)
    .gt('date_time', windowStartIso)
    .lt('date_time', windowEndIso);

  if (placeId) {
    query = query.eq('place_id', placeId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Грешка при проверка на зафатеност: ${error.message}`);
  }
  return data || [];
}

async function checkPlaceAvailability(place, targetDateMs, requestedPeople = null) {
  const reservations = await fetchActiveReservationsInWindow(targetDateMs, place.id);
  const occupied = computeOccupiedSeats(reservations, targetDateMs, Date.now());
  const available = Math.max(0, place.capacity - occupied);
  return {
    occupied,
    available,
    isFull: available <= 0,
    hasEnough: requestedPeople ? available >= requestedPeople : available > 0
  };
}

function parseOptionalDateTime(rawValue) {
  if (!rawValue) return new Date();
  const parsed = new Date(rawValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

/**
 * Background cleanup job:
 * 1. Delete rejected reservations older than 5 minutes (undo window expired)
 * 2. Delete pending/confirmed reservations older than 30 minutes past date_time (no-show)
 * 3. Delete arrived reservations whose 3-hour slot has ended
 */
async function cleanupReservations() {
  if (isCleaningReservations) return;
  isCleaningReservations = true;

  try {
    const supabase = getSupabase();
    const nowMs = Date.now();
    const rejectedCutoffIso = new Date(nowMs - REJECTED_UNDO_MS).toISOString();
    const noShowCutoffIso = new Date(nowMs - NO_SHOW_GRACE_MS).toISOString();
    const expiredArrivedCutoffIso = new Date(nowMs - RESERVATION_DURATION_MS).toISOString();

    // 1. Delete expired rejected reservations (> 5 min since rejection)
    const { error: rejErr } = await supabase
      .from('reservations')
      .delete()
      .eq('status', 'rejected')
      .lte('rejected_at', rejectedCutoffIso);

    if (rejErr) {
      if (isMissingRejectedAtColumnError(rejErr)) {
        if (!warnedMissingRejectedAt) {
          warnedMissingRejectedAt = true;
          console.warn('Warning: column reservations.rejected_at is missing. Run schema migration in Supabase.');
        }
        await supabase
          .from('reservations')
          .delete()
          .eq('status', 'rejected')
          .lte('created_at', rejectedCutoffIso);
      } else {
        console.error('Cleanup rejected reservations error:', rejErr.message);
      }
    } else {
      await supabase
        .from('reservations')
        .delete()
        .eq('status', 'rejected')
        .is('rejected_at', null)
        .lte('created_at', rejectedCutoffIso);
    }

    // 2. Delete no-show reservations (not marked 'arrived' within 30 min after date_time)
    const { error: noShowErr } = await supabase
      .from('reservations')
      .delete()
      .in('status', ['pending', 'confirmed'])
      .lte('date_time', noShowCutoffIso);

    if (noShowErr) {
      console.error('Cleanup no-show reservations error:', noShowErr.message);
    }

    // 3. Delete completed 'arrived' reservations after 3 hours
    const { error: expiredErr } = await supabase
      .from('reservations')
      .delete()
      .eq('status', 'arrived')
      .lte('date_time', expiredArrivedCutoffIso);

    if (expiredErr) {
      console.error('Cleanup expired arrived reservations error:', expiredErr.message);
    }
  } catch (err) {
    console.error('cleanupReservations error:', err);
  } finally {
    isCleaningReservations = false;
  }
}

// 1. Health check
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

// 2. List places with optional filters + live availability for selected date_time
app.get('/api/places', async (req, res) => {
  try {
    const targetDate = parseOptionalDateTime(req.query.date_time);
    if (!targetDate) {
      return res.status(400).json({ error: 'Невалиден формат за датум и време.' });
    }

    const targetMs = targetDate.getTime();
    const [places, activeReservations] = await Promise.all([
      fetchAllPlaces(),
      fetchActiveReservationsInWindow(targetMs)
    ]);

    const annotated = annotatePlacesAvailability(places, activeReservations, targetMs);
    const filtered = filterPlaces(annotated, req.query);
    res.json({
      places: filtered,
      checked_date_time: targetDate.toISOString()
    });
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

    const availability = await checkPlaceAvailability(place, parsedDate.getTime(), numPeople);
    if (availability.isFull) {
      return res.status(409).json({
        error: `Локалот ${place.name} е полн за избраното време (0 слободни места). Ве молиме изберете друг термин.`
      });
    }
    if (!availability.hasEnough) {
      return res.status(409).json({
        error: `Нема доволно слободни места во ${place.name} за избраното време. Слободни се уште ${availability.available} од вкупно ${place.capacity} места.`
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
    if (req.query.status && ['pending', 'confirmed', 'arrived', 'rejected'].includes(req.query.status)) {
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

// 5. Update reservation status (pending / confirmed / arrived / rejected)
app.patch('/api/reservations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!['pending', 'confirmed', 'arrived', 'rejected'].includes(status)) {
      return res.status(400).json({
        error: 'Статусот мора да биде "pending", "confirmed", "arrived" или "rejected".'
      });
    }

    const supabase = getSupabase();
    const updatePayload = {
      status,
      rejected_at: status === 'rejected' ? new Date().toISOString() : null
    };

    let { data, error } = await supabase
      .from('reservations')
      .update(updatePayload)
      .eq('id', id)
      .select('*, places(id, name, type, address)')
      .single();

    if (error && isMissingRejectedAtColumnError(error)) {
      if (!warnedMissingRejectedAt) {
        warnedMissingRejectedAt = true;
        console.warn('Warning: column reservations.rejected_at is missing. Run schema migration in Supabase.');
      }
      const fallback = await supabase
        .from('reservations')
        .update({ status })
        .eq('id', id)
        .select('*, places(id, name, type, address)')
        .single();
      data = fallback.data;
      error = fallback.error;
    }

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
  const { query, lat, lng, date_time } = req.body || {};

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
    const targetDate = parseOptionalDateTime(date_time) || new Date();
    const targetMs = targetDate.getTime();
    const [allPlaces, activeReservations] = await Promise.all([
      fetchAllPlaces(),
      fetchActiveReservationsInWindow(targetMs)
    ]);
    const annotated = annotatePlacesAvailability(allPlaces, activeReservations, targetMs);
    const matchedPlaces = filterPlaces(annotated, {
      ...parsedFilters,
      lat,
      lng
    });

    res.json({
      filters: parsedFilters,
      places: matchedPlaces,
      checked_date_time: targetDate.toISOString()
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

  try {
    const availability = await checkPlaceAvailability(matchedPlace, validDate.getTime(), merged.people);
    if (availability.isFull) {
      return res.json({
        status: 'needs_info',
        question: `Локалот ${matchedPlace.name} е полн за избраното време (0 слободни места). За кој друг термин да провериме?`,
        draft: { ...merged, place_name: matchedPlace.name, date_time: null },
        matched_place: matchedPlace
      });
    }
    if (!availability.hasEnough) {
      return res.json({
        status: 'needs_info',
        question: `Во ${matchedPlace.name} има уште ${availability.available} слободни места за избраното време. Дали сакате за помал број луѓе или друг термин?`,
        draft: { ...merged, place_name: matchedPlace.name, date_time: null },
        matched_place: matchedPlace
      });
    }
  } catch (err) {
    console.error('POST /api/ai/reserve availability check error:', err);
    return res.status(500).json({ error: err.message || 'Грешка при проверка на слободни места.' });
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

app.listen(PORT, () => {
  console.log(`Skopje Reservations API listening on port ${PORT}`);
  cleanupReservations();
  setInterval(cleanupReservations, CLEANUP_INTERVAL_MS);
});
