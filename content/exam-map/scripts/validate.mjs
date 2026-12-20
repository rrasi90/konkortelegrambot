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
  if(selector.questionIdPrefix){
   const outside=(registry.records||[]).filter(r=>r.examLevel===selector.examLevel&&!r.questionId.startsWith(selector.questionIdPrefix));
   if(outside.length)errors.push(label+': '+outside.length+' records outside prefix '+selector.questionIdPrefix);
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
