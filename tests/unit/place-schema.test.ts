import { describe, expect, it } from 'vitest';
import { UnprocessableEntityError } from '../../src/errors/app-error.js';
import {
  assertCategoryEnvironmentCompatible,
  createPlaceSchema,
  updatePlaceSchema,
} from '../../src/schemas/place.schema.js';

describe('Place Schemas & Compatibility (RN-01, RN-04)', () => {
  it('accepts a valid urban park payload', () => {
    const parsed = createPlaceSchema.parse({
      name: '  Serra do Periperi Park  ',
      shortDescription: 'Urban park with scenic viewpoints and trails',
      category: 'park',
      environment: 'urban',
      lat: -14.8661,
      lon: -40.8394,
    });

    expect(parsed.name).toBe('Serra do Periperi Park');
    expect(parsed.category).toBe('park');
  });

  it('rejects out-of-range coordinates in createPlaceSchema', () => {
    const result = createPlaceSchema.safeParse({
      name: 'Invalid Coords Place',
      shortDescription: 'Testing latitude boundary validation',
      category: 'park',
      environment: 'urban',
      lat: -95,
      lon: -40.8394,
    });

    expect(result.success).toBe(false);
  });

    it('throws UnprocessableEntityError when category and environment are incompatible', () => {
        expect(() => assertCategoryEnvironmentCompatible('waterfall', 'urban')).toThrow(
        UnprocessableEntityError,
        );
        expect(() => assertCategoryEnvironmentCompatible('botanical_garden', 'nature')).toThrow(
        UnprocessableEntityError,
        );
    });

  it('rejects an empty object on partial update (RN-04)', () => {
    const result = updatePlaceSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
