// Deterministic per-exam manifests; selectors must be explicit and auditable.
import fs from 'node:fs';
import path from 'node:path';

const ROOT=path.resolve(import.meta.dirname,'..','..','..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const readJson=p=>JSON.parse(read(p));
const write=(rel,data)=>{
 const p=path.join(ROOT,rel);
 fs.mkdirSync(path.dirname(p),{recursive:true});
 fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n');
};
const registry=readJson('apps/worker/src/data/canonical-question-registry.json');
const records=registry.records||[];

function selectRows(selector,examId){
 if(!selector||!selector.examLevel)throw new Error(examId+': missing examLevel selector');
 let rows=records.filter(r=>r.examLevel===selector.examLevel);
 if(selector.examSetCode)rows=rows.filter(r=>String(r.examSetCode)===String(selector.examSetCode));
 if(selector.questionIdPrefix)rows=rows.filter(r=>r.questionId.startsWith(selector.questionIdPrefix));
 if(!selector.examSetCode&&!selector.questionIdPrefix)throw new Error(examId+': non-restrictive question selector');
 if(selector.questionIdPrefix){
  const outside=records.filter(r=>r.examLevel===selector.examLevel&&!r.questionId.startsWith(selector.questionIdPrefix));
  if(outside.length)throw new Error(examId+': '+outside.length+' records are outside prefix '+selector.questionIdPrefix);
 }
 return rows;
}

function buildQuestionManifest(examPath){
 const exam=readJson(examPath);
 const selector=exam.questionBank&&exam.questionBank.registrySelector;
 if(!selector)return;
 const rows=selectRows(selector,exam.id);
 const byYear={};
 for(const row of rows){
  const year=String(row.examYear==null?'—':row.examYear);
  if(!byYear[year])byYear[year]={count:0,questionIds:[]};
  byYear[year].count+=1;
  byYear[year].questionIds.push(row.questionId);
 }
 for(const year of Object.keys(byYear))byYear[year].questionIds.sort();
 write(path.join(path.dirname(examPath),exam.questionBank.manifest||'question-manifest.json'),{
  examId:exam.id,
  examTitleFa:exam.titleFa,
  sourceRegistry:'apps/worker/src/data/canonical-question-registry.json',
  selector:selector,
  mappingStatus:rows.length?'mapped':'no_canonical_questions_yet',
  note:'شناسه‌های canonical فهرست می‌شوند؛ متن سؤال تکثیر نمی‌شود. نتیجه صفر به معنی نبود آزمون یا سؤال رسمی نیست.',
  total:rows.length,
  byYear:byYear
 });
}

const examPaths=[
 'content/exam-map/exams/sanjesh/master/1142-management/exam.json',
 'content/exam-map/exams/sanjesh/doctorate/2162-management/exam.json',
 'content/exam-map/exams/sanjesh/doctorate/2169-entrepreneurship-tech/exam.json',
 'content/exam-map/exams/sanjesh/doctorate/2170-tourism/exam.json'
];
for(const p of examPaths)buildQuestionManifest(p);

function idsFromArray(source,marker,endMarker){
 const start=source.indexOf(marker);
 if(start<0)throw new Error('Flashcard array not found: '+marker);
 const begin=source.indexOf('[',start);
 const end=source.indexOf(endMarker,begin);
 if(end<0)throw new Error('Flashcard array end not found: '+endMarker);
 return Array.from(source.slice(begin,end).matchAll(/\bid:\s*['"]([^'"]+)['"]/g),m=>m[1]);
}
const mainSource=read('src/data/flashcards.ts');
const expansionSource=read('src/data/flashcards-expansion.ts');
const mainIds=idsFromArray(mainSource,'export const FLASHCARDS: Flashcard[] = [','...FLASHCARD_EXPANSION');
const expansionIds=idsFromArray(expansionSource,'export const FLASHCARD_EXPANSION: Flashcard[] = [','];');
const cardIds=mainIds.concat(expansionIds);
if(new Set(cardIds).size!==cardIds.length)throw new Error('Duplicate canonical flashcard IDs');

write('content/exam-map/exams/sanjesh/master/1142-management/flashcard-manifest.json',{
 scope:'shared_content_library',
 count:cardIds.length,
 mappingStatus:'not_fully_exam_or_specialization_mapped',
 sources:['src/data/flashcards.ts#FLASHCARDS','src/data/flashcards-expansion.ts#FLASHCARD_EXPANSION'],
 note:'فقط اشیای واقعی دو آرایه کارت شمرده شده‌اند؛ شناسه‌های FLASHCARD_COURSES کارت نیستند. تا نگاشت هر کارت به مبحث و مسیر آزمونی تکمیل نشده، فهرست به همه گرایش‌ها تخصیص خودکار نمی‌یابد.',
 ids:cardIds.slice().sort()
});
console.log('exam manifests rebuilt; flashcards: '+cardIds.length);
