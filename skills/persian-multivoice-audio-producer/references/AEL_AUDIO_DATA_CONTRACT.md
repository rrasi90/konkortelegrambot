# AEL Audio Data Contract — Conceptual Only

This document defines the logical information required to produce traceable audio. It is not a production JSON Schema, database schema, Pack contract or authorization to add fields.

## 1. Repository facts and limits

The repository README documents audio-metadata.schema.json as a standard path, but the file was not found at content/schemas/audio-metadata.schema.json during inspection of main on 2026-12-22. The story schema path was also not found at content/schemas/story.schema.json. These 404 results do not prove that no schema exists elsewhere; they mean the proposed paths are not verified.

The learning strategy requires a canonical script, TTS-ready derivative, searchable transcript, pronunciation glossary and audio metadata. The Story Skill treats reference_text and tts_text as conceptual outputs pending live schema inspection.

Therefore:
- do not create a new schema or claim an existing one;
- search the repository for the actual story/audio schema and consumers before implementation;
- do not add a Pack member such as audio.jsonl.gz, transcripts.jsonl.gz or episodes.jsonl.gz;
- current Pack documentation lists stories.jsonl.gz; keep audio binaries in approved artifact/object storage, outside Git and Pack under current policy;
- produce an architecture proposal if metadata cannot be represented safely.

## 2. Conceptual asset graph

story/episode version
  → reference_text hash
  → tts_text hash
  → pronunciation lexicon revision
  → engine/model revision
  → voice profile revision
  → render job
  → ordered audio segments
  → assembled master
  → delivery derivatives
  → transcript/alignment
  → QC and independent review

Every edge must reference a real source/version. Do not fabricate IDs.

## 3. Conceptual records

### 3.1 Audio production job
- stable job ID and version;
- story/episode ID and exact source version;
- reference and TTS text hashes;
- target language/locale and audience;
- production profile and distribution intent;
- requested speaker count and speaker map version;
- engine/model/provider revision and license review;
- pronunciation lexicon version;
- rendering configuration and reproducibility data;
- created timestamp, operator/agent identity and tool versions;
- job status and stop reason;
- links to segment manifest, QC report and output storage.

### 3.2 Speaker and voice map
- stable speaker ID matching the approved script;
- character/role ID;
- voice profile ID and version;
- engine-specific speaker ID or voice asset reference;
- approved language, register and pronunciation notes;
- source category: built-in synthetic voice, licensed performer recording or consented clone;
- consent evidence reference, scope, expiry and revocation state where applicable;
- license/attribution decision;
- continuity review result.

Do not store private voice recordings or consent documents in the shared content pack. Store restricted evidence in authorized systems and reference it by opaque ID.

### 3.3 Pronunciation lexicon
- canonical written form;
- approved spoken form;
- language/locale;
- optional phoneme/SSML/engine-specific representation;
- term category (name, acronym, formula, loanword, ambiguous Persian word);
- source/evidence and reviewer;
- engine and lexicon revision;
- confidence/exception note.

### 3.4 Segment manifest
- stable segment ID and sequence number;
- source text offsets and hash;
- scene/paragraph/speaker reference;
- engine/model/voice revision;
- chunking and generation settings;
- duration, sample rate, channel count and codec;
- output checksum and authorized storage reference;
- retry/error history;
- QC status and reviewer notes.

### 3.5 Assembled audio asset
- stable audio ID following the documented conceptual pattern audio_<episode-id>_<voice-profile>_<version> where compatible with existing ID utilities;
- source episode and segment manifest versions;
- master/delivery derivative relationship;
- file format, sample rate, bit depth, channels, loudness/true peak measurement;
- duration and file checksum;
- storage reference, retention and publication state;
- engine/model/voice provenance;
- rights and consent status;
- QC and independent review references.

### 3.6 Transcript and alignment
- transcript ID/version and canonical text;
- source episode/text hash;
- associated audio ID/hash;
- segment/chapter IDs and order;
- start/end timestamps;
- optional word/phrase timestamps and confidence;
- speaker labels;
- alignment engine/version and manual-review status;
- accessibility status.

### 3.7 QC and review record
- source integrity results;
- protected-token results;
- pronunciation issues and timestamps;
- speaker/continuity findings;
- signal/format/loudness findings;
- transcript/alignment findings;
- accessibility and rights decisions;
- defect severity, resolution and reviewer;
- final readiness decision and date.

## 4. Rights and consent dimensions

Evaluate separately:
- script/source quotation and adaptation rights;
- model code license;
- model weights/license;
- training dataset license and provenance;
- provider/API terms and data retention/training use;
- built-in voice license/terms;
- performer recording rights;
- voice-cloning consent and scope;
- generated audio distribution/commercial rights;
- music and sound-effect rights;
- geographic, duration and platform restrictions.

A permissive code or model card license is not proof of every downstream right. Conflicting license declarations block the intended distribution until resolved. Public access to a recording does not grant voice-cloning consent.

## 5. Versioning and invalidation

- Records are append-only after approval.
- Changing reference_text invalidates TTS derivative, audio, transcript alignment and chapter offsets.
- Changing tts_text invalidates affected segments and assembled derivatives.
- Changing lexicon, model revision, voice profile or render parameters triggers the corresponding canary and QC revalidation.
- Changing the assembled audio invalidates timestamps and chapter markers unless verified unchanged.
- Consent revocation or license expiry blocks further distribution and triggers the approved rights-response process.
- Keep old hashes, decisions and rollback pointers.

## 6. Privacy and storage

- Audio and voice samples are personal data when they identify or can identify a person; apply data minimization and access controls.
- Store only the minimum voice reference material needed for an approved task.
- Restrict access to voice samples and consent evidence.
- Do not send scripts or voice samples to cloud providers until retention, training, location and deletion terms are reviewed.
- Do not store credentials, tokens, user IDs, learner progress or private recordings in Git.
- Use approved artifact/object storage; never infer a storage bucket or public URL.

## 7. Migration proposal requirements

If actual production schema cannot express the required metadata, submit a separate proposal with:
1. exact current schema and consumer evidence;
2. gap and user impact;
3. proposed versioned fields and example records;
4. backwards-compatibility and import/export impact;
5. storage and retention plan;
6. privacy and rights review;
7. migration, validation and rollback plan;
8. tests proving no learner records, question occurrences or approved story content are altered.

This Skill authorizes none of those implementation changes.
