// Fail-closed validation for the national exam map.
import fs from 'node:fs';
import path from 'node:path';

const ROOT=path.resolve(import.meta.dirname,'..','..','..');
const MAP=path.join(ROOT,'content/exam-map');
const readJson=p=>JSON.parse(fs.readFileSync(path.join(MAP,p),'utf8'));
const errors=[];
const known=new Set();
const catalogue=readJson('catalog/authorities.json');
const schema=readJson('catalog/schema.json');
const sources=readJson('catalog/sources.json');
const sourceIds=new Set((sources.evidence||[]).map(x=>x.id));

function register(id,where,allowExisting=false){
 if(!id||typeof id!=='string'){errors.push(where+': missing id');return;}
 if(known.has(id)){if(!allowExisting)errors.push(where+': duplicate id '+id);return;}
 known.add(id);
}
for(const x of catalogue.authorities||[])register(x.id,'authorities');
for(const x of catalogue.degreeLevels||[])register(x.id,'degreeLevels');
for(const x of catalogue.examFamilies||[])register(x.id,'examFamilies');
for(const x of catalogue.programs||[])register(x.id,'programs');
for(const x of catalogue.cycles||[])register(x.id,'cycles');
for(const x of sources.evidence||[])register(x.id,'sources');

const examFiles=[];
function walk(dir){
 for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(dir,ent.name);
  if(ent.isDirectory())walk(p);
  else if(ent.name==='exam.json')examFiles.push(p);
 }
}
walk(path.join(MAP,'exams'));

function collectEntities(value,where){
 if(Array.isArray(value)){value.forEach((v,i)=>collectEntities(v,where+'['+i+']'));return;}
 if(!value||typeof value!=='object')return;
 if(typeof value.id==='string')register(value.id,where,value.id.startsWith('family.'));
 for(const [key,v] of Object.entries(value)){
  if(['questionIds','ids','components','unresolved'].includes(key))continue;
  if(v&&typeof v==='object')collectEntities(v,where+'.'+key);
 }
}
function checkEvidence(value,where){
 if(Array.isArray(value)){value.forEach((v,i)=>checkEvidence(v,where+'['+i+']'));return;}
 if(!value||typeof value!=='object')return;
 for(const [key,v] of Object.entries(value)){
  if(key==='evidenceId'&&typeof v==='string'&&!sourceIds.has(v))errors.push(where+': unknown evidenceId '+v);
  if(key==='evidenceIds'&&Array.isArray(v))for(const id of v)if(!sourceIds.has(id))errors.push(where+': unknown evidence '+id);
  checkEvidence(v,where+'.'+key);
 }
}
const parsedExams=[];
for(const p of examFiles){
 const exam=JSON.parse(fs.readFileSync(p,'utf8'));
 parsedExams.push({path:p,data:exam});
 collectEntities(exam,path.relative(ROOT,p));
 checkEvidence(exam,path.relative(ROOT,p));
}

const relLines=fs.readFileSync(path.join(MAP,'catalog/relationships.jsonl'),'utf8').split(/\r?\n/).filter(Boolean);
const relTypes=new Set(schema.relationshipTypes||[]);
const relationships=relLines.map((line,i)=>{
 try{return JSON.parse(line);}
 catch{errors.push('relationships.jsonl line '+(i+1)+' is invalid JSON');return null;}
}).filter(Boolean);

for(const rel of relationships){
 register(rel.id,'relationships');
 if(!relTypes.has(rel.type))errors.push(rel.id+': unknown relationship type '+rel.type);
 if(!known.has(rel.fromId))errors.push(rel.id+': unknown fromId '+rel.fromId);
 if(!known.has(rel.toId))errors.push(rel.id+': unknown toId '+rel.toId);
 for(const ev of rel.evidenceIds||[])if(!sourceIds.has(ev))errors.push(rel.id+': missing evidence '+ev);
}

const registry=JSON.parse(fs.readFileSync(path.join(ROOT,'apps/worker/src/data/canonical-question-registry.json'),'utf8'));
for(const item of parsedExams){
 const exam=item.data;
 const label=path.relative(ROOT,item.path);
 const cycle=exam.cycleData1406;

 if(cycle&&cycle.subjects&&cycle.subjects.length!==17)errors.push(label+': expected 17 1406 exam subjects');
 if(cycle&&cycle.coefficientProfiles){
  const profiles=cycle.coefficientProfiles;
  const codes=new Set(profiles.map(p=>String(p.officialCode)));
  if(codes.size!==profiles.length)errors.push(label+': duplicate coefficient code');
  for(const profile of profiles){
   const values=Object.values(profile.coefficientBySubjectNo||{});
   if(values.length!==17)errors.push(label+': coefficient profile '+profile.officialCode+' must contain 17 cells');
   for(const value of values)if(value!==null&&(typeof value!=='number'||value<0))errors.push(label+': invalid coefficient in profile '+profile.officialCode);
  }
  for(const field of cycle.examFields||[])if(!codes.has(String(field.coefficientCode)))errors.push(label+': field '+field.id+' references unknown coefficient code '+field.coefficientCode);
  if((cycle.examFields||[]).length!==23)errors.push(label+': expected 23 master 1406 exam fields');
  if(profiles.length!==10)errors.push(label+': expected 10 master 1406 coefficient profiles');
 }
 if(cycle&&cycle.combinations){
  const comboCodes=new Set(cycle.combinations.map(c=>String(c.officialCode)));
  const bundleIds=new Set((cycle.courseBundles||[]).map(b=>b.id));
  for(const combo of cycle.combinations)for(const id of combo.courseBundleIds||[])if(!bundleIds.has(id))errors.push(label+': missing course bundle '+id);
  for(const field of cycle.examFields||[])if(!comboCodes.has(String(field.combinationCode)))errors.push(label+': missing combination '+field.combinationCode);
  if(cycle.combinations.length!==7)errors.push(label+': expected 7 combinations');
  if((cycle.courseBundles||[]).length!==9)errors.push(label+': expected 9 course bundles');
  if((cycle.examFields||[]).length!==18)errors.push(label+': expected 18 management PhD exam fields');
 }
 if(exam.combinations&&exam.courseBundles&&exam.examFields){
  const comboCodes=new Set(exam.combinations.map(c=>String(c.officialCode)));
  const bundleIds=new Set(exam.courseBundles.map(b=>b.id));
  for(const combo of exam.combinations)for(const id of combo.courseBundleIds||[])if(!bundleIds.has(id))errors.push(label+': missing course bundle '+id);
  for(const field of exam.examFields)if(!comboCodes.has(String(field.combinationCode)))errors.push(label+': missing combination '+field.combinationCode);
 }

 for(const field of exam.examFields||[])for(const subject of field.subjects||[]){
  if(typeof subject.coefficient!=='number'||subject.coefficient<0)errors.push(label+': invalid coefficient for '+subject.id);
 }

 const selector=exam.questionBank&&exam.questionBank.registrySelector;
 if(selector){
  let rows=(registry.records||[]).filter(r=>r.examLevel===selector.examLevel);
  if(selector.examSetCode)rows=rows.filter(r=>String(r.examSetCode)===String(selector.examSetCode));
  if(selector.questionIdPrefix)rows=rows.filter(r=>r.questionId.startsWith(selector.questionIdPrefix));
  if(!selector.examSetCode&&!selector.questionIdPrefix)errors.push(label+': non-restrictive question selector');
  if(selector.examSetCode&&selector.questionIdPrefix)errors.push(label+': selector must use only one of examSetCode or questionIdPrefix');
  if(Array.isArray(exam.bookletControlCodes)){
   if(exam.bookletControlCodes.length===0)errors.push(label+': empty bookletControlCodes');
   if(new Set(exam.bookletControlCodes).size!==exam.bookletControlCodes.length)errors.push(label+': duplicate bookletControlCodes');
   const controlSet=new Set(exam.bookletControlCodes);
   for(const row of rows){
    if(!controlSet.has(row.bookletControlCode))errors.push(label+': selected row '+row.questionId+' control code is not declared in bookletControlCodes');
   }
  }
  if(selector.questionIdPrefix==='q.phdeng'){
   if(!Array.isArray(exam.bookletControlCodes)||exam.bookletControlCodes.length===0)errors.push(label+': q.phdeng selector needs explicit bookletControlCodes');
   for(const row of rows){
    if(row.examSetCode!==null&&row.examSetCode!==undefined)errors.push(label+': q.phdeng row '+row.questionId+' must keep examSetCode null');
   }
  }
  const manifestPath=path.resolve(path.dirname(item.path),exam.questionBank.manifest||'question-manifest.json');
  if(!fs.existsSync(manifestPath))errors.push(label+': question manifest missing');
  else{
   const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
   const actual=Object.values(manifest.byYear||{}).flatMap(y=>y.questionIds||[]).sort();
   const expected=rows.map(r=>r.questionId).sort();
   if(manifest.total!==rows.length||actual.length!==expected.length||actual.some((id,i)=>id!==expected[i]))errors.push(label+': question manifest does not match explicit selector');
  }
 }
}

const flashcardsMain=fs.readFileSync(path.join(ROOT,'src/data/flashcards.ts'),'utf8');
const flashcardsExpansion=fs.readFileSync(path.join(ROOT,'src/data/flashcards-expansion.ts'),'utf8');
function idsFromArray(source,marker,endMarker){
 const start=source.indexOf(marker);
 if(start<0){errors.push('missing flashcard array '+marker);return[];}
 const begin=source.indexOf('[',start);
 const end=source.indexOf(endMarker,begin);
 if(end<0){errors.push('missing flashcard array end '+endMarker);return[];}
 return Array.from(source.slice(begin,end).matchAll(/\bid:\s*['"]([^'"]+)['"]/g),m=>m[1]);
}
const actualCardIds=idsFromArray(flashcardsMain,'export const FLASHCARDS: Flashcard[] = [','...FLASHCARD_EXPANSION')
 .concat(idsFromArray(flashcardsExpansion,'export const FLASHCARD_EXPANSION: Flashcard[] = [','];'));
if(new Set(actualCardIds).size!==actualCardIds.length)errors.push('duplicate flashcard canonical IDs');

const flashcardManifestPath=path.join(MAP,'exams/sanjesh/master/1142-management/flashcard-manifest.json');
if(fs.existsSync(flashcardManifestPath)){
 const fm=JSON.parse(fs.readFileSync(flashcardManifestPath,'utf8'));
 const actual=actualCardIds.slice().sort();
 const listed=(fm.ids||[]).slice().sort();
 if(fm.count!==actual.length||listed.length!==actual.length||listed.some((id,i)=>id!==actual[i]))errors.push('flashcard manifest differs from actual card arrays');
 if(fm.mappingStatus!=='not_fully_exam_or_specialization_mapped')errors.push('flashcard manifest overstates exam-path mapping');
}

// ---------- taxonomy: lessons, placement, coverage gaps ----------
const lessonById=new Map();
let lessonsPayload=null;
try{lessonsPayload=readJson('taxonomy/lessons.json');}
catch{errors.push('taxonomy/lessons.json is missing or invalid');}
let placementPayload=null;
try{placementPayload=readJson('taxonomy/question-placement.json');}
catch{errors.push('taxonomy/question-placement.json is missing or invalid');}
let coverageGaps=null;
try{coverageGaps=readJson('taxonomy/coverage-gaps.json');}
catch{errors.push('taxonomy/coverage-gaps.json is missing or invalid');}

if(lessonsPayload){
 const lessonList=lessonsPayload.lessons||[];
 for(const lesson of lessonList){
  if(!lesson.id||typeof lesson.id!=='string'){errors.push('lessons: missing lesson id');continue;}
  if(known.has(lesson.id))errors.push('lesson id collides with existing entity '+lesson.id);
  if(lessonById.has(lesson.id))errors.push('taxonomy: duplicate lesson id '+lesson.id);
  else lessonById.set(lesson.id,lesson);
  known.add(lesson.id);
  if(!String(lesson.id).startsWith('lesson.'))errors.push(lesson.id+': lesson id must start with lesson.');
  if(!lesson.titleFa||!String(lesson.titleFa).trim())errors.push(lesson.id+': missing titleFa');
  if(!Array.isArray(lesson.aliases)||lesson.aliases.length===0)errors.push(lesson.id+': missing aliases');
  if(!lesson.status)errors.push(lesson.id+': missing status');
  if(!lesson.familyId||!known.has(lesson.familyId))errors.push(lesson.id+': unknown familyId '+lesson.familyId);
  if(lesson.collectionId&&!known.has(lesson.collectionId))errors.push(lesson.id+': unknown collectionId '+lesson.collectionId);
  if(lesson.scopeId&&!known.has(lesson.scopeId))errors.push(lesson.id+': unknown scopeId '+lesson.scopeId);
  for(const ev of lesson.evidenceIds||[])if(!sourceIds.has(ev))errors.push(lesson.id+': unknown evidence '+ev);
 }
 for(const lesson of lessonById.values()){
  if(lesson.parentLessonId){
   const parent=lessonById.get(lesson.parentLessonId);
   if(!parent)errors.push(lesson.id+': missing parent lesson '+lesson.parentLessonId);
   else if(parent.collectionId!==(lesson.collectionId??null))errors.push(lesson.id+': parent lesson in another collection');
  }
  for(const cid of lesson.componentLessonIds||[]){
   const child=lessonById.get(cid);
   if(!child)errors.push(lesson.id+': missing component lesson '+cid);
   else{
    if(child.collectionId!==(lesson.collectionId??null))errors.push(lesson.id+': component in another collection '+cid);
    if(child.scopeId!==lesson.scopeId)errors.push(lesson.id+': component in another scope '+cid);
   }
  }
 }
 const summary=lessonsPayload.summary||{};
 if(summary.total!==lessonList.length)errors.push('lessons summary total mismatch');
 const kindCounts={};
 for(const lesson of lessonById.values())kindCounts[lesson.kind]=(kindCounts[lesson.kind]??0)+1;
 for(const [kind,count] of Object.entries(kindCounts))if((summary.byKind||{})[kind]!==count)errors.push('lessons summary kind mismatch '+kind);
 for(const kind of Object.keys(summary.byKind||{}))if((kindCounts[kind]??0)!==summary.byKind[kind])errors.push('lessons summary extra kind '+kind);
}

if(coverageGaps){
 const families=coverageGaps.families||{};
 const familyIds=new Set((catalogue.examFamilies||[]).map(item=>item.id));
 for(const familyId of familyIds)if(!families[familyId])errors.push('coverage-gaps missing family '+familyId);
 for(const [familyId,gap] of Object.entries(families)){
  if(!familyIds.has(familyId))errors.push('coverage-gaps unknown family '+familyId);
  if(!gap.levelId||!known.has(gap.levelId))errors.push('coverage-gaps '+familyId+': unknown levelId '+gap.levelId);
  if(!gap.coverageStatus)errors.push('coverage-gaps '+familyId+': missing coverageStatus');
  if(gap.coverageStatus!=='complete'&&(!Array.isArray(gap.unresolved)||gap.unresolved.length===0))errors.push('coverage-gaps '+familyId+': incomplete family needs unresolved text');
  for(const scopeId of gap.coveredScopes||[])if(!known.has(scopeId))errors.push('coverage-gaps '+familyId+': unknown covered scope '+scopeId);
 }
}

if(placementPayload&&lessonsPayload){
 const examRecords=(registry.records||[]).filter(record=>record.examLevel);
 const placementRecords=placementPayload.records||[];
 const placementByQuestion=new Map();
 for(const placement of placementRecords){
  if(!placement.questionId){errors.push('placement: record missing questionId');continue;}
  if(placementByQuestion.has(placement.questionId))errors.push('placement: duplicate '+placement.questionId);
  placementByQuestion.set(placement.questionId,placement);
 }
 if(placementRecords.length!==examRecords.length)errors.push('placement total '+placementRecords.length+' != exam records '+examRecords.length);
 for(const record of examRecords)if(!placementByQuestion.has(record.questionId))errors.push('placement missing '+record.questionId);
 for(const placement of placementRecords){
  const ids=placement.lessonIds||[];
  if(!placement.collectionId){
   if(placement.placementStatus!=='no_collection')errors.push(placement.questionId+': missing collection with status '+placement.placementStatus);
   if(ids.length>0||placement.primaryLessonId)errors.push(placement.questionId+': unresolved collection must not point to a lesson');
   if(!placement.collectionReason)errors.push(placement.questionId+': unresolved collection needs a reason');
   continue;
  }
  if(!known.has(placement.collectionId))errors.push(placement.questionId+': unknown collectionId '+placement.collectionId);
  if(new Set(ids).size!==ids.length)errors.push(placement.questionId+': duplicate lessonIds');
  const status=placement.placementStatus;
  if(status==='single_lesson'){
   if(!placement.primaryLessonId||ids.length!==1||ids[0]!==placement.primaryLessonId)errors.push(placement.questionId+': single_lesson must have exactly one primary lesson');
  }else if(status==='multi_lesson_range'){
   if(placement.primaryLessonId)errors.push(placement.questionId+': multi_lesson_range must not have primary lesson');
   if(ids.length<2)errors.push(placement.questionId+': multi_lesson_range needs at least two lessons');
  }else if(status==='partial_lesson_range'){
   if(placement.primaryLessonId)errors.push(placement.questionId+': partial_lesson_range must not have primary lesson');
   if(ids.length<1)errors.push(placement.questionId+': partial_lesson_range needs matched lessons');
  }else if(status==='ambiguous_lesson_alias'){
   if(placement.primaryLessonId)errors.push(placement.questionId+': ambiguous alias must not have primary lesson');
  }else{
   if(placement.primaryLessonId||ids.length>0)errors.push(placement.questionId+': status '+status+' must not point to a lesson');
  }
  for(const lessonId of ids){
   const lesson=lessonById.get(lessonId);
   if(!lesson)errors.push(placement.questionId+': unknown lesson '+lessonId);
   else if(lesson.collectionId!==placement.collectionId)errors.push(placement.questionId+': cross-collection lesson '+lessonId+' in '+placement.collectionId);
  }
  if(placement.primaryLessonId){
   const primary=lessonById.get(placement.primaryLessonId);
   if(primary&&primary.collectionId!==placement.collectionId)errors.push(placement.questionId+': primary lesson in another collection');
  }
 }
 const summary=placementPayload.summary||{};
 if(summary.totalExamRecords!==placementRecords.length)errors.push('placement summary total mismatch');
 const placedCount=placementRecords.filter(item=>item.collectionId).length;
 if(summary.placedInKnownCollection!==placedCount)errors.push('placement summary placed count mismatch');
 const statusCounts={};
 for(const placement of placementRecords)statusCounts[placement.placementStatus]=(statusCounts[placement.placementStatus]??0)+1;
 for(const [status,count] of Object.entries(statusCounts))if((summary.byPlacementStatus||{})[status]!==count)errors.push('placement summary status mismatch '+status);
 for(const status of Object.keys(summary.byPlacementStatus||{}))if((statusCounts[status]??0)!==summary.byPlacementStatus[status])errors.push('placement summary extra status '+status);

 // Every exam manifest must be the exact partition of its resolved collection.
 for(const item of parsedExams){
  const exam=item.data;
  const selector=exam.questionBank&&exam.questionBank.registrySelector;
  if(!selector)continue;
  const label=path.relative(ROOT,item.path);
  const manifestPath=path.resolve(path.dirname(item.path),exam.questionBank.manifest||'question-manifest.json');
  if(!fs.existsSync(manifestPath))continue;
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  const rows=(registry.records||[]).filter(record=>{
   if(record.examLevel!==selector.examLevel)return false;
   if(selector.examSetCode&&String(record.examSetCode)!==String(selector.examSetCode))return false;
   if(selector.questionIdPrefix&&!record.questionId.startsWith(selector.questionIdPrefix))return false;
   return true;
  });
  const expectedSingle={};
  const expectedMulti={};
  const expectedStatus={};
  for(const record of rows){
   const placement=placementByQuestion.get(record.questionId);
   if(!placement)continue;
   if(placement.collectionId!==exam.id)errors.push(label+': '+record.questionId+' resolves to '+(placement.collectionId??'no collection')+' instead of '+exam.id);
   expectedStatus[placement.placementStatus]=(expectedStatus[placement.placementStatus]??0)+1;
   if(placement.primaryLessonId){
    (expectedSingle[placement.primaryLessonId]=expectedSingle[placement.primaryLessonId]||[]).push(record.questionId);
   }else{
    for(const lessonId of placement.lessonIds||[])(expectedMulti[lessonId]=expectedMulti[lessonId]||[]).push(record.questionId);
   }
  }
  const compareLessonMap=(actualKey,expectedMap)=>{
   const actual=manifest[actualKey]||{};
   const expectedKeys=Object.keys(expectedMap).sort();
   const actualKeys=Object.keys(actual).sort();
   if(JSON.stringify(expectedKeys)!==JSON.stringify(actualKeys))errors.push(label+': '+actualKey+' keys do not match placement');
   for(const lessonId of expectedKeys){
    const lesson=lessonById.get(lessonId);
    if(!lesson)errors.push(label+': '+actualKey+' unknown lesson '+lessonId);
    else if(lesson.collectionId!==exam.id)errors.push(label+': '+actualKey+' lesson '+lessonId+' is outside collection '+exam.id);
    const expectedIds=[...new Set(expectedMap[lessonId])].sort();
    const actualIds=(actual[lessonId]?.questionIds||[]).slice().sort();
    if(JSON.stringify(expectedIds)!==JSON.stringify(actualIds))errors.push(label+': '+actualKey+' ids mismatch for '+lessonId);
    if(actual[lessonId]?.count!==actualIds.length)errors.push(label+': '+actualKey+' count mismatch for '+lessonId);
   }
  };
  compareLessonMap('byLesson',expectedSingle);
  compareLessonMap('byMultipleLessons',expectedMulti);
  const manifestStatus=manifest.placementStatusCounts||{};
  const allStatuses=new Set([...Object.keys(expectedStatus),...Object.keys(manifestStatus)]);
  for(const status of allStatuses)if((expectedStatus[status]??0)!==(manifestStatus[status]??0))errors.push(label+': placementStatusCounts mismatch for '+status);
 }
 // No canonical exam question may be selected by two exam folders at once.
 const selectorOwners={};
 for(const item of parsedExams){
  const selector=item.data.questionBank&&item.data.questionBank.registrySelector;
  if(!selector)continue;
  for(const record of registry.records||[]){
   if(!record.examLevel||record.examLevel!==selector.examLevel)continue;
   if(selector.examSetCode&&String(record.examSetCode)!==String(selector.examSetCode))continue;
   if(selector.questionIdPrefix&&!record.questionId.startsWith(selector.questionIdPrefix))continue;
   (selectorOwners[record.questionId]=selectorOwners[record.questionId]||[]).push(item.data.id);
  }
 }
 for(const [questionId,owners] of Object.entries(selectorOwners))if(owners.length>1)errors.push('question '+questionId+' is matched by multiple exam selectors: '+owners.join(', '));
}

// ---------- subject groups and exam editions ----------
let subjectGroups=null;
let examEditions=null;
try{subjectGroups=readJson('taxonomy/subject-groups.json');}
catch{errors.push('taxonomy/subject-groups.json is missing or invalid');}
try{examEditions=readJson('taxonomy/exam-editions.json');}
catch{errors.push('taxonomy/exam-editions.json is missing or invalid');}

if(subjectGroups&&lessonsPayload){
 const groupIds=new Set();
 const membership={};
 for(const group of subjectGroups.groups||[]){
  if(!group.id||!String(group.id).startsWith('topic.')){errors.push('subject-groups: invalid group id '+(group.id||''));continue;}
  if(groupIds.has(group.id))errors.push('subject-groups: duplicate group '+group.id);
  groupIds.add(group.id);
  if(!group.titleFa)errors.push(group.id+': missing titleFa');
  for(const lessonId of group.lessonIds||[]){
   if(!lessonById.has(lessonId))errors.push(group.id+': unknown lesson '+lessonId);
   if(membership[lessonId])errors.push(lessonId+': listed in multiple subject groups');
   membership[lessonId]=group.id;
   const lesson=lessonById.get(lessonId);
   if(lesson&&lesson.topicGroupId!==group.id)errors.push(group.id+': '+lessonId+' topicGroupId mismatch');
  }
 }
 for(const lesson of lessonById.values()){
  if(!lesson.topicGroupId||!groupIds.has(lesson.topicGroupId))errors.push(lesson.id+': unknown topicGroupId '+lesson.topicGroupId);
  if(membership[lesson.id]!==lesson.topicGroupId)errors.push(lesson.id+': not listed in its topic group '+lesson.topicGroupId);
 }
 const relIds=new Set();
 for(const rel of subjectGroups.relations||[]){
  if(!rel.id)errors.push('subject-groups: relation missing id');
  if(relIds.has(rel.id))errors.push('subject-groups: duplicate relation '+rel.id);
  relIds.add(rel.id);
  if(!['bundle_contains_component','legacy_parallel_to','historical_title_parallel'].includes(rel.type))errors.push(rel.id+': unknown relation type '+rel.type);
  if(!lessonById.has(rel.fromLessonId))errors.push(rel.id+': unknown fromLessonId '+rel.fromLessonId);
  if(!lessonById.has(rel.toLessonId))errors.push(rel.id+': unknown toLessonId '+rel.toLessonId);
  if(rel.type==='bundle_contains_component'){
   const bundle=lessonById.get(rel.fromLessonId);
   if(!bundle||!(bundle.componentLessonIds||[]).includes(rel.toLessonId))errors.push(rel.id+': bundle does not contain '+rel.toLessonId);
  }
 }
 const summary=subjectGroups.summary||{};
 if(summary.groups!==(subjectGroups.groups||[]).length)errors.push('subject-groups summary groups mismatch');
 const memberCount=(subjectGroups.groups||[]).reduce((sum,group)=>sum+(group.lessonIds||[]).length,0);
 if(summary.lessonsInGroups!==memberCount)errors.push('subject-groups summary lessons mismatch');
 if(summary.relations!==(subjectGroups.relations||[]).length)errors.push('subject-groups summary relations mismatch');
}

if(examEditions&&lessonsPayload&&placementPayload){
 const allowedFormats=new Set(['docx','pdf','md','txt','json']);
 const allowedRoles=new Set(['owner_word_booklet','staging_ocr_extract','question_booklet_pdf','pdf_text_markdown','answer_key_markdown','exam_paper_markdown','extracted_text','processed_extraction']);
 const allowedMappingStatuses=new Set(['single_lesson','multi_lesson_range','partial_lesson_range','ambiguous_lesson_alias','unmatched_section_title']);
 const editionsById=new Map();
 const rangeById=new Map();
 const bookletIds=new Set();
 const sourceFilePaths=new Set();
 for(const file of examEditions.sourceFiles||[]){
  if(!file.path||sourceFilePaths.has(file.path))errors.push('exam-editions: duplicate or missing source file path '+(file.path||''));
  sourceFilePaths.add(file.path);
  if(!fs.existsSync(path.join(ROOT,file.path)))errors.push('exam-editions: source file does not exist '+file.path);
  if(!allowedFormats.has(file.format))errors.push('exam-editions: unknown source format '+file.format+' for '+file.path);
  if(!allowedRoles.has(file.role))errors.push('exam-editions: unknown source role '+file.role+' for '+file.path);
  if(file.editionId&&file.unresolvedReason)errors.push('exam-editions: attached source '+file.path+' has unresolvedReason');
  if(!file.editionId&&!file.unresolvedReason)errors.push('exam-editions: unattached source '+file.path+' needs unresolvedReason');
 }
 for(const edition of examEditions.editions||[]){
  const label='exam-editions '+edition.id;
  if(!edition.id||!String(edition.id).startsWith('edition.'))errors.push(label+': invalid edition id');
  if(editionsById.has(edition.id))errors.push('exam-editions: duplicate edition '+edition.id);
  editionsById.set(edition.id,edition);
  for(const key of ['authorityId','levelId','familyId','collectionId','scopeId','officialCode','examYear']){
   if(edition[key]===null||edition[key]===undefined||edition[key]==='')errors.push(label+': missing '+key);
  }
  for(const key of ['authorityId','levelId','familyId','collectionId','scopeId'])if(edition[key]&&!known.has(edition[key]))errors.push(label+': unknown '+key+' '+edition[key]);
  if(edition.collectionId&&!String(edition.collectionId).startsWith('collection.'))errors.push(label+': edition must belong to a collection');
  if(edition.scopeId!==edition.collectionId)errors.push(label+': scopeId must equal collectionId');
  if(edition.id!==`edition.${String(edition.levelId).replace('level.','')}.${edition.officialCode}.${edition.examYear}`)errors.push(label+': id does not match level/code/year');
  if(edition.collectionId==='collection.phd-msrt.english-general'){
   if(edition.officialCode!=='ENG')errors.push(label+': general English edition must use internal code ENG');
   for(const booklet of edition.booklets||[]){
    if(!String(booklet.bookletId||'').includes('.ENG.'))errors.push(label+': booklet id must use internal code ENG');
   }
  }
  for(const sourcePath of edition.sourceFiles||[]){
   if(!sourceFilePaths.has(sourcePath))errors.push(label+': unknown source file '+sourcePath);
   const file=(examEditions.sourceFiles||[]).find(item=>item.path===sourcePath);
   if(!file||file.editionId!==edition.id)errors.push(label+': source file not attached to edition '+sourcePath);
  }
  for(const file of (examEditions.sourceFiles||[]).filter(item=>item.editionId===edition.id)){
   if(!(edition.sourceFiles||[]).includes(file.path))errors.push(label+': sourceFiles list misses '+file.path);
  }
  for(const booklet of edition.booklets||[]){
   if(!booklet.bookletId||bookletIds.has(booklet.bookletId))errors.push(label+': duplicate or missing bookletId '+(booklet.bookletId||''));
   bookletIds.add(booklet.bookletId);
   const ranges=booklet.ranges||[];
   let expected=1;
   const seenOrdinals=new Set();
   for(const range of ranges){
    if(!range.rangeId||rangeById.has(range.rangeId))errors.push(label+': duplicate or missing rangeId '+(range.rangeId||''));
    rangeById.set(range.rangeId,{edition,booklet,range});
    if(seenOrdinals.has(range.sectionOrdinal))errors.push(label+': duplicate sectionOrdinal '+range.sectionOrdinal+' in '+booklet.bookletId);
    seenOrdinals.add(range.sectionOrdinal);
    if(!Number.isInteger(range.questionStart)||!Number.isInteger(range.questionEnd)||range.questionStart>range.questionEnd)errors.push(label+': invalid range numbers in '+range.rangeId);
    if(range.questionStart!==expected)errors.push(label+': range '+range.rangeId+' is not contiguous; expected start '+expected);
    expected=range.questionEnd+1;
    if(!allowedMappingStatuses.has(range.placementStatus))errors.push(label+': unknown range mappingStatus '+range.placementStatus+' in '+range.rangeId);
    const ids=range.lessonIds||[];
    if(range.placementStatus==='single_lesson'){
     if(ids.length!==1||range.primaryLessonId!==ids[0])errors.push(label+': single_lesson range needs one matching primary lesson '+range.rangeId);
    }else if(range.placementStatus==='multi_lesson_range'){
     if(ids.length<2||range.primaryLessonId)errors.push(label+': multi_lesson_range range invalid '+range.rangeId);
    }else if(range.placementStatus==='partial_lesson_range'){
     if(ids.length<1||range.primaryLessonId)errors.push(label+': partial_lesson_range range invalid '+range.rangeId);
    }else if(range.placementStatus==='ambiguous_lesson_alias'){
     if(range.primaryLessonId)errors.push(label+': ambiguous range must not have primary lesson '+range.rangeId);
    }else if(ids.length>0||range.primaryLessonId)errors.push(label+': unmatched range must not point to lessons '+range.rangeId);
    for(const lessonId of ids){
     const lesson=lessonById.get(lessonId);
     if(!lesson)errors.push(label+': range '+range.rangeId+' unknown lesson '+lessonId);
     else if(lesson.collectionId!==edition.collectionId)errors.push(label+': range '+range.rangeId+' cross-collection lesson '+lessonId);
    }
   }
   if(booklet.declaredQuestionCount!==null&&booklet.declaredQuestionCount!==undefined&&ranges.length>0&&expected-1!==booklet.declaredQuestionCount)errors.push(label+': ranges of '+booklet.bookletId+' end at '+(expected-1)+' but declared count is '+booklet.declaredQuestionCount);
  }
 }
 for(const file of examEditions.sourceFiles||[]){
  if(file.editionId&&!editionsById.has(file.editionId))errors.push('exam-editions: source file '+file.path+' references unknown edition '+file.editionId);
 }
 for(const placement of placementPayload.records||[]){
  if(!placement.provenance||typeof placement.provenance!=='object')errors.push(placement.questionId+': placement missing provenance');
  if(!placement.path||typeof placement.path!=='object')errors.push(placement.questionId+': placement missing path');
  else{
   if((placement.path.collectionId??null)!==(placement.collectionId??null))errors.push(placement.questionId+': path collectionId mismatch');
   if((placement.path.examEditionId??null)!==(placement.examEditionId??null))errors.push(placement.questionId+': path examEditionId mismatch');
   if((placement.path.bookletId??null)!==(placement.bookletId??null))errors.push(placement.questionId+': path bookletId mismatch');
   if((placement.path.rangeId??null)!==(placement.rangeId??null))errors.push(placement.questionId+': path rangeId mismatch');
  }
  if(placement.examEditionId){
   const edition=editionsById.get(placement.examEditionId);
   if(!edition)errors.push(placement.questionId+': unknown examEditionId '+placement.examEditionId);
   if(placement.bookletId&&!bookletIds.has(placement.bookletId))errors.push(placement.questionId+': unknown bookletId '+placement.bookletId);
   if(placement.rangeId){
    const entry=rangeById.get(placement.rangeId);
    if(!entry)errors.push(placement.questionId+': unknown rangeId '+placement.rangeId);
    else{
     const {edition:rangeEdition,booklet:rangeBooklet,range}=entry;
     if(rangeEdition.id!==placement.examEditionId)errors.push(placement.questionId+': range belongs to another edition');
     if(rangeBooklet.bookletId!==placement.bookletId)errors.push(placement.questionId+': range belongs to another booklet');
     const qn=placement.bookletQuestionNumber;
     if(typeof qn==='number'&&(qn<range.questionStart||qn>range.questionEnd))errors.push(placement.questionId+': question number '+qn+' outside range '+range.rangeId);
     if(JSON.stringify((range.lessonIds||[]).slice().sort())!==JSON.stringify((placement.lessonIds||[]).slice().sort()))errors.push(placement.questionId+': placement lessons differ from its range');
     if((range.primaryLessonId??null)!==(placement.primaryLessonId??null))errors.push(placement.questionId+': placement primary lesson differs from its range');
     if(range.placementStatus!==placement.placementStatus)errors.push(placement.questionId+': placement status differs from its range');
    }
   }
  }else if(!['no_collection','no_booklet_evidence','booklet_identity_conflict','booklet_has_no_sections'].includes(placement.placementStatus)){
   errors.push(placement.questionId+': status '+placement.placementStatus+' requires examEditionId');
  }
 }
 const scopes=examEditions.scopes||[];
 const scopeIds=new Set();
 for(const scope of scopes){
  if(!scope.scopeId||scopeIds.has(scope.scopeId))errors.push('exam-editions: duplicate or missing scope '+String(scope.scopeId||''));
  scopeIds.add(scope.scopeId);
  if(!known.has(scope.scopeId))errors.push('exam-editions: unknown scope '+scope.scopeId);
  if(!scope.familyId||!known.has(scope.familyId))errors.push('exam-editions scope '+scope.scopeId+': unknown family');
  if(!scope.levelId||!known.has(scope.levelId))errors.push('exam-editions scope '+scope.scopeId+': unknown level');
  const expectedEditions=(examEditions.editions||[]).filter(edition=>edition.scopeId===scope.scopeId).length;
  if(scope.editionCount!==expectedEditions)errors.push('exam-editions scope '+scope.scopeId+': editionCount mismatch');
  const expectedQuestions=(placementPayload.records||[]).filter(row=>row.collectionId===scope.scopeId).length;
  if(scope.questionCount!==expectedQuestions)errors.push('exam-editions scope '+scope.scopeId+': questionCount mismatch');
 }
 const summary=examEditions.summary||{};
 if(summary.scopes!==scopes.length)errors.push('exam-editions summary scopes mismatch');
 if(summary.editions!==(examEditions.editions||[]).length)errors.push('exam-editions summary editions mismatch');
 const totalRanges=(examEditions.editions||[]).reduce((sum,edition)=>sum+(edition.booklets||[]).reduce((s,booklet)=>s+(booklet.ranges||[]).length,0),0);
 if(summary.totalRanges!==totalRanges)errors.push('exam-editions summary totalRanges mismatch');
 if(summary.sourceFiles!==(examEditions.sourceFiles||[]).length)errors.push('exam-editions summary sourceFiles mismatch');
 const attached=(examEditions.sourceFiles||[]).filter(file=>file.editionId).length;
 if(summary.attachedSourceFiles!==attached)errors.push('exam-editions summary attachedSourceFiles mismatch');
 if(summary.unresolvedSourceFiles!==(examEditions.sourceFiles||[]).length-attached)errors.push('exam-editions summary unresolvedSourceFiles mismatch');
 const linked=(placementPayload.records||[]).filter(row=>row.examEditionId).length;
 if(summary.canonicalQuestionsLinkedToEdition!==linked)errors.push('exam-editions summary linked questions mismatch');
}

// ---------- runtime app catalog parity ----------
let appCatalog=null;
try{appCatalog=readJson('taxonomy/app-catalog.json');}
catch{errors.push('taxonomy/app-catalog.json is missing or invalid');}
if(appCatalog&&lessonsPayload&&placementPayload){
 if(appCatalog.schemaVersion!=='exam-map-app-catalog-v1')errors.push('app-catalog: unknown schemaVersion');
 const appScopes=appCatalog.scopes||[];
 const appScopeById=new Map(appScopes.map(scope=>[scope.id,scope]));
 const lessonList=lessonsPayload.lessons||[];
 const appLessons=appCatalog.lessons||[];
 if(appLessons.length!==lessonList.length)errors.push('app-catalog: lesson count mismatch');
 const appLessonById=new Map(appLessons.map(lesson=>[lesson.id,lesson]));
 for(const lesson of lessonList)if(!appLessonById.has(lesson.id))errors.push('app-catalog: missing lesson '+lesson.id);
 for(const lesson of appLessons){
  const source=lessonById.get(lesson.id);
  if(!source)errors.push('app-catalog: unknown lesson '+lesson.id);
  else{
   if(lesson.titleFa!==source.titleFa)errors.push('app-catalog: title drift '+lesson.id);
   if(lesson.scopeId!==source.scopeId)errors.push('app-catalog: scope drift '+lesson.id);
   if((lesson.topicGroupId??null)!==(source.topicGroupId??null))errors.push('app-catalog: topic drift '+lesson.id);
  }
  if(!appScopeById.has(lesson.scopeId))errors.push('app-catalog: lesson '+lesson.id+' unknown scope '+lesson.scopeId);
 }
 const taxonomyScopeIds=(lessonsPayload.scopes||[]).map(scope=>scope.scopeId).sort();
 const appScopeIds=appScopes.map(scope=>scope.id).sort();
 if(taxonomyScopeIds.length!==appScopeIds.length||taxonomyScopeIds.some((id,i)=>id!==appScopeIds[i]))errors.push('app-catalog: scope list differs from lessons taxonomy');
 for(const scope of appScopes){
  if(!known.has(scope.id))errors.push('app-catalog: unknown scope '+scope.id);
  if(scope.lessonCount!==(appLessons.filter(lesson=>lesson.scopeId===scope.id).length))errors.push('app-catalog: scope lessonCount mismatch '+scope.id);
  const expectedQuestions=(placementPayload.records||[]).filter(row=>row.collectionId===scope.id).length;
  if(scope.questionCount!==expectedQuestions)errors.push('app-catalog: scope questionCount mismatch '+scope.id);
  if(scope.foundationScopeId){
   if(!appScopeById.has(scope.foundationScopeId))errors.push('app-catalog: unknown foundation scope '+scope.foundationScopeId);
   if(appCatalog.foundations?.[scope.id]?.scopeId!==scope.foundationScopeId)errors.push('app-catalog: missing foundations entry '+scope.id);
  }
 }
 for(const [scopeId,foundation] of Object.entries(appCatalog.foundations||{})){
  if(!appScopeById.has(scopeId))errors.push('app-catalog: foundation key unknown scope '+scopeId);
  if(!appScopeById.has(foundation.scopeId))errors.push('app-catalog: foundation target unknown '+foundation.scopeId);
  if(foundation.relation!=='study_foundation')errors.push('app-catalog: unexpected foundation relation '+scopeId);
 }
 for(const scopeId of ['collection.phd-msrt.2107','collection.phd-msrt.2162','collection.phd-msrt.2169','collection.phd-msrt.2170']){
  if(appCatalog.foundations?.[scopeId]?.scopeId!=='collection.master.1142')errors.push('app-catalog: doctorate scope '+scopeId+' must use master 1142 foundation');
 }
 if(appCatalog.trackScopeMap?.phd_tourism_management!=='collection.phd-msrt.2170')errors.push('app-catalog: tourism PhD track must map to 2170');
 const placementFields=appCatalog.placementFields||[];
 const expectedFields=['scopeId','examLevel','examYear','placementStatus','primaryLessonId','lessonIds','bundleLessonId'];
 if(expectedFields.some((field,index)=>placementFields[index]!==field))errors.push('app-catalog: placementFields mismatch');
 const placements=appCatalog.questionPlacements||{};
 const placementRecords=placementPayload.records||[];
 if(Object.keys(placements).length!==placementRecords.length)errors.push('app-catalog: placement count mismatch');
 const questionLevels=new Map();
 const membershipQuestions=new Map();
 const directQuestions=new Map();
 const multiQuestions=new Map();
 const linkedLessonIds=new Set();
 for(const lesson of appLessons){
  membershipQuestions.set(lesson.id,new Set());
  directQuestions.set(lesson.id,new Set());
  multiQuestions.set(lesson.id,new Set());
 }
 const addTo=(map,lessonId,questionId)=>{
  if(!map.has(lessonId))return;
  map.get(lessonId).add(questionId);
 };
 for(const record of placementRecords){
  const row=placements[record.questionId];
  if(!row){errors.push('app-catalog: missing placement '+record.questionId);continue;}
  if(!Array.isArray(row)||row.length!==expectedFields.length){errors.push('app-catalog: placement row shape '+record.questionId);continue;}
  const [scopeId,examLevel,year,placementStatus,primaryLessonId,lessonIds,bundleLessonId]=row;
  if((scopeId??null)!==(record.collectionId??null))errors.push('app-catalog: collection drift '+record.questionId);
  if((primaryLessonId??null)!==(record.primaryLessonId??null))errors.push('app-catalog: primary lesson drift '+record.questionId);
  if(placementStatus!==record.placementStatus)errors.push('app-catalog: status drift '+record.questionId);
  if(JSON.stringify(lessonIds??[])!==JSON.stringify(record.lessonIds??[]))errors.push('app-catalog: lessonIds drift '+record.questionId);
  if((bundleLessonId??null)!==(record.bundleLessonId??null))errors.push('app-catalog: bundle lesson drift '+record.questionId);
  if((examLevel??null)!==(record.examLevel??null))errors.push('app-catalog: level drift '+record.questionId);
  if((year??null)!==(record.examYear??null))errors.push('app-catalog: year drift '+record.questionId);
  if((placementStatus).includes('no_collection')&&scopeId!==null)errors.push('app-catalog: no_collection must have null scope '+record.questionId);
  questionLevels.set(record.questionId,examLevel??null);
  if(primaryLessonId)addTo(directQuestions,primaryLessonId,record.questionId);
  for(const lessonId of lessonIds||[])addTo(membershipQuestions,lessonId,record.questionId);
  if(primaryLessonId)addTo(membershipQuestions,primaryLessonId,record.questionId);
  if(bundleLessonId)addTo(membershipQuestions,bundleLessonId,record.questionId);
  if(primaryLessonId||(lessonIds||[]).length>0||bundleLessonId){
   if(primaryLessonId)linkedLessonIds.add(primaryLessonId);
   for(const lessonId of lessonIds||[])linkedLessonIds.add(lessonId);
   if(bundleLessonId)linkedLessonIds.add(bundleLessonId);
  }
 }
 let linkedTotal=0;
 for(const lesson of appLessons){
  const source=lessonById.get(lesson.id);
  const all=membershipQuestions.get(lesson.id);
  if(all.size>0)linkedTotal++;
  for(const id of all)if(!placements[id])errors.push('app-catalog: lesson references unplaced question '+lesson.id+' '+id);
  const direct=directQuestions.get(lesson.id);
  for(const id of direct)if(!all.has(id))errors.push('app-catalog: direct question missing from membership '+lesson.id+' '+id);
  // Bundle questions come from lessonIds/bundleLessonId and must all be in the collection of the bundle.
  for(const id of all){
   const row=placements[id];
   if(row&&lesson.collectionId&&row[0]&&row[0]!==lesson.collectionId)errors.push('app-catalog: cross-collection lesson question '+lesson.id+' '+id);
  }
 }
 if(appCatalog.summary?.lessons!==appLessons.length)errors.push('app-catalog: summary lessons mismatch');
 if(appCatalog.summary?.scopes!==appScopes.length)errors.push('app-catalog: summary scopes mismatch');
 if(appCatalog.summary?.placements!==placementRecords.length)errors.push('app-catalog: summary placements mismatch');
 if(appCatalog.summary?.foundations!==Object.keys(appCatalog.foundations||{}).length)errors.push('app-catalog: summary foundations mismatch');
 if(appCatalog.summary?.placedInLesson!==placementRecords.filter(row=>row.primaryLessonId||(row.lessonIds||[]).length>0||row.bundleLessonId).length)errors.push('app-catalog: summary placedInLesson mismatch');
 if(appCatalog.summary?.lessonsWithQuestions!==linkedTotal)errors.push('app-catalog: summary lessonsWithQuestions mismatch');
 for(const lesson of appLessons){
  if(lesson.collectionId&&!known.has(lesson.collectionId))errors.push('app-catalog: unknown collection '+lesson.id);
  for(const componentId of lesson.componentLessonIds||[]){
   const child=appLessonById.get(componentId);
   if(!child)errors.push('app-catalog: unknown component '+componentId);
   else if(child.scopeId!==lesson.scopeId)errors.push('app-catalog: component scope mismatch '+lesson.id);
  }
 }
 for(const major of JSON.parse(fs.readFileSync(path.join(ROOT,'data/catalog/majors.json'),'utf8')).majors||[]){
  if(major.active===false)continue;
  const scopeId=appCatalog.trackScopeMap?.[major.id]??appCatalog.trackScopeMap?.[major.id==='phd_management_all'?'phd_all':major.id];
  if(!scopeId)errors.push('app-catalog: active major '+major.id+' has no scope mapping');
 }
 const subjectIds=new Set((JSON.parse(fs.readFileSync(path.join(ROOT,'data/catalog/subjects.json'),'utf8')).subjects||[]).map(subject=>subject.id));
 for(const [subjectId,byScope] of Object.entries(appCatalog.subjectLessons||{})){
  if(!subjectIds.has(subjectId))errors.push('app-catalog: unknown subject '+subjectId);
  for(const scopeId of Object.keys(byScope||{})){
   if(!appScopeById.has(scopeId))errors.push('app-catalog: subject '+subjectId+' references unknown scope '+scopeId);
   for(const lessonId of byScope[scopeId]||[])if(!appLessonById.has(lessonId))errors.push('app-catalog: subject '+subjectId+' unknown lesson '+lessonId);
  }
 }
 const topics=appCatalog.topics||[];
 if(appCatalog.summary?.topics!==topics.length)errors.push('app-catalog: summary topics mismatch');
 const topicIds=new Set(topics.map(topic=>topic.id));
 if(!topicIds.has('topic.tourism'))errors.push('app-catalog: missing tourism topic');
 for(const scopeId of ['collection.phd-msrt.2162','collection.phd-msrt.2170','collection.phd-msrt.english-general']){
  if(!appScopeIds.includes(scopeId))errors.push('app-catalog: missing required doctorate scope '+scopeId);
 }
 if(appCatalog.foundations?.['collection.phd-msrt.english-general'])errors.push('app-catalog: general English scope must not use a master 1142 foundation');
 for(const scopeId of ['collection.phd-msrt.2107','collection.phd-msrt.2162','collection.phd-msrt.2169','collection.phd-msrt.2170','collection.phd-msrt.english-general']){
  if(!(appCatalog.scopes||[]).some(scope=>scope.id===scopeId))errors.push('app-catalog: missing scope '+scopeId);
 }
}

const schemaText=JSON.stringify(schema);
for(const banned of ['capacity','rankCode','universityName','candidateEligibility','priorDegree']){
 if(schemaText.includes('"'+banned+'"'))errors.push('out-of-scope schema field '+banned);
}
if(errors.length){
 console.error('EXAM_MAP_VALIDATION_FAIL');
 for(const e of errors)console.error('-',e);
 process.exit(1);
}
console.log('EXAM_MAP_VALIDATION_PASS entities='+known.size+' relationships='+relationships.length+' examFiles='+examFiles.length+' flashcards='+actualCardIds.length);
