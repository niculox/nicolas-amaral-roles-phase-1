import { z } from 'zod';
import { UnprocessableEntityError } from '../errors/app-error.js';

// Allowed place category codes from the specification
export const PLACE_CATEGORIES = [
  'trail',
  'waterfall',
  'peak',
  'camp_site',
  'viewpoint',
  'beach',
  'nature_reserve',
  'lake',
  'park',
  'botanical_garden',
] as const;

// Allowed place environments
export const PLACE_ENVIRONMENTS = ['nature', 'urban'] as const;

export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];
export type PlaceEnvironment = (typeof PLACE_ENVIRONMENTS)[number];

// Compatibility rules between category and environment
const ALLOWED_ENVIRONMENTS_BY_CATEGORY: Record<PlaceCategory, readonly PlaceEnvironment[]> = {
  trail: ['nature'],
  waterfall: ['nature'],
  peak: ['nature'],
  camp_site: ['nature'],
  viewpoint: ['nature', 'urban'],
  beach: ['nature', 'urban'],
  nature_reserve: ['nature', 'urban'],
  lake: ['nature', 'urban'],
  park: ['urban'],
  botanical_garden: ['urban'],
};

// Throw 422 if category and environment are not compatible
export function assertCategoryEnvironmentCompatible(
  category: PlaceCategory,
  environment: PlaceEnvironment,
): void {
  const allowed = ALLOWED_ENVIRONMENTS_BY_CATEGORY[category];
  if (!allowed.includes(environment)) {
    throw new UnprocessableEntityError(
      `Category "${category}" is not compatible with environment "${environment}". Allowed: ${allowed.join(', ')}`,
      { category, environment, allowedEnvironments: allowed },
    );
  }
}

// Payload validation schema for RN-01
export const createPlaceSchema = z.object({
  name: z.string().trim().min(2, 'name must be at least 2 characters').max(120),
  shortDescription: z
    .string()
    .trim()
    .min(5, 'shortDescription must be at least 5 characters')
    .max(280),
  category: z.enum(PLACE_CATEGORIES),
  environment: z.enum(PLACE_ENVIRONMENTS),
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
});

// Partial update validation schema for RN-04 (at least one editable field required)
export const updatePlaceSchema = z
  .object({
    name: z.string().trim().min(2, 'name must be at least 2 characters').max(120).optional(),
    shortDescription: z
      .string()
      .trim()
      .min(5, 'shortDescription must be at least 5 characters')
      .max(280)
      .optional(),
    category: z.enum(PLACE_CATEGORIES).optional(),
    environment: z.enum(PLACE_ENVIRONMENTS).optional(),
    lat: z.number().finite().min(-90).max(90).optional(),
    lon: z.number().finite().min(-180).max(180).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided for update',
  });

export type CreatePlaceInput = z.infer<typeof createPlaceSchema>;
export type UpdatePlaceInput = z.infer<typeof updatePlaceSchema>;

export interface PlaceResponse {
  id: string;
  name: string;
  shortDescription: string;
  category: PlaceCategory;
  environment: PlaceEnvironment;
  lat: number;
  lon: number;
  createdAt: string;
  updatedAt: string;
}
