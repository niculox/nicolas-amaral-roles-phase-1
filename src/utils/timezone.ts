import { ValidationError } from '../errors/app-error.js';

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

// Validate and return an IANA timezone name (defaults to America/Sao_Paulo)
export function resolveTimezone(rawHeader?: string | string[]): string {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const timezone = candidate?.trim() || DEFAULT_TIMEZONE;

  try {
    Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
    return timezone;
  } catch {
    throw new ValidationError(`Invalid IANA timezone provided in X-Timezone header: "${timezone}"`);
  }
}

// Format a Date into YYYY-MM-DD according to the specified IANA timezone
export function toCivilDateString(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

// Check whether two timestamps fall on the same civil calendar day in the given timezone
export function isSameCivilDay(dateA: Date, dateB: Date, timezone: string): boolean {
  return toCivilDateString(dateA, timezone) === toCivilDateString(dateB, timezone);
}
