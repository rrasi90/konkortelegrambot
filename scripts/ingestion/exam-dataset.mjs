#!/usr/bin/env node
/**
 * ساخت مجموعه‌دادهٔ canonical از منابع تأییدشدهٔ مخزن (بدون نوشتن فایل موازی).
 * خروجی این ماژول مستقیماً توسط load-exam-content.mjs در PostgreSQL بارگذاری می‌شود.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  abs, appearanceIdFor, contentFingerprint, deterministicUuid, MANIFEST_PATH, normalizeFaText, readJson,
  sortRows, toLatinDigits,
} from './exam-consolidation-common.mjs';

const DOCX_STATUS_MAP = {
  canonical: 'official_verified',
  variant: 'secondary_only',
  incomplete: 'provisional',
  identity_conflict: 'conflicting',
};

function yearFromText(value) {
  const m = toLatinDigits(value ?? '').match(/(1[34]\d{2})/);
  return m ? Number(m[1]) : null;
}

function familyShort(familyId) {
  return String(familyId ?? '').replace(/^family\./, '');
}

function cycleIdFor(familyId, year) {
  if (!year) return null;
  return `cycle.${familyShort(familyId)}.${year}`;
}

function statusForExam(value) {
  if (value === 'official_verified') return 'official_verified';
  if (value === 'secondary_only') return 'secondary_only';
  if (value === 'conflict' || value === 'identity_conflict') return 'conflicting';
  if (value === 'missing') return 'missing';
  if (value === 'needs_review' || value === 'ranged_from_owner_word' || value === 'staging_sources_only') return 'needs_review';
  return 'provisional';
}

function mapRegistryStatus(status) {
  if (status === 'verified') return 'verified';
  if (status === 'partial') return 'provisional';
  if (status === 'blocked') return 'needs_review';
  return 'needs_review';
}

function normalizeExamLevel(value) {
  const s = String(value ?? '').toLowerCase();
  if (s.includes('master') || s.includes('ارشد')) return 'master';
  if (s.includes('doctor') || s.includes('phd') || s.includes('دکتری')) return 'doctorate';
  if (s.includes('bachelor') || s.includes('کارشناسی')) return 'bachelor';
  return s || null;
}

export async function buildExamDataset() {
  const manifest = await readJson(MANIFEST_PATH);
  const authorities = await readJson('content/exam-map/catalog/authorities.json');
  const editionsDoc = await readJson('content/exam-map/taxonomy/exam-editions.json');
  const lessonsDoc = await readJson('content/exam-map/taxonomy/lessons.json');
  const placementDoc = await readJson('content/exam-map/taxonomy/question-placement.json');
  const docxManifest = await readJson('content/exam-sources/docx-manifest.json');

  const rows = {
    exam_families: [], exam_cycles: [], exam_collections: [], exam_collection_cycles: [],
    exam_collection_subjects: [], exam_fields: [], exam_collection_bundles: [],
    exam_collection_combinations: [], exam_collection_combination_bundles: [], exam_coefficient_profiles: [],
    logical_sources: [], source_assets: [], source_asset_aliases: [], source_evidence: [],
    topics: [], canonical_questions: [], question_appearances: [], answer_keys: [], explanations: [],
    question_topics: [], flashcards: [], flashcard_topics: [], data_quality_issues: [],
  };
  const issues = [];
  const addIssue = (id, entity_type, entity_id, issue_code, severity, details) => {
    if (issues.some((x) => x.id === id)) return;
    issues.push({ id, entity_type, entity_id, issue_code, severity, status: 'open', details });
  };

  // ---------- families / cycles / collections ----------
  const familyByCode = new Map();
  for (const f of authorities.examFamilies ?? []) {
    familyByCode.set(f.id, f);
    rows.exam_families.push({ code: f.id, name: f.nameFa ?? f.id, status: 'active' });
  }
  const authorityCycleByFamilyYear = new Map();
  for (const c of authorities.cycles ?? []) {
    const y = yearFromText(c.yearFa);
    if (c.familyId) {
      if (!familyByCode.has(c.familyId)) {
        familyByCode.set(c.familyId, { id: c.familyId, nameFa: c.familyId, status: 'active', authorityId: null, levelId: null });
        rows.exam_families.push({ code: c.familyId, name: c.familyId, status: 'active' });
      }
      if (y) authorityCycleByFamilyYear.set(`${c.familyId}|${y}`, c);
    }
  }

  const collectionsById = new Map();
  const scopeToCollection = new Map();
  const examFileToCollection = new Map();
  for (const scope of lessonsDoc.scopes ?? []) {
    const collectionId = scope.collectionId || scope.scopeId;
    scopeToCollection.set(scope.scopeId, collectionId);
    if (scope.examFile) examFileToCollection.set(scope.examFile.replace(/\\/g, '/'), collectionId);
    if (collectionsById.has(collectionId)) continue;
    let titleFa = scope.titleFa;
    let officialCode = null;
    let status = 'provisional';
    if (scope.examFile) {
      try {
        const exam = await readJson(scope.examFile);
        titleFa = exam.titleFa || exam.id || titleFa;
        officialCode = exam.officialCode ?? null;
        status = statusForExam(exam.status);
      } catch { /* ignore */ }
    }
    const row = {
      id: collectionId,
      family_code: scope.familyId,
      level_code: scope.levelId?.replace('level.', '') ?? null,
      official_code: officialCode,
      title_fa: titleFa || collectionId,
      kind: collectionId.startsWith('collection.') ? 'collection' : 'exam_scope',
      status,
      metadata: { scopeId: scope.scopeId, relKey: scope.relKey ?? null, examKey: scope.examKey ?? null, examFile: scope.examFile ?? null },
    };
    collectionsById.set(collectionId, row);
    rows.exam_collections.push(row);
  }

  const examScripts = [];
  for (const relFile of examFileToCollection.keys()) {
    const collectionId = examFileToCollection.get(relFile);
    try {
      const exam = await readJson(relFile);
      examScripts.push({ relFile, collectionId, exam });
      const row = collectionsById.get(collectionId);
      if (row) {
        row.title_fa = exam.titleFa || row.title_fa;
        row.official_code = exam.officialCode ?? row.official_code;
        row.status = statusForExam(exam.status);
      }
    } catch { /* ignore */ }
  }

  // cycles from editions + exam docs + authorities
  const cycleMap = new Map();
  const ensureCycle = (familyId, year, { authorityId = null, status = 'provisional', cycleLabel = null, sourceIds = [] } = {}) => {
    if (!familyId || !year) return null;
    if (!familyByCode.has(familyId)) {
      familyByCode.set(familyId, { id: familyId, nameFa: familyId });
      rows.exam_families.push({ code: familyId, name: familyId, status: 'active' });
    }
    const id = cycleIdFor(familyId, year);
    if (!cycleMap.has(id)) {
      const auth = authorityCycleByFamilyYear.get(`${familyId}|${year}`);
      const row = {
        id, family_code: familyId,
        authority_id: authorityId || familyByCode.get(familyId)?.authorityId || null,
        level_code: familyByCode.get(familyId)?.levelId?.replace('level.', '') ?? null,
        year_label: year,
        cycle_label: cycleLabel || String(year),
        status: auth ? statusForExam(auth.status ?? 'official_verified') : status,
        source_ids: sourceIds,
        metadata: {},
      };
      cycleMap.set(id, row);
      rows.exam_cycles.push(row);
    }
    return id;
  };
  for (const c of authorities.cycles ?? []) {
    const y = yearFromText(c.yearFa);
    if (c.familyId && y) {
      const id = ensureCycle(c.familyId, y, { status: statusForExam(c.status ?? 'official_verified'), cycleLabel: c.yearFa });
      const row = cycleMap.get(id);
      if (row && c.id) row.metadata = { ...row.metadata, authorityCycleId: c.id };
    }
  }

  const editionRows = new Map();
  for (const edition of editionsDoc.editions ?? []) {
    const collectionId = edition.collectionId || edition.scopeId || scopeToCollection.get(edition.scopeId);
    if (!collectionId || !collectionsById.has(collectionId)) continue;
    const cycleId = ensureCycle(edition.familyId, edition.examYear, { status: statusForExam(edition.status) });
    if (cycleId) {
      editionRows.set(`${collectionId}|${cycleId}`, {
        collection_id: collectionId,
        cycle_id: cycleId,
        edition_id: edition.id,
        exam_year: edition.examYear ?? null,
        status: statusForExam(edition.status),
        metadata: {
          officialCode: edition.officialCode ?? null,
          titleFa: edition.titleFa ?? null,
          bookletCount: edition.booklets?.length ?? 0,
          sourceFiles: edition.sourceFiles ?? [],
          questionCoverage: edition.questionCoverage ?? null,
        },
      });
    }
  }
  for (const examScript of examScripts) {
    const { exam, collectionId } = examScript;
    const year = yearFromText(exam.cycleData1406?.yearFa) ?? yearFromText(exam.cycleId) ?? yearFromText(exam.cycleFa) ?? yearFromText(exam.baselineCycle);
    if (year) {
      const custom = exam.cycleData1406?.cycleId;
      if (custom) {
        const familyId = exam.familyId || collectionsById.get(collectionId)?.family_code;
        ensureCycle(familyId, year, { status: statusForExam(exam.cycleData1406?.status ?? exam.status), cycleLabel: exam.cycleData1406?.yearFa });
      } else {
        ensureCycle(exam.familyId, year, { status: statusForExam(exam.status), cycleLabel: exam.cycleFa ?? null });
      }
    }
  }
  // Collapse cycle rows by id (ensureCycle may create duplicate when called earlier via authorities)
  const cycleDedup = new Map();
  for (const c of rows.exam_cycles) {
    if (!cycleDedup.has(c.id)) cycleDedup.set(c.id, c);
    else {
      const prev = cycleDedup.get(c.id);
      prev.metadata = { ...prev.metadata, ...c.metadata };
      if (prev.status === 'provisional' && c.status !== 'provisional') prev.status = c.status;
    }
  }
  rows.exam_cycles = sortRows([...cycleDedup.values()], 'id');

  // ---------- subjects / fields / bundles / combinations / coefficients from exam.json ----------
  const subjectRows = new Map();
  const fieldRows = new Map();
  const bundleRows = new Map();
  const combRows = new Map();
  const combBundleLinks = new Set();
  const coeffRows = new Map();

  const upsertSubject = ({ collectionId, cycleId, ref, titleFa, officialNo, coefficient, status, sourceIds }) => {
    if (!collectionId || !collectionsById.has(collectionId) || !ref) return;
    const id = `esub.${collectionId}.${cycleId ? cycleId.split('.').slice(-1)[0] : 'base'}.${ref}`.replace(/\s+/g, '-');
    const existing = subjectRows.get(id);
    if (existing) {
      if (titleFa && (!existing.title_fa || existing.title_fa === ref)) existing.title_fa = titleFa;
      if (officialNo != null) existing.official_no = officialNo;
      if (typeof coefficient === 'number') {
        if (existing.coefficient != null && existing.coefficient !== coefficient) {
          existing.coefficient_state = 'conflicting';
          addIssue(`dqi.coeff.${id}`, 'exam_collection_subjects', id, 'conflicting_coefficient', 'high', { existing: existing.coefficient, incoming: coefficient });
        } else {
          existing.coefficient = coefficient;
          existing.coefficient_state = 'official';
        }
      }
      existing.status = existing.status === 'official_verified' ? existing.status : status?.(existing.status) ?? existing.status;
      existing.source_ids = [...new Set([...(existing.source_ids ?? []), ...(sourceIds ?? [])])];
      return;
    }
    const row = {
      id, collection_id: collectionId, cycle_id: cycleId ?? null,
      subject_ref: ref, title_fa: titleFa || ref,
      official_no: officialNo ?? null,
      coefficient: typeof coefficient === 'number' ? coefficient : null,
      coefficient_state: typeof coefficient === 'number' ? 'official' : 'missing',
      status: status ?? 'provisional',
      source_ids: sourceIds ?? [],
    };
    subjectRows.set(id, row);
  };

  for (const { relFile, collectionId, exam } of examScripts) {
    const familyId = exam.familyId || collectionsById.get(collectionId)?.family_code;
    const annualYear = yearFromText(exam.cycleData1406?.yearFa) ?? yearFromText(exam.cycleId) ?? yearFromText(exam.cycleFa) ?? yearFromText(exam.baselineCycle);
    const cycle1406 = exam.cycleData1406 ? cycleIdFor(familyId, yearFromText(exam.cycleData1406.yearFa) ?? 1406) : null;
    const baseCycle = cycleIdFor(familyId, annualYear);
    const evidenceIds = exam.evidenceIds ?? [];

    // subjects top-level
    for (const s of exam.subjects ?? []) {
      upsertSubject({ collectionId, cycleId: baseCycle, ref: s.id, titleFa: s.titleFa, officialNo: s.n ?? s.officialNo, coefficient: s.coefficient, status: statusForExam(exam.status), sourceIds: [...evidenceIds, relFile] });
    }
    // cycleData1406 subjects
    for (const s of exam.cycleData1406?.subjects ?? []) {
      upsertSubject({ collectionId, cycleId: cycle1406, ref: s.subjectId || s.id, titleFa: s.titleFa, officialNo: s.officialNo, coefficient: s.coefficient, status: statusForExam(s.status ?? exam.cycleData1406?.status), sourceIds: [...(s.evidenceIds ?? []), relFile] });
    }
    // subject coefficient arrays (top-level and 1406)
    for (const [coeffList, cyc] of [[exam.examSubjectCoefficients, baseCycle], [exam.cycleData1406?.examSubjectCoefficients, cycle1406]]) {
      for (const s of coeffList ?? []) {
        upsertSubject({ collectionId, cycleId: cyc, ref: s.subjectRefId || s.id, titleFa: s.titleFa, officialNo: s.officialNo, coefficient: s.coefficient, status: 'official_verified', sourceIds: [...evidenceIds, relFile] });
      }
    }
    // fields from examFields and cycleData1406.examFields
    for (const [fieldList, cyc] of [[exam.examFields, baseCycle], [exam.cycleData1406?.examFields, cycle1406]]) {
      for (const f of fieldList ?? []) {
        if (!f?.id) continue;
        fieldRows.set(f.id, {
          id: f.id, collection_id: collectionId, cycle_id: cyc ?? null,
          official_field_no: f.officialFieldNo ?? f.officialRowNumber ?? null,
          title_fa: f.titleFa || f.id,
          combination_code: f.coefficientCode ?? f.combinationCode ?? null,
          combination_ref: f.combinationId ?? null,
          status: statusForExam(f.status ?? exam.status),
          specializations: f.specializations ?? [],
          source_ids: [...(f.evidenceIds ?? []), relFile],
        });
        for (const s of f.subjects ?? []) {
          upsertSubject({ collectionId, cycleId: cyc, ref: s.id, titleFa: s.titleFa, officialNo: s.officialNo, coefficient: s.coefficient, status: statusForExam(s.status ?? f.status), sourceIds: [...(s.evidenceIds ?? []), relFile] });
        }
      }
    }
    // bundles
    const bundles1405Raw = exam.courseBundles1405;
    const bundles1405 = Array.isArray(bundles1405Raw)
      ? bundles1405Raw
      : bundles1405Raw && typeof bundles1405Raw === 'object'
        ? Object.entries(bundles1405Raw).map(([officialNo, components]) => ({
            id: `courseBundle.${collectionId}.1405.${officialNo}`,
            officialNo: Number(officialNo),
            titleFa: (Array.isArray(components) ? components : [String(components)]).join('، '),
            components: Array.isArray(components) ? components : [String(components)],
            status: 'needs_review',
            evidenceIds: [`${relFile}#courseBundles1405.${officialNo}`],
          }))
        : [];
    for (const [bundleList, cyc] of [[exam.courseBundles, baseCycle], [exam.cycleData1406?.courseBundles, cycle1406], [bundles1405, cycleIdFor(familyId, 1405)]]) {
      for (const b of Array.isArray(bundleList) ? bundleList : []) {
        if (!b?.id) continue;
        bundleRows.set(b.id, {
          id: b.id, collection_id: collectionId, cycle_id: cyc ?? null,
          official_no: b.officialNo ?? null, title_fa: b.titleFa || b.id,
          components: b.components ?? [],
          status: statusForExam(b.status ?? exam.status),
          source_ids: [...(b.evidenceIds ?? []), relFile],
        });
      }
    }
    // combinations
    const combos1405 = Array.isArray(exam.combinations1405)
      ? exam.combinations1405.map((c) => ({
          id: c.id ?? `combination.${collectionId}.1405.${c.officialCode ?? c.code ?? 'unknown'}`,
          officialCode: String(c.officialCode ?? c.code ?? 'unknown'),
          courseBundleIds: c.courseBundleIds ?? [],
          status: statusForExam(c.status ?? c.verification ?? 'needs_review'),
          evidenceIds: [`${relFile}#combinations1405.${c.officialCode ?? c.code ?? 'unknown'}`],
          titles: c.titles ?? [],
        }))
      : [];
    for (const [combList, cyc] of [[exam.combinations, baseCycle], [exam.cycleData1406?.combinations, cycle1406], [combos1405, cycleIdFor(familyId, 1405)]]) {
      for (const c of Array.isArray(combList) ? combList : []) {
        if (!c?.id) continue;
        combRows.set(c.id, {
          id: c.id, collection_id: collectionId, cycle_id: cyc ?? null,
          official_code: String(c.officialCode ?? c.code ?? c.id),
          course_bundle_ids: c.courseBundleIds ?? [],
          status: statusForExam(c.status ?? 'needs_review'),
          source_ids: [...(c.evidenceIds ?? []), relFile],
        });
        for (const bid of c.courseBundleIds ?? []) combBundleLinks.add(`${c.id}\u0000${bid}`);
      }
    }
    // coefficient profiles
    for (const p of exam.cycleData1406?.coefficientProfiles ?? []) {
      if (!p?.id) continue;
      coeffRows.set(p.id, {
        id: p.id, collection_id: collectionId, cycle_id: cycle1406 ?? null,
        official_code: String(p.officialCode ?? p.code ?? p.id),
        coefficient_by_subject_no: p.coefficientBySubjectNo ?? {},
        status: statusForExam(p.status ?? exam.status),
        source_ids: [...(p.evidenceIds ?? []), relFile],
      });
    }
  }

  rows.exam_collection_cycles = sortRows([...editionRows.values()], 'collection_id');
  rows.exam_collection_subjects = sortRows([...subjectRows.values()], 'id');
  rows.exam_fields = sortRows([...fieldRows.values()], 'id');
  rows.exam_collection_bundles = sortRows([...bundleRows.values()], 'id');
  rows.exam_collection_combinations = sortRows([...combRows.values()], 'id');
  rows.exam_coefficient_profiles = sortRows([...coeffRows.values()], 'id');
  rows.exam_collection_combination_bundles = sortRows([...combBundleLinks].map((k) => {
    const [combination_id, bundle_id] = k.split('\u0000');
    return { combination_id, bundle_id };
  }), 'combination_id').filter((l) => bundleRows.has(l.bundle_id) && combRows.has(l.combination_id));

  // ---------- logical sources / source assets / aliases ----------
  for (const ls of manifest.logicalSources ?? []) {
    let status = ls.status;
    if (status === 'present_single_format' || status === 'present_multiple_formats') {
      status = ls.pendingReview ? 'needs_human_review' : status;
    }
    rows.logical_sources.push({
      id: ls.id, kind: ls.kind, title: ls.titleFa ?? null,
      exam_level: normalizeExamLevel(ls.examLevel), exam_year: ls.examYear ?? null,
      official_code: ls.officialCode ?? null,
      collection_id: ls.collectionId && collectionsById.has(ls.collectionId) ? ls.collectionId : null,
      edition_id: ls.editionId ?? null,
      confidence: ls.confidence ?? null,
      formats: ls.formats ?? {},
      present_formats: ls.presentFormats ?? Object.keys(ls.formats ?? {}),
      status: ['present_single_format','present_multiple_formats','missing_all_formats','partial_or_incomplete','unreadable','conflicting_representations','ingested_unverified','ingested_verified','needs_human_review'].includes(status) ? status : 'needs_human_review',
      evidence: ls.evidence ?? [],
    });
  }
  for (const missing of manifest.missingLogicalSources ?? []) {
    if (rows.logical_sources.some((x) => x.id === missing.id)) continue;
    rows.logical_sources.push({
      id: missing.id, kind: missing.kind, title: missing.titleFa ?? null,
      exam_level: normalizeExamLevel(missing.examLevel), exam_year: missing.examYear ?? null,
      official_code: missing.officialCode ?? null, collection_id: null, edition_id: missing.editionId ?? null,
      confidence: 0.5, formats: {}, present_formats: [], status: 'missing_all_formats', evidence: missing.evidence ?? [],
    });
  }

  const assetBySha = new Map();
  const fileEntries = manifest.files ?? [];
  const entryByPath = new Map(fileEntries.map((e) => [e.path, e]));
  const chooseCanonicalAssetEntry = (entriesForSha) => {
    const rank = (e) => {
      if (e.removedFromRepo && e.pdfDisposition === 'archive_duplicate') return 1; // پشتیبان آرشیو
      if (e.scope === 'generated_artifact') return 4;
      if (e.formatFamily === 'word') return 0;
      return 2;
    };
    return [...entriesForSha].sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path, 'en'))[0];
  };
  for (const entry of fileEntries) {
    if (entry.excludedFromMigration || entry.scope === 'generated_artifact' || !entry.sha256) continue;
    if (!assetBySha.has(entry.sha256)) {
      const siblings = fileEntries.filter((e) => e.sha256 === entry.sha256 && !e.excludedFromMigration);
      const canon = chooseCanonicalAssetEntry(siblings);
      const assetId = `asset.${entry.sha256.slice(0, 20)}`;
      const isArchived = Boolean(canon.archivedPath);
      const row = {
        id: assetId,
        sha256: entry.sha256,
        logical_source_id: entry.logicalSourceId && rows.logical_sources.some((l) => l.id === entry.logicalSourceId) ? entry.logicalSourceId : null,
        original_path: canon.path,
        archived_path: canon.archivedPath ?? null,
        storage_kind: isArchived ? 'local_archive' : 'repo',
        format: canon.formatFamily,
        true_type: canon.trueType,
        size_bytes: canon.size,
        mtime: canon.mtime,
        readability: canon.readability,
        extraction_method: canon.extractionMethod,
        language: canon.language,
        rights_status: canon.rights,
        duplicate_class: canon.duplicateClass,
        duplicate_of_asset_id: null,
        archived_or_removed: Boolean(canon.removedFromRepo),
        metadata: {
          counts: canon.counts ?? {},
          evidence: canon.evidence ?? [],
          familyConfidence: canon.familyConfidence ?? null,
          pdfDisposition: canon.pdfDisposition ?? null,
          pdfReason: canon.pdfReason ?? null,
          isCanonicalPhysicalAsset: true,
        },
      };
      assetBySha.set(entry.sha256, row);
      rows.source_assets.push(row);
    } else {
      const canonicalRow = assetBySha.get(entry.sha256);
      canonicalRow.metadata = {
        ...canonicalRow.metadata,
        aliases: [...new Set([...(canonicalRow.metadata.aliases ?? []), entry.path])],
      };
    }
  }
  for (const asset of rows.source_assets) {
    for (const alias of asset.metadata.aliases ?? []) {
      rows.source_asset_aliases.push({ asset_id: asset.id, alias_path: alias, alias_type: 'binary_duplicate_path', sha256: asset.sha256 });
    }
    delete asset.metadata.aliases;
  }
  rows.source_assets = sortRows(rows.source_assets, 'id');
  rows.source_asset_aliases = sortRows(rows.source_asset_aliases, 'alias_path');

  const assetIdForPath = (relPath) => {
    const e = entryByPath.get(relPath);
    if (!e?.sha256) return null;
    return assetBySha.get(e.sha256)?.id ?? null;
  };

  // ---------- topics از lessons ----------
  const lessonIds = new Set((lessonsDoc.lessons ?? []).map((l) => l.id));
  for (const lesson of lessonsDoc.lessons ?? []) {
    if (!lesson?.id) continue;
    rows.topics.push({
      id: lesson.id,
      code: lesson.officialMeta?.officialNo != null ? String(lesson.officialMeta.officialNo) : null,
      title_fa: lesson.titleFa || lesson.id,
      parent_id: lesson.parentId && lessonIds.has(lesson.parentId) ? lesson.parentId : null,
      kind: lesson.kind || 'lesson',
      scope_id: lesson.scopeId ?? null,
      collection_id: lesson.collectionId && collectionsById.has(lesson.collectionId) ? lesson.collectionId : (lesson.scopeId && collectionsById.has(lesson.scopeId) ? lesson.scopeId : null),
      status: lesson.status ?? 'provisional',
      metadata: { officialMeta: lesson.officialMeta ?? null, aliases: lesson.aliases ?? [], topicGroupId: lesson.topicGroupId ?? null, sourceEntityId: lesson.sourceEntityId ?? null },
    });
  }

  // ---------- canonical questions از بانک‌ها ----------
  const registry = await readJson('apps/worker/src/data/canonical-question-registry.json');
  const registryExamById = new Map();
  for (const r of registry.records ?? []) {
    if (r.examLevel) registryExamById.set(r.questionId, r);
  }
  const arshadBank = await readJson('content/questions/bank-official_traced_arshad.json');
  const phdBound = await readJson('content/questions/bank-official_traced_phd.json');
  const quarantineBank = await readJson('content/questions/bank-quarantine.json');
  const bankSources = [
    { data: arshadBank, file: 'content/questions/bank-official_traced_arshad.json', ls: 'ls.bank.official_traced_arshad', tier: 'arshad', quarantine: false },
    { data: phdBound, file: 'content/questions/bank-official_traced_phd.json', ls: 'ls.bank.official_traced_phd', tier: 'phd', quarantine: false },
    { data: quarantineBank, file: 'content/questions/bank-quarantine.json', ls: 'ls.bank.quarantine', tier: 'quarantine', quarantine: true },
  ];
  const canonicalIds = new Map();
  const bankQuestionById = new Map();
  const duplicateBankIds = [];
  for (const source of bankSources) {
    const assetId = assetIdForPath(source.file);
    for (const q of source.data.questions ?? []) {
      if (!q?.id) continue;
      if (canonicalIds.has(q.id)) {
        duplicateBankIds.push({ id: q.id, first: canonicalIds.get(q.id), duplicate: source.file });
        addIssue(`dqi.dupbank.${q.id}`, 'canonical_questions', q.id, 'duplicate_question_id_in_banks', 'high', { first: canonicalIds.get(q.id), duplicate: source.file });
        continue;
      }
      canonicalIds.set(q.id, source.file);
      const reg = registryExamById.get(q.id);
      const options = Array.isArray(q.options) ? q.options : [];
      const correctOption = Number.isInteger(q.correctOption) ? q.correctOption : null;
      const verification = source.quarantine
        ? 'needs_review'
        : reg ? mapRegistryStatus(reg.status) : (q.verificationStatus?.includes('official') ? 'verified' : 'needs_review');
      const answerState = source.quarantine ? 'quarantined' : correctOption == null ? 'missing' : 'present';
      const qRow = {
        id: q.id,
        original_text: q.questionText ?? '',
        normalized_text: normalizeFaText(q.questionText ?? ''),
        content_fingerprint: contentFingerprint(q.questionText ?? '', options, correctOption),
        options,
        correct_option: correctOption,
        answer_state: answerState,
        explanation_text: q.explanation ?? null,
        trap_note: q.trapNote ?? null,
        question_type: q.questionType ?? null,
        source_node_id: q.sourceNodeId ?? null,
        source_reference: q.sourceReference ?? null,
        exam_level: normalizeExamLevel(q.examLevel),
        course_id: q.courseId ?? null,
        verification_status: verification,
        review_status: q.reviewStatus ?? reg?.reviewStatus ?? 'needs_review',
        rights_status: q.copyrightStatus ?? reg?.rightsStatus ?? null,
        visibility_status: source.quarantine ? 'quarantined' : 'operational',
        registry_status: reg?.status ?? (source.quarantine ? 'quarantined' : 'not_in_registry'),
        metadata: {
          tier: q.tier ?? source.tier,
          examYear: q.examYear ?? null,
          bookletCode: q.bookletCode ?? null,
          bookletQuestionNumber: q.bookletQuestionNumber ?? null,
          courseSectionId: q.courseSectionId ?? null,
          expectedTimeMs: q.expectedTimeMs ?? null,
          difficulty: q.difficulty ?? null,
          cognitiveLevel: q.cognitiveLevel ?? null,
          verificationStatusRaw: q.verificationStatus ?? null,
          registryRecordVersion: reg?.recordVersion ?? null,
          registrySource: reg?.source ?? null,
          registryUsagePolicy: reg?.usagePolicy ?? null,
          registryContentOrigin: reg?.contentOrigin ?? null,
          bankFile: source.file,
        },
      };
      rows.canonical_questions.push(qRow);
      bankQuestionById.set(q.id, { q, source });

      rows.source_evidence.push({
        id: `sev.q.${q.id}`,
        logical_source_id: source.ls,
        source_asset_id: assetId,
        entity_type: 'canonical_question',
        entity_id: q.id,
        evidence_kind: source.quarantine ? 'textbook_quarantine_bank' : 'booklet_question_trace',
        locator: {
          bank: source.file,
          examLevel: q.examLevel ?? null,
          examYear: q.examYear ?? null,
          bookletCode: q.bookletCode ?? null,
          questionNumber: q.bookletQuestionNumber ?? null,
          sourceNodeId: q.sourceNodeId ?? null,
          sourceReference: q.sourceReference ?? null,
          registryLocator: reg?.source?.locator ?? null,
        },
        excerpt: q.sourceReference ?? null,
        confidence: verification === 'verified' ? 0.95 : verification === 'provisional' ? 0.7 : 0.4,
        verification_status: verification,
      });

      if (correctOption != null) {
        rows.answer_keys.push({
          id: `ak.${q.id}`,
          question_id: q.id,
          correct_option: correctOption,
          options_accepted: [],
          key_source: source.ls,
          source_evidence_id: `sev.q.${q.id}`,
          verification_status: verification,
          conflict_flag: false,
          conflict_note: null,
        });
      } else if (!source.quarantine) {
        addIssue(`dqi.noanswer.${q.id}`, 'canonical_questions', q.id, 'missing_answer_key', 'normal', { bank: source.file, sourceReference: q.sourceReference ?? null });
      }
      if (q.explanation || q.trapNote) {
        rows.explanations.push({
          id: `exp.${q.id}`,
          question_id: q.id,
          explanation_text: q.explanation ?? null,
          trap_note: q.trapNote ?? null,
          explanation_status: verification === 'verified' ? 'provisional' : 'needs_review',
          version: 1,
          source: q.sourceReference ?? source.file,
          source_evidence_id: `sev.q.${q.id}`,
        });
      }
      if (source.quarantine) {
        addIssue(`dqi.quarantine.${q.id}`, 'canonical_questions', q.id, 'quarantined_question', 'high', { reason: 'در بانک قرنطینه؛ خارج از استفادهٔ عملیاتی', sourceReference: q.sourceReference ?? null });
      }
      if (!reg && !source.quarantine) {
        addIssue(`dqi.notinreg.${q.id}`, 'canonical_questions', q.id, 'question_not_in_registry', 'normal', { bank: source.file, examLevel: q.examLevel ?? null, examYear: q.examYear ?? null });
      }
    }
  }
  rows.canonical_questions = sortRows(rows.canonical_questions, 'id');

  // dedup detection (فقط گزارش، بدون ادغام خودکار)
  const fpGroups = new Map();
  for (const q of rows.canonical_questions) {
    if (!fpGroups.has(q.content_fingerprint)) fpGroups.set(q.content_fingerprint, []);
    fpGroups.get(q.content_fingerprint).push(q.id);
  }
  for (const [fp, ids] of fpGroups) {
    if (ids.length < 2) continue;
    const sorted = [...ids].sort();
    addIssue(`dqi.fp.${fp.slice(0, 16)}`, 'canonical_questions', sorted[0], 'duplicate_fingerprint_candidate', 'normal', {
      fingerprint: fp,
      questionIds: sorted,
      mergePolicy: 'no_auto_merge_requires_review',
    });
  }

  // ---------- appearances from question-placement ----------
  const collectionFamily = (collectionId) => collectionsById.get(collectionId)?.family_code ?? null;
  for (const rec of placementDoc.records ?? []) {
    if (!rec?.questionId || !bankQuestionById.has(rec.questionId)) {
      if (rec?.questionId) addIssue(`dqi.app.missingq.${rec.questionId}`, 'question_appearances', rec.questionId, 'placement_without_canonical_question', 'high', { placement: rec });
      continue;
    }
    const collectionId = rec.collectionId && collectionsById.has(rec.collectionId) ? rec.collectionId : null;
    const familyId = collectionId ? collectionFamily(collectionId) : (String(rec.examLevel).toLowerCase().includes('doctor') ? 'family.phd-msrt' : rec.examSetCode === '1142' ? 'family.master-msrt' : null);
    const cycleId = familyId && rec.examYear ? ensureCycle(familyId, rec.examYear) : null;
    if (!collectionId) {
      addIssue(`dqi.app.unresolvedcollection.${rec.questionId}`, 'question_appearances', rec.questionId, 'unresolved_collection', 'normal', {
        collectionReason: rec.collectionReason ?? null, collectionResolution: rec.collectionResolution ?? null, examYear: rec.examYear, examSetCode: rec.examSetCode,
      });
    }
    const entryStatus = rec.placementStatus === 'single_lesson' || rec.placementStatus === 'multi_lesson_range' ? 'verified' : 'pending_review';
    rows.question_appearances.push({
      id: appearanceIdFor({
        questionId: rec.questionId,
        examYear: rec.examYear ?? null,
        examSetCode: rec.examSetCode ?? null,
        bookletControlCode: rec.bookletControlCode ?? null,
        bookletQuestionNumber: rec.bookletQuestionNumber ?? null,
        examEditionId: rec.examEditionId ?? null,
      }),
      question_id: null,
      canonical_question_id: rec.questionId,
      event_version_id: null,
      year_label: rec.examYear != null ? String(rec.examYear) : null,
      booklet_code: rec.bookletControlCode ?? null,
      question_number: rec.bookletQuestionNumber ?? null,
      section_label: rec.primaryLessonId ?? null,
      source_id: null,
      source_version_id: null,
      entry_status: entryStatus,
      created_by: 'scripts/ingestion/load-exam-content.mjs',
      collection_id: collectionId,
      cycle_id: cycleId,
      exam_edition_id: rec.examEditionId ?? null,
      exam_level: normalizeExamLevel(rec.examLevel),
      exam_year: rec.examYear ?? null,
      exam_set_code: rec.examSetCode ?? null,
      booklet_control_code: rec.bookletControlCode ?? null,
      primary_lesson_id: rec.primaryLessonId ?? null,
      lesson_ids: rec.lessonIds ?? [],
      placement_status: rec.placementStatus ?? null,
      source_asset_id: assetIdForPath(bankQuestionById.get(rec.questionId).source.file),
      source_evidence_id: `sev.q.${rec.questionId}`,
      provenance: {
        identitySource: rec.identitySource ?? null,
        rangeId: rec.rangeId ?? null,
        bookletId: rec.bookletId ?? null,
        sectionOrdinal: rec.sectionOrdinal ?? null,
        bundleLessonId: rec.bundleLessonId ?? null,
        matchMethod: rec.matchMethod ?? null,
        unmatchedParts: rec.unmatchedParts ?? [],
        path: rec.path ?? null,
        registryProvenance: rec.provenance ?? null,
        mergeReason: 'stable_registry_question_id',
      },
    });
    const topicIds = new Set();
    if (rec.primaryLessonId) topicIds.add(rec.primaryLessonId);
    for (const lid of rec.lessonIds ?? []) topicIds.add(lid);
    for (const tid of topicIds) {
      if (!lessonIds.has(tid)) {
        addIssue(`dqi.topicmissing.${rec.questionId}.${tid}`, 'question_topics', rec.questionId, 'topic_not_found', 'normal', { topicId: tid });
        continue;
      }
      rows.question_topics.push({
        question_id: rec.questionId,
        topic_id: tid,
        relation_kind: tid === rec.primaryLessonId ? 'primary' : 'secondary',
        confidence: null,
        source: 'content/exam-map/taxonomy/question-placement.json',
      });
    }
  }
  // appearances for bank questions that have complete booklet evidence but no placement record
  const placedQuestionIds = new Set(rows.question_appearances.map((a) => a.canonical_question_id));
  for (const { q, source } of bankQuestionById.values()) {
    if (placedQuestionIds.has(q.id)) continue;
    if (q.bookletCode && Number.isInteger(q.bookletQuestionNumber) && q.examYear) {
      const familyId = normalizeExamLevel(q.examLevel) === 'doctorate' ? 'family.phd-msrt' : q.examLevel === 'master' || String(q.examLevel).includes('ارشد') ? 'family.master-msrt' : null;
      const cycleId = familyId ? ensureCycle(familyId, q.examYear) : null;
      rows.question_appearances.push({
        id: appearanceIdFor({
          questionId: q.id,
          examYear: q.examYear,
          examSetCode: null,
          bookletControlCode: q.bookletCode ?? null,
          bookletQuestionNumber: q.bookletQuestionNumber,
          examEditionId: null,
        }), question_id: null, canonical_question_id: q.id,
        event_version_id: null, year_label: String(q.examYear), booklet_code: q.bookletCode ?? null,
        question_number: q.bookletQuestionNumber ?? null, section_label: q.courseId ?? null,
        source_id: null, source_version_id: null, entry_status: 'pending_review',
        created_by: 'scripts/ingestion/load-exam-content.mjs',
        collection_id: null, cycle_id: cycleId, exam_edition_id: null,
        exam_level: normalizeExamLevel(q.examLevel), exam_year: q.examYear,
        exam_set_code: null, booklet_control_code: q.bookletCode ?? null,
        primary_lesson_id: null, lesson_ids: [], placement_status: 'bank_only_unverified',
        source_asset_id: assetIdForPath(source.file), source_evidence_id: `sev.q.${q.id}`,
        provenance: { mergeReason: 'bank_booklet_fields_without_registry_placement', bank: source.file },
      });
    } else if (!source.quarantine) {
      addIssue(`dqi.unplaced.${q.id}`, 'canonical_questions', q.id, 'no_verified_appearance', 'low', { bank: source.file, examLevel: q.examLevel ?? null });
    }
  }
  rows.question_appearances = sortRows(rows.question_appearances, 'id');
  rows.question_topics = sortRows(rows.question_topics, 'question_id');

  // ---------- flashcards از منبع TypeScript ----------
  try {
    const fcMod = await import(pathToFileURL(abs('src/data/flashcards.ts')).href);
    const cards = Array.isArray(fcMod.FLASHCARDS) ? fcMod.FLASHCARDS : [];
    const tagTopicIds = new Map();
    for (const card of cards) {
      if (!card?.id) continue;
      rows.flashcards.push({
        id: card.id, front_text: card.front ?? '', back_text: card.back ?? '',
        extra_text: card.extra ?? null, card_type: card.type ?? null,
        difficulty: card.difficulty ?? null, source: card.source ?? null,
        origin: card.origin ?? null, node_id: card.nodeId ?? null,
        course_id: card.id.split('-')[1] ?? null,
        tags: card.tags ?? [], status: 'provisional',
      });
      for (const tag of card.tags ?? []) {
        const slug = `topic.tag.${Buffer.from(String(tag)).toString('hex').slice(0, 16)}`;
        if (!tagTopicIds.has(tag)) {
          tagTopicIds.set(tag, slug);
          rows.topics.push({
            id: slug, code: null, title_fa: String(tag), parent_id: null, kind: 'flashcard_tag',
            scope_id: 'flashcards', collection_id: null, status: 'provisional',
            metadata: { tag: String(tag), origin: 'src/data/flashcards.ts' },
          });
        }
        rows.flashcard_topics.push({ flashcard_id: card.id, topic_id: slug });
      }
    }
    // Expansion قبلاً در FLASHCARDS ادغام شده؛ اگر کارت تازه‌ای داشت اضافه می‌شود.
    try {
      const expMod = await import(pathToFileURL(abs('src/data/flashcards-expansion.ts')).href);
      for (const card of expMod.FLASHCARD_EXPANSION ?? []) {
        if (!card?.id || rows.flashcards.some((f) => f.id === card.id)) continue;
        rows.flashcards.push({
          id: card.id, front_text: card.front ?? '', back_text: card.back ?? '',
          extra_text: card.extra ?? null, card_type: card.type ?? null,
          difficulty: card.difficulty ?? null, source: card.source ?? null,
          origin: card.origin ?? null, node_id: card.nodeId ?? null, course_id: card.id.split('-')[1] ?? null,
          tags: card.tags ?? [], status: 'provisional',
        });
      }
    } catch { /* optional */ }
  } catch (error) {
    addIssue('dqi.flashcards.import', 'flashcards', null, 'flashcard_source_import_failed', 'high', { error: String(error?.message ?? error) });
  }
  rows.flashcards = sortRows(rows.flashcards, 'id');
  rows.flashcard_topics = sortRows(rows.flashcard_topics, 'flashcard_id');
  rows.topics = sortRows([...new Map(rows.topics.map((t) => [t.id, t])).values()], 'id');

  // ---------- data quality issues از manifest و docx ----------
  for (const doc of docxManifest.documents ?? []) {
    if (!doc.documentStatus || doc.documentStatus === 'canonical') continue;
    const entityId = doc.documentId ?? doc.sourcePath;
    addIssue(`dqi.docx.${entityId}`, 'source_document', doc.sourcePath ?? entityId, `docx_${doc.documentStatus}`, doc.documentStatus === 'identity_conflict' ? 'high' : 'normal', {
      sourcePath: doc.sourcePath ?? null, sourceSha256: doc.sourceSha256 ?? null,
      documentStatus: doc.documentStatus, sourceTier: doc.sourceTier ?? null,
      examYear: doc.examYear ?? null, examSetCode: doc.examSetCode ?? null,
      bookletControlCodes: doc.bookletControlCodes ?? [], identityConfidence: doc.identityConfidence ?? null,
    });
  }
  for (const dup of duplicateBankIds) {
    // issue قبلاً ثبت شده
  }
  rows.data_quality_issues = sortRows(issues, 'id');

  const counts = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.length]));
  counts.duplicateBankIds = duplicateBankIds.length;
  counts.docxDocuments = (docxManifest.documents ?? []).length;
  counts.placementTotal = placementDoc.records?.length ?? 0;
  counts.unplacedQuestions = rows.canonical_questions.length - placedQuestionIds.size;
  return { rows, counts, manifestSummary: manifest.summary };
}
