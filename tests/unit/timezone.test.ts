import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/errors/app-error.js';
import { isSameCivilDay, resolveTimezone } from '../../src/utils/timezone.js';

describe('Timezone & Civil Day Utilities (RN-05)', () => {
  it('defaults to America/Sao_Paulo when header is omitted', () => {
    expect(resolveTimezone(undefined)).toBe('America/Sao_Paulo');
  });

  it('throws ValidationError for an invalid IANA timezone', () => {
    expect(() => resolveTimezone('Mars/Olympus_Mons')).toThrow(ValidationError);
  });

  it('identifies timestamps within the same civil day in America/Sao_Paulo', () => {
    const morning = new Date('2026-11-23T11:00:00.000Z'); // 08:00 BRT
    const evening = new Date('2026-11-24T01:30:00.000Z'); // 22:30 BRT (same day in Brazil)
    expect(isSameCivilDay(morning, evening, 'America/Sao_Paulo')).toBe(true);
  });

  it('distinguishes timestamps across midnight in the target timezone', () => {
    const beforeMidnight = new Date('2026-11-24T02:50:00.000Z'); // 23:50 BRT on Nov 23
    const afterMidnight = new Date('2026-11-24T03:10:00.000Z');  // 00:10 BRT on Nov 24
    expect(isSameCivilDay(beforeMidnight, afterMidnight, 'America/Sao_Paulo')).toBe(false);
  });
});
