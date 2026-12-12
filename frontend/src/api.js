const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Грешка на серверот (${res.status})`);
  }
  return data;
}

export function fetchPlaces(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val !== null && val !== undefined && val !== '') {
      params.set(key, String(val));
    }
  });
  const qs = params.toString();
  return request(`/api/places${qs ? `?${qs}` : ''}`);
}

export function aiSearch(query, coords = null, lang = 'mk') {
  return request('/api/ai/search', {
    method: 'POST',
    body: JSON.stringify({
      query,
      lang,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {})
    })
  });
}

export function aiReserve(query, draft = null, lang = 'mk') {
  return request('/api/ai/reserve', {
    method: 'POST',
    body: JSON.stringify({ query, draft, lang })
  });
}

export function createReservation(payload) {
  return request('/api/reservations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchReservations(filters = {}) {
  const params = new URLSearchParams();
  if (filters.place_id) params.set('place_id', filters.place_id);
  if (filters.status) params.set('status', filters.status);
  const qs = params.toString();
  return request(`/api/reservations${qs ? `?${qs}` : ''}`);
}

export function updateReservationStatus(id, status) {
  return request(`/api/reservations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export function transcribeAudio(audioBase64, mimeType) {
  return request('/api/ai/transcribe', {
    method: 'POST',
    body: JSON.stringify({ audioBase64, mimeType })
  });
}
