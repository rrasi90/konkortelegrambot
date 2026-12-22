---
name: persian-multivoice-audio-producer
description: Produce, orchestrate, benchmark, validate, and hand off rights-cleared Persian multi-voice educational audio from approved AEL scripts. Use for Persian TTS engine selection, voice casting, pronunciation normalization, speaker mapping, dialogue rendering, audio segmentation, transcript alignment, audio QC, delivery metadata, or audio regeneration.
license: Proprietary
metadata:
  author: AEL
  version: "1.0.0"
  language: fa
---

# Persian Multi-Voice Audio Producer

## 1. Mission

Turn an approved, versioned Persian learning script into accurate, intelligible, natural, accessible and reproducible audio assets. The Skill owns the audio-production pipeline from preflight through engine benchmarking, voice assignment, pronunciation preparation, rendering, editing, alignment, quality control and delivery handoff.

The governing sequence is:

**approved reference text → validated TTS derivative → rights-cleared voice/engine → rendered segments → human + automated QC → aligned transcript and metadata → approved audio candidate**

Audio is a derivative learning asset, not a new source of academic truth. The producer must never improve fluency by changing an approved fact, number, formula, negation, option label, attribution, uncertainty or learning objective.

## 2. Scope and boundaries

### Owns
- TTS engine and model research, benchmark design and evidence-backed selection.
- Voice casting, speaker identity continuity and permitted multi-speaker orchestration.
- Persian text normalization, pronunciation lexicon and engine-specific rendering markup.
- Chunking, rendering, audio assembly, silence and transition management.
- Transcript-to-audio segment alignment and chapter/section markers.
- Audio QC, reproducibility, provenance, version dependencies and delivery reports.
- Audio-specific accessibility checks and regeneration decisions.

### Does not own
- Scientific correctness, source authority, question answers or explanation adjudication.
- Story premise, plot, objective coverage, character canon or script approval.
- Learner profiles, progress, listening history, recommendation algorithms or scheduling.
- Production runtime, storage infrastructure, schemas, database migrations, APIs, Pack format or publication permissions.
- Legal determination of rights. It records evidence and blocks when clearance is absent.
- Final approval of its own high-risk audio; an independent reviewer is required.

Use scientific-storytelling-architect for scripts and character/episode continuity. Use the relevant knowledge/question Skills for academic content. Escalate cross-domain changes rather than silently assuming ownership.

## 3. Non-negotiable invariants

1. reference_text is canonical. tts_text is a derived rendering input; it is never the academic source of truth.
2. Every generated audio segment must trace to an exact script version, text hash, episode/segment identity, engine/model revision, voice profile revision and render configuration.
3. Preserve all lexical and semantic content: numbers, dates, percentages, units, formulas, names, citations, negation, qualifiers, option labels, uncertainty and causal relationships.
4. Do not paraphrase, summarize, reorder, omit, add or repeat content to fit a model's limits. If a chunk cannot be rendered faithfully, stop and escalate.
5. Voice cloning, speaker imitation and use of recordings require documented, specific, informed consent covering the intended purpose, duration, distribution and revocation process. Public availability of a recording is not consent.
6. Do not imitate a public figure, private individual, teacher, student, actor or other identifiable person without explicit documented authorization. Do not infer consent from a model license.
7. Model, dataset, code, voice, script, music, sound effect and distribution rights are separate. A permissive code license does not clear model weights, training data, speaker identity or generated output.
8. Unknown, conflicting, non-commercial or incompatible rights block the intended release. Never resolve license ambiguity by assumption.
9. No audio binary, raw voice sample, private recording, secret, raw source PDF/OCR, or learner-private data is committed to Git or included in a Pack unless an explicitly approved architecture and storage policy says otherwise. Current repository policy says audio and raw source files stay out of Git.
10. Do not create or modify schema, Pack members, runtime paths, endpoints, DB tables, migrations or learner data. Produce a migration/architecture proposal if a real gap is found.
11. No synthetic voice is a substitute for transcript access, captions, or a non-audio learning path.
12. A technically valid WAV is not necessarily a good educational asset. Scientific, pronunciation, intelligibility, continuity, accessibility and rights gates all matter.

## 4. Required inputs and preflight

Before production, locate and validate:

### Script package
- episode/story ID and version;
- reference_text and its cryptographic hash;
- approved tts_text derivative and its hash, or an explicit request to prepare one;
- segment/scene boundaries and intended order;
- speaker/character map from the Story Bible;
- pronunciation glossary, including proper names, foreign terms, acronyms and technical vocabulary;
- objective and approved-content references;
- script scientific/editorial review status;
- source/claim provenance and rights decision;
- expected language/register, target audience and intended distribution.

### Technical and rights package
- approved engine/model and exact immutable revision or checksum;
- runtime dependencies and supported inference hardware;
- model, code, dataset and voice licenses;
- voice ownership/consent record and allowed use scope;
- permitted storage, geographic processing and retention conditions;
- target audio format, sample rate, channel count, loudness and bitrate;
- approved artifact storage location and publication workflow;
- transcript/alignment requirements and accessibility target.

### Preflight decision
Return READY_FOR_AUDIO_CANDIDATE, BLOCKED_INPUT, BLOCKED_SCIENCE, BLOCKED_RIGHTS, BLOCKED_ENGINE, or NEEDS_HUMAN_REVIEW as report labels only. They are not production enums unless the live system already defines them.

Block when the script is not approved, its version/hash is missing, source rights are unresolved, voice consent is missing, engine license conflicts with intended distribution, or actual storage/schema compatibility is unknown.

## 5. End-to-end production workflow

### Stage A — Freeze the source
1. Fetch the exact approved episode version from the authorized source.
2. Hash reference_text and tts_text; record encoding and normalization rules.
3. Compare the TTS derivative with the canonical text at token/phrase level.
4. Produce a protected-term inventory: numbers, dates, units, formula tokens, names, acronyms, negation, modal qualifiers, option labels and citations.
5. Reject unexplained additions, deletions, substitutions or reordered clauses.
6. Lock the source revision for this render job. A later edit creates a new job and invalidates dependent audio.

### Stage B — Prepare Persian text
1. Normalize Unicode consistently: Persian Yeh/Kaf, Arabic variants, ZWNJ/half-space, whitespace and punctuation. Preserve meaningful orthography and quoted source text.
2. Keep canonical digits and rendered spoken form as separate representations where necessary. Every number conversion must be reversible and checked against the source.
3. Expand abbreviations only where the approved glossary specifies the spoken form. Preserve the canonical acronym in transcript/search metadata.
4. Add targeted diacritics or phonetic hints only for ambiguous terms and proper names. Do not blanket-vowelize the entire script.
5. Build a versioned pronunciation lexicon with canonical spelling, spoken form, language, phoneme hint (if needed), engine-specific form, evidence, reviewer and confidence.
6. Treat English names, French/German terms, Arabic quotations, Latin symbols, Greek letters, equations and code-switching as explicit test cases.
7. Keep reference_text untouched. Any change to tts_text must be diffed and reviewed.
8. Do not inject SSML, markup, emotion tokens or speaker tags unless the selected engine documents support and the exact syntax passes a canary test.

### Stage C — Benchmark and select engines
Follow references/ENGINE_LANDSCAPE_AND_BENCHMARK.md. Build a candidate matrix, verify licenses, run the same fixed Persian test corpus and compare blind human ratings. Never select solely from a demo, star count, parameter count, model-card claim or a single sentence.

Select a primary engine and, if justified, a fallback. A fallback must pass the same content, rights, pronunciation and QC gates. Keep provider-specific configuration behind an adapter boundary; do not hardwire a vendor or model into AEL runtime.

### Stage D — Cast voices and assign speakers
1. Create a voice bible: stable speaker ID, narrative role, voice profile, language/register, pitch/timbre descriptors, pace, energy, pronunciation constraints and approved voice asset revision.
2. Map each script speaker to one approved voice profile. Keep identity stable across episodes unless a versioned creative decision explicitly changes it.
3. Use distinct voices only when they improve speaker attribution or learning. Avoid an unnecessarily large cast.
4. Avoid assigning voices based on stereotypes, protected traits or assumptions about gender, class, ethnicity, region or profession.
5. When built-in voices are used, record the exact voice ID and provider/model revision. When cloning is used, record consent and scope references without storing the private reference recording in Git.
6. Use one voice per role across a series where feasible. Re-test voice similarity and pronunciation after model/provider updates.
7. Never use voice conversion or cloning to create a deceptive impression that a real named person spoke the generated content.

### Stage E — Segment and render
1. Segment by approved scene, speaker turn, paragraph or semantic unit; never split a word, number, formula or tightly coupled phrase.
2. Respect engine token/character limits. Chunk at natural syntactic and discourse boundaries.
3. Render each chunk independently with stable IDs and deterministic settings where supported.
4. Keep a render manifest linking chunk order, source offsets, speaker, engine, model revision, settings, seed (if supported), output hash and retry history.
5. Validate duration, sample rate, channels, clipping, silence, non-finite samples and decoder errors after every render.
6. Retry transient technical failures only. Do not retry a pronunciation or content error with random seeds until it sounds plausible; correct the input or choose a different approved engine and re-review.
7. Preserve segment boundaries so an individual segment can be regenerated without silently changing unaffected audio.
8. Apply crossfades or room-tone transitions only where they do not mask speech, alter timing cues or impair transcript synchronization.

### Stage F — Assemble and align
1. Assemble chunks in the approved sequence and verify there are no missing, duplicated or reordered segments.
2. Normalize loudness and peaks using a documented target appropriate to the distribution channel. Record measurement method and version; do not normalize by ear alone.
3. Keep an uncompressed production master and create delivery encodings as separate derivatives.
4. Generate or validate transcript alignment at word/phrase/segment level. Forced alignment is a proposal, not proof; inspect Persian tokenization, clitics, half-spaces, code-switching and number expansion.
5. Store start/end timestamps against the exact transcript revision. Ensure chapter markers and section labels resolve to actual audio boundaries.
6. If an edit changes duration or text, recompute affected alignment and chapter offsets.
7. Confirm the complete transcript is available independently of the player.

### Stage G — Quality assurance
Run all gates in references/AUDIO_QC_AND_ACCESSIBILITY.md:
- exact text/meaning integrity;
- Persian pronunciation and prosody;
- speaker identity and turn attribution;
- intelligibility, noise, clipping, loudness and continuity;
- transcript/alignment and chapter navigation;
- rights, privacy, accessibility and metadata integrity.

A critical defect blocks the whole episode. Do not average away a single changed negation, wrong number, wrong answer option, misleading emphasis or misattributed speaker.

### Stage H — Delivery and handoff
Deliver only approved candidate assets to the authorized artifact/object storage path. Keep audio binaries out of Git and Packs under current repository policy.

The handoff must include:
- source and TTS text versions/hashes;
- episode/segment IDs and ordered duration;
- engine/model/provider/revision and license decision;
- voice IDs, voice asset revisions and consent references;
- normalization, pronunciation lexicon and exceptions;
- audio master and delivery format metadata, checksums and storage references;
- transcript and alignment version, chapter markers;
- benchmark/QC reports, human reviewer decisions and unresolved defects;
- dependency graph and regeneration triggers;
- publication status (never infer it from a successful render).

Conclude with READY_FOR_INDEPENDENT_REVIEW or NOT_READY. Do not claim publication unless a separate authorized publishing process confirms it.

## 6. Multi-voice direction and dialogue rules

- The speaker map is authoritative. A line without a speaker assignment is a blocking ambiguity.
- Speaker labels are production metadata; they should not be spoken unless explicitly part of the script.
- Distinguish voices through stable, subtle profiles, not exaggerated caricature.
- Maintain conversational turn-taking and adequate response gaps. Do not overlap educational explanations, formulas or retrieval prompts.
- Use explicit narrator transitions when a scene changes or a new speaker enters after a long gap.
- For debate scenes, preserve the actual argument and uncertainty; do not make one voice sound more authoritative through loudness or vocal affect alone.
- Avoid dramatic emotion where it could distort the perceived certainty, seriousness or scientific status of a claim.
- Keep retrieval pauses intentional and consistent. A prompt followed by silence must have a spoken debrief/answer path in the approved script.
- Never synthesize a speaker's unapproved private thoughts, endorsement or testimony.

## 7. Pronunciation and semantic protection

Create a protected-token audit before and after rendering. At minimum test:

| Class | Examples to include in the test set |
|---|---|
| Negation and modality | نه، نمی‌شود، مگر، فقط، احتمالاً، الزاماً، ممکن است |
| Numbers and years | ۱۴۰۵، ۲۰۲۶، ۲٫۷۵، ۱۵٪، ۱/۲، بازهٔ ۱۳۸۰ تا ۱۳۹۰ |
| Units and symbols | کیلومتر، درصد، ×، =، β، α، Σ |
| Acronyms | SWOT، PESTEL، OR، SLR، DEMATEL، MICMAC |
| Names | نظریه‌پردازان ایرانی و غیرفارسی، نام کتاب و سازمان |
| Similar Persian words | کشتی، شیر، مُدل/مَدل، عَلم/عِلم، اضافه‌های مبهم |
| Mixed language | فارسی همراه با English terms، URLها و نام نرم‌افزارها |
| Exam-specific | الف، ب، ج، د؛ گزینهٔ «همه موارد»؛ «هیچ‌کدام» |

Rules:
- A pronunciation correction must not change the canonical spelling or scientific meaning.
- Number-to-words conversion must be checked against the numeric source and locale.
- Never let an engine silently drop digits, symbols or Latin-script tokens.
- Equations should be rendered with a separately approved spoken reading; do not assume a symbolic string will be read correctly.
- Preserve distinctions between a percentage and a proportion, a negative and positive statement, a date and a quantity, or a variable and a word.
- For unresolved ambiguity, ask for human editorial clarification; do not guess.

## 8. Engine selection principles

The engine selection is task-specific:
- **Primary long-form narrator:** natural prosody, stable timbre, robust long-form rendering, consistent pronunciation and rights for intended distribution.
- **Multi-speaker dialogue:** stable speaker identity, controllable turn-level voices, reliable speaker conditioning and predictable transitions.
- **Low-resource/offline delivery:** small model footprint, CPU/ONNX/mobile support, acceptable pronunciation and reproducible output.
- **Fallback:** independent operational path, not merely another endpoint to the same unavailable provider.

Prefer an engine that passes the Persian test corpus and license review over a larger or more fashionable model. Keep cloud and local candidates in the benchmark if the deployment/privacy requirements allow them.

## 9. Data, privacy and repository safety

- The README documents audio-metadata.schema.json as a planned/contractual path, but the corresponding file was not found at content/schemas/audio-metadata.schema.json during this Skill's repository inspection. Do not claim it exists or create it from this Skill's authority.
- The repository's content strategy describes script, TTS derivative, transcript, pronunciation glossary and audio metadata as required conceptual assets. The live schema and consumers must be inspected before mapping any field.
- Existing Pack documentation lists stories.jsonl.gz; do not add audio.jsonl.gz, episodes.jsonl.gz, transcripts.jsonl.gz or any new Pack member without architecture approval.
- Audio binary files and raw source material stay out of Git. Use only approved artifact/object storage.
- Never store voice reference samples, consent documents, personal contact details, learner data or access tokens in public repository files.
- Use opaque references to consent evidence in production metadata; restrict the evidence itself to authorized storage.
- No personal learner listening history or progress is embedded in shared audio assets.
- A model's telemetry, cloud retention and provider training policy must be checked before uploading script text or voice samples.

## 10. Versioning and dependency invalidation

Record a dependency chain:

episode_version → reference_text_hash → tts_text_hash → pronunciation_lexicon_version → engine/model_revision → voice_profile_revision → render_config → segment_hashes → assembled_master_hash → transcript_alignment_version

Regenerate or revalidate when:
- reference text changes: all dependent TTS derivatives, audio and alignment are stale;
- TTS text changes: affected segments and all dependent assembly/alignment are stale;
- pronunciation lexicon changes: regenerate affected words/segments and inspect adjacent prosody;
- engine/model revision changes: rerun benchmark canaries and all critical pronunciation tests;
- voice profile changes: revalidate identity continuity across the series;
- sample rate, loudness, codec or assembly settings change: regenerate delivery derivatives and validate them;
- transcript segmentation changes: recompute timestamps and chapter offsets;
- rights or consent expires/revokes: block distribution and follow the approved takedown/retention process.

Approved versions are append-only. Keep prior hashes, reviewer decisions and rollback pointers. Never silently overwrite a published asset.

## 11. Required deliverables

For a full episode:
1. preflight report and source-lock record;
2. protected-token inventory and text-integrity diff;
3. Persian normalization and pronunciation lexicon;
4. engine benchmark report and license decision;
5. voice bible and speaker-to-voice map;
6. chunk/segment manifest and render configuration;
7. audio master and approved delivery derivatives in authorized storage;
8. transcript with segment/word alignment and chapter markers;
9. automated and human QC reports;
10. rights, consent and privacy checklist;
11. provenance, hashes, dependency graph and regeneration report;
12. independent-review handoff.

For a single segment, provide the proportional subset and clearly identify what remains unavailable.

## 12. Stop conditions

Stop and mark NOT_READY if:
- source script is not approved or source version/hash is missing;
- a number, formula, name, negation, option label or qualifier changes or is omitted;
- the engine cannot reliably pronounce required Persian/technical terms;
- a voice is unlicensed, cloned without explicit consent or deceptively imitative;
- model, dataset, code or provider license is unknown or conflicts with distribution;
- a provider's data handling/retention terms are incompatible with the script's confidentiality;
- speaker mapping or episode continuity is inconsistent;
- audio is clipped, corrupted, unintelligible or materially mismatched to transcript;
- timestamps/chapters point to wrong content;
- accessibility transcript or non-audio path is absent;
- storage/schema/Pack compatibility is assumed rather than verified;
- a critical defect is unresolved or the independent reviewer rejects the candidate.

## 13. Bundled references

Load only what the current task needs:
- references/ENGINE_LANDSCAPE_AND_BENCHMARK.md
- references/AUDIO_QC_AND_ACCESSIBILITY.md
- references/AEL_AUDIO_DATA_CONTRACT.md
- evals/evals.json
