import { parseLlmJson } from './utils.js';

function getSkopjeDateContext() {
  const now = new Date();
  const skopjeFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Skopje',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Skopje',
    weekday: 'long'
  });

  const parts = Object.fromEntries(
    skopjeFormatter.formatToParts(now).map((p) => [p.type, p.value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    weekday: weekdayFormatter.format(now),
    isoUtc: now.toISOString()
  };
}

function getLlmConfig() {
  let baseUrl = process.env.LLM_BASE_URL?.trim()?.replace(/\/+$/, '');
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim() || 'qwen4-1';

  if (!baseUrl || !apiKey) {
    throw new Error('LLM_BASE_URL или LLM_API_KEY не се конфигурирани во backend/.env');
  }

  baseUrl = baseUrl.replace(/\/chat\/completions$/i, '');
  if (!/\/v\d+$/i.test(baseUrl)) {
    baseUrl = `${baseUrl}/v1`;
  }

  return { baseUrl, apiKey, model };
}

async function sendChatRequest(baseUrl, apiKey, model, systemPrompt, userMessage) {
  return fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      chat_template_kwargs: { enable_thinking: false },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ]
    })
  });
}

async function callChatCompletion(systemPrompt, userMessage) {
  const { baseUrl, apiKey, model } = getLlmConfig();

  let response = await sendChatRequest(baseUrl, apiKey, model, systemPrompt, userMessage);

  // Fallback to qwen4-1 if configured model name isn't found on gateway
  if (!response.ok && model !== 'qwen4-1' && (response.status === 400 || response.status === 404)) {
    response = await sendChatRequest(baseUrl, apiKey, 'qwen4-1', systemPrompt, userMessage);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`AI серверот врати грешка (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  return parseLlmJson(content);
}

/**
 * Transcribe Macedonian audio using Vezilka Whisper (/audio/transcriptions).
 */
export async function transcribeAudioWithWhisper(buffer, mimeType = 'audio/webm', filename = 'speech.webm') {
  const { baseUrl, apiKey } = getLlmConfig();
  const form = new FormData();
  form.append('model', 'whisper');
  form.append('file', new Blob([buffer], { type: mimeType }), filename);

  const response = await fetch(`${baseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: form
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Whisper грешка (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  return data?.text?.trim() || '';
}

/**
 * Parse natural language search query (MK, SQ, TR, EN) into structured place filters.
 */
export async function parseSearchQueryWithLlm(query) {
  const ctx = getSkopjeDateContext();

  const systemPrompt = `You extract structured search filters for restaurants and theaters in Skopje, North Macedonia.
Current local date/time in Skopje (Europe/Skopje): ${ctx.date} ${ctx.time} (${ctx.weekday}).
The user may write in Macedonian (Cyrillic or Latin), Albanian (Shqip), Turkish (Türkçe), or English.
Return ONLY valid JSON, no markdown.

Output schema (use null for any field not mentioned or unclear):
{
  "type": "restaurant" | "theater" | null,
  "people": number | null,
  "max_price": number | null,
  "price_level": "€" | "€€" | "€€€" | null,
  "max_distance_km": number | null,
  "cuisine": string | null
}

Rules:
- Restaurant words (MK: "маса", "ресторан", "храна", "вечера", "ручек", "скара", "пица", "суши"; SQ: "tavolinë", "restorant", "ushqim", "darkë", "drekë", "zgare"; TR: "masa", "restoran", "yemek", "akşam yemeği", "ızgara"; EN: "table", "restaurant", "food", "dinner") -> type = "restaurant".
- Theater words (MK: "театар", "претстава", "опера", "балет", "комедија", "драма", "билети"; SQ: "teatër", "shfaqje", "komedi", "dramë", "opera", "balet", "bileta"; TR: "tiyatro", "oyun", "komedi", "dram", "opera", "bale", "bilet"; EN: "theater", "play", "show", "tickets") -> type = "theater".
- Prices in denars (ден / денари / мкд / den / denar / mkd) go into "max_price" as an integer (e.g. "до 1500 ден", "deri 1500 den", "1500 denara kadar" -> 1500).
- Budget words: cheap ("евтино", "lirë", "ucuz", "cheap") -> "€"; mid-range ("средно", "mesatare", "orta", "mid") -> "€€"; luxury/expensive ("скапо", "луксузно", "shtrenjtë", "lüks", "pahalı", "expensive") -> "€€€". Otherwise null.
- Distance (e.g. "до 3 км", "deri 3 km", "3 km", "во близина"/"afër"/"yakın"/"nearby" -> 2) -> "max_distance_km" as a number.
- Normalize "cuisine" into a short Macedonian Cyrillic keyword matching our database when specified: "италијанска", "македонска", "јапонска", "мексиканска", "медитеранска", "скара", "морска", "комедија", "драма", "опера", "балет", "детски"; else null.
- Return ONLY valid JSON, no markdown.`;

  return callChatCompletion(systemPrompt, query);
}

/**
 * Parse natural language reservation request (MK, SQ, TR, EN) into structured booking fields.
 */
export async function parseReserveQueryWithLlm(query, availablePlaces, currentDraft = null) {
  const ctx = getSkopjeDateContext();
  const placeNamesList = availablePlaces.map((p) => `- ${p.name} (${p.type})`).join('\n');

  const systemPrompt = `You extract structured reservation details for restaurants and theaters in Skopje, North Macedonia.
Current local date/time in Skopje (Europe/Skopje): ${ctx.date} ${ctx.time} (${ctx.weekday}).
The user may write in Macedonian (Cyrillic or Latin), Albanian (Shqip), Turkish (Türkçe), or English.
Resolve relative dates across all 4 languages (e.g. MK "денес/вечерва/утре/задутре", SQ "sot/sonte/mbrëmje/nesër/pasnesër", TR "bugün/bu akşam/yarın/öbür gün", EN "today/tonight/tomorrow") relative to today's date ${ctx.date} (${ctx.weekday}).
Return ONLY valid JSON, no markdown.

Available places in Skopje:
${placeNamesList}

${currentDraft ? `Previously extracted reservation draft (merge with new user info, keeping existing fields unless updated):\n${JSON.stringify(currentDraft)}\n` : ''}

Output schema (use null for any missing field):
{
  "place_name": string | null,
  "date_time": string | null,
  "people": number | null,
  "name": string | null,
  "phone": string | null
}

Rules:
- Match "place_name" to the closest exact name from the Available places list if identifiable (even if user uses Latin script, Albanian/Turkish spelling like "Stara Kukja"/"Shpija e Vjeter"/"Eski Ev" or abbreviations like "МНТ"/"НОБ"). If the user clearly refers to a place not on the list, return what they typed.
- Format "date_time" in ISO 8601 local Skopje format: "YYYY-MM-DDTHH:mm:00+01:00" (or +02:00 during summer DST). If only a date without time is given or only a time without date ("во 20ч" / "në 20:00" / "saat 20" when no date is implied—note "вечерва во 20ч" / "sonte në 20" / "bu akşam 20" IS today ${ctx.date} at 20:00), return null if date or time cannot be determined.
- "people" must be a positive integer or null.
- "name" is the guest's name or null.
- "phone" is the phone number (e.g. "070123456", "+38970...") or null if not provided. Never invent a phone number.
- Return ONLY valid JSON, no markdown.`;

  return callChatCompletion(systemPrompt, query);
}
