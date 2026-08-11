const INDIA_TIME_ZONE = 'Asia/Kolkata';

function currentDateTimeInIndia(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now).map(({ type, value }) => [type, value]));

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}+05:30`;
}

export function buildGameExtractionPrompt({ text, supportedSports, now = new Date() }) {
  const sportList = supportedSports.length ? supportedSports.join('\n') : '(none)';
  const systemInstruction = `ROLE
You extract structured PlayNear sports-game information from one organizer description.

CONTEXT
Current date and time: ${currentDateTimeInIndia(now)}
Timezone: ${INDIA_TIME_ZONE}
Supported sport slugs:\n${sportList}

RULES
- Return structured JSON only. Do not use Markdown or prose.
- Extract only information stated by the user or safely derived from relative date wording.
- Do not invent venue names, locations, sports, player counts, distances, or times.
- Do not silently choose defaults for missing information.
- Set a missing or uncertain field to null and include its exact name in missingFields.
- Map a sport only to one of the supported slugs above. Otherwise return sport as null.
- Interpret today, tomorrow, weekdays, and other relative dates from the supplied current time in ${INDIA_TIME_ZONE}.
- Return startsAt as ISO 8601 with an explicit timezone offset. Use +05:30 for India time.
- availableSpots means players needed. Do not confuse it with a kilometre value.
- maxNotificationDistanceKm means the stated radius in kilometres. Do not infer a default.
- Separate a venue from a neighborhood only when the wording makes that distinction clear.
- Never extract organizer identity or contact-sharing consent.

TASK
Extract sport, venueName, locationLabel, startsAt, availableSpots, maxNotificationDistanceKm, and missingFields.`;

  return {
    systemInstruction,
    userPrompt: `Game description:\n${text}\n\nReturn the extraction as JSON.`,
  };
}
