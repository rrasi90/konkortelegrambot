import { describe, expect, it } from 'vitest';
import {
  CATALOG_MAJORS,
  LEGACY_MAJOR_ID_ALIASES,
  getSubjectsForMajor,
  getSubjectsForMajors,
  isKnownCatalogMajorId,
  resolveCatalogMajorId,
} from '../../data/catalog';

describe('catalog aliases & mapping layer', () => {
  it('maps legacy profile IDs explicitly to canonical catalog IDs', () => {
    expect(LEGACY_MAJOR_ID_ALIASES).toEqual({
      phd_all: 'phd_management_all',
      bachelor_general: 'bachelor_management_general',
    });
    expect(resolveCatalogMajorId('phd_all')).toBe('phd_management_all');
    expect(resolveCatalogMajorId('bachelor_general')).toBe('bachelor_management_general');
  });

  it('keeps canonical IDs and unknown IDs unchanged on resolveCatalogMajorId', () => {
    expect(resolveCatalogMajorId('business')).toBe('business');
    expect(resolveCatalogMajorId('phd_management_all')).toBe('phd_management_all');
    expect(resolveCatalogMajorId('non_existent_track')).toBe('non_existent_track');
  });

  it('recognizes both legacy and canonical major IDs, and rejects unknown IDs', () => {
    expect(isKnownCatalogMajorId('phd_all')).toBe(true);
    expect(isKnownCatalogMajorId('bachelor_general')).toBe(true);
    for (const major of CATALOG_MAJORS) {
      expect(isKnownCatalogMajorId(major.id)).toBe(true);
    }
    expect(isKnownCatalogMajorId('unknown_major')).toBe(false);
    expect(isKnownCatalogMajorId('')).toBe(false);
  });

  it('returns identical subject lists for legacy and canonical IDs', () => {
    expect(getSubjectsForMajor('phd_all')).toEqual(getSubjectsForMajor('phd_management_all'));
    expect(getSubjectsForMajor('phd_all').length).toBeGreaterThan(0);

    expect(getSubjectsForMajor('bachelor_general')).toEqual(
      getSubjectsForMajor('bachelor_management_general'),
    );
    expect(getSubjectsForMajor('bachelor_general').length).toBeGreaterThan(0);

    expect(getSubjectsForMajor('unknown_major')).toEqual([]);
  });

  it('deduplicates subjects when combining legacy and canonical IDs', () => {
    const combined = getSubjectsForMajors(['phd_all', 'phd_management_all', 'business']);
    const ids = combined.map((s) => s.id);
    expect(ids.length).toBe(new Set(ids).size);
    expect(ids.length).toBeGreaterThanOrEqual(getSubjectsForMajor('phd_all').length);
  });
});
