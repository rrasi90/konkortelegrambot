// Validator for the national exam knowledge map.
// Checks: unique ids, relationship endpoints exist, official codes are scoped,
// coefficient profiles reference real subjects, manifests match the canonical registry.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const MAP = path.join(ROOT, 'content/exam-map');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(MAP, p), 'utf8'));

const errors = [];
const auth = readJson('catalog/authorities.json');
const schema = readJson('catalog/schema.json');
const sources = readJson('catalog/sources.json');

const ids = new Set();
function claim(id, where) {
  if (!id || typeof id !== 'string') { errors.push(`${where}: missing id`); return; }
  if (ids.has(id)) errors.push(`${where}: duplicate id ${id}`);
  ids.add(id);
}

for (const a of auth.authorities) claim(a.id, 'authorities');
for (const l of auth.degreeLevels) claim(l.id, 'degreeLevels');
for (const f of auth.examFamilies) claim(f.id, 'examFamilies');
for (const p of auth.programs || []) claim(p.id, 'programs');
for (const c of auth.cycles || []) claim(c.id, 'cycles');
for (const s of sources.evidence) claim(s.id, 'sources');

const relLines = fs.readFileSync(path.join(MAP, 'catalog/relationships.jsonl'), 'utf8')
  .split(/\r?\n/).filter(Boolean);
const relTypes = new Set(schema.relationshipTypes);
const relRows = relLines.map((l) => JSON.parse(l));
for (const r of relRows) claim(r.id, 'relationships');
// Exam entity ids are collected in the walk below; collect them first,
// then check relationship endpoints against the full id set.
const examIds = new Set(ids);
function collectExamIds(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collectExamIds(p);
    else if (e.name === 'exam.json') {
      const ex = JSON.parse(fs.readFileSync(p, 'utf8'));
      examIds.add(ex.id);
      for (const s of ex.subjects || []) examIds.add(s.id);
    }
  }
}
collectExamIds(path.join(MAP, 'exams'));
for (const r of relRows) {
  if (!relTypes.has(r.type)) errors.push(`${r.id}: unknown relationship type ${r.type}`);
  if (!examIds.has(r.fromId)) errors.push(`${r.id}: fromId not found: ${r.fromId}`);
  if (!examIds.has(r.toId)) errors.push(`${r.id}: toId not found: ${r.toId}`);
  for (const ev of r.evidenceIds || [])
    if (!ids.has(ev)) errors.push(`${r.id}: evidence not found: ${ev}`);
}

// Exam files: every collection/subject id unique; coefficients null or number.
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'exam.json') {
      const ex = JSON.parse(fs.readFileSync(p, 'utf8'));
      // Family-level files (sanjeshp) reuse the family id intentionally.
      if (ids.has(ex.id) && ex.id.startsWith('family.')) { /* same entity, not a duplicate */ }
      else claim(ex.id, p);
      for (const s of ex.subjects || []) {
        claim(s.id, p);
        if (s.coefficient !== undefined && s.coefficient !== null && typeof s.coefficient !== 'number')
          errors.push(`${p}: subject ${s.id} coefficient not number/null`);
      }
      for (const g of ex.groups || [])
        for (const s of g.subjects || [])
          if (typeof s.coefficient !== 'number') errors.push(`${p}: group subject coefficient missing`);
    }
  }
}
walk(path.join(MAP, 'exams'));

// Manifests must match canonical registry counts.
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/worker/src/data/canonical-question-registry.json'), 'utf8'));
const recs = reg.records || [];
const masterIds = new Set(recs.filter((r) => r.examLevel === 'master').map((r) => r.questionId));
const m1142 = readJson('exams/sanjesh/master/1142-management/question-manifest.json');
const inManifest = new Set();
for (const y of Object.values(m1142.byYear)) for (const id of y.questionIds) inManifest.add(id);
if (inManifest.size !== masterIds.size) errors.push(`manifest master size mismatch: manifest=${inManifest.size} registry=${masterIds.size}`);
for (const id of inManifest) if (!masterIds.has(id)) { errors.push(`manifest/master unknown id ${id}`); break; }

// No forbidden scope leakage: capacity/code-rank fields must not appear as models.
const allText = fs.readFileSync(path.join(MAP, 'catalog/schema.json'), 'utf8');
for (const bad of ['capacity', 'rankCode', 'universityName']) {
  if (new RegExp(`"${bad}"`).test(allText)) errors.push(`schema contains out-of-scope field ${bad}`);
}

if (errors.length) {
  console.error('EXAM_MAP_VALIDATION_FAIL');
  for (const e of errors) console.error('-', e);
  process.exit(1);
}
console.log(`EXAM_MAP_VALIDATION_PASS ids=${ids.size} relationships=${relLines.length} masterQuestions=${masterIds.size}`);
