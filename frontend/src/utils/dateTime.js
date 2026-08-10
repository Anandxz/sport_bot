const INDIA_TIME_ZONE = 'Asia/Kolkata';
const INDIA_OFFSET_MINUTES = 330;

function partsInIndia(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

function indiaDateKey(date) {
  const parts = partsInIndia(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function uppercaseDayPeriod(value) {
  return value.replace(/\b(am|pm)\b/gi, (period) => period.toUpperCase());
}

export function getDefaultGameDateTime(now = new Date()) {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const parts = partsInIndia(tomorrow);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: '19:00',
  };
}

export function getTodayInIndia(now = new Date()) {
  const parts = partsInIndia(now);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function indiaDateTimeToIso(dateValue, timeValue) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)
    || !/^\d{2}:\d{2}$/.test(timeValue)) {
    return null;
  }

  const [year, month, day] = dateValue.split('-').map(Number);
  const [hour, minute] = timeValue.split(':').map(Number);
  const utcMilliseconds = Date.UTC(year, month - 1, day, hour, minute)
    - INDIA_OFFSET_MINUTES * 60 * 1000;
  const result = new Date(utcMilliseconds);

  const roundTrip = partsInIndia(result);
  if (`${roundTrip.year}-${roundTrip.month}-${roundTrip.day}` !== dateValue
    || `${roundTrip.hour}:${roundTrip.minute}` !== timeValue) {
    return null;
  }

  return result.toISOString();
}

export function formatGameDateTime(dateValue, timeValue) {
  const iso = indiaDateTimeToIso(dateValue, timeValue);
  if (!iso) return 'Choose a date and time';
  return uppercaseDayPeriod(new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso)));
}

export function formatGameStart(startsAt, now = new Date()) {
  const gameDate = new Date(startsAt);
  if (Number.isNaN(gameDate.getTime())) return 'Date unavailable';

  const targetKey = indiaDateKey(gameDate);
  const todayKey = indiaDateKey(now);
  const tomorrowKey = indiaDateKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  let dayLabel;

  if (targetKey === todayKey) dayLabel = 'Today';
  else if (targetKey === tomorrowKey) dayLabel = 'Tomorrow';
  else {
    dayLabel = new Intl.DateTimeFormat('en-IN', {
      timeZone: INDIA_TIME_ZONE,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(gameDate);
  }

  const timeLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
  }).format(gameDate);
  return `${dayLabel} · ${uppercaseDayPeriod(timeLabel)}`;
}

export function isoToIndiaFormValues(startsAt) {
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return null;
  const parts = partsInIndia(date);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}
