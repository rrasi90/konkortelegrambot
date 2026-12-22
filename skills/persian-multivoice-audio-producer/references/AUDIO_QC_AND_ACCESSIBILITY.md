# Audio Quality Control and Accessibility

## 1. Gate structure

Evaluate a candidate in independent layers. A pass in one layer cannot compensate for failure in another.

1. Source integrity
2. Pronunciation and semantic integrity
3. Speaker and continuity integrity
4. Signal and delivery quality
5. Transcript, alignment and navigation
6. Accessibility
7. Rights, privacy and provenance
8. Independent review

Critical defects block the episode. Examples: altered negation, wrong number, omitted option, incorrect formula reading, false attribution, unapproved cloned voice, unintelligible segment or transcript/audio mismatch.

## 2. Source and text integrity

- Verify source episode/version and cryptographic hashes.
- Compare reference text and TTS derivative with a structured diff.
- Maintain a protected-token list for numbers, dates, percentages, units, names, formula symbols, citations, negations, modal qualifiers and option labels.
- Confirm every protected token has an approved spoken form and that the transcript retains the canonical form.
- Compare segment sequence to script order; detect missing, duplicated and reordered chunks.
- Confirm no unapproved intro, outro, sponsor message, sound effect, music cue or ad-lib was inserted.
- Verify pauses and silence do not remove or truncate spoken content.

A text diff is necessary but insufficient: pronunciation can be wrong even when the text is identical. Listen to all protected tokens in context.

## 3. Persian language review

Review:
- Persian Yeh/Kaf and Arabic/Persian letter variants;
- half-space/ZWNJ, suffixes, clitics and ezafe;
- stress and vowel distinctions where they change meaning;
- formal vs conversational register;
- punctuation, question intonation and list structure;
- Arabic quotations, English names and code-switching;
- mathematical notation, Greek letters and units;
- proper names and transliteration conventions.

Raters should mark the exact timestamp, expected pronunciation, observed output, severity and proposed correction. Do not normalize away meaningful dialect or register choices without editorial approval.

## 4. Speaker and continuity review

- Every spoken line must map to a valid speaker ID.
- Compare the same speaker across chunks, scenes and episodes.
- Verify no voice swap occurs after chunk boundaries or retries.
- Ensure speaker changes are audible and consistent with the script.
- Check that emotion, loudness and pacing do not change the apparent certainty or status of an academic claim.
- Avoid stereotype-based characterization and deceptive real-person imitation.
- Confirm voice profile revisions and consent scope are current.

## 5. Signal and technical checks

Run automated checks on the final master and every delivery derivative:

- file decodes fully; duration is plausible;
- sample rate, bit depth, channel count and codec match the delivery profile;
- no NaN/Inf samples, unexpected DC offset or truncated frames;
- clipping/true-peak exceedances are detected;
- silence and pause durations are within configured bounds;
- no missing, repeated or misordered segments;
- channel balance and stereo compatibility are checked;
- loudness and true peak are measured with a documented standards-compatible meter;
- no clipping, pumping, abrupt gain jumps or audible concatenation clicks;
- file checksum and byte size are recorded.

Do not prescribe a universal loudness target without naming the channel. Select a delivery profile for the actual playback platform and verify it against that platform's current requirements. Keep an uncompressed master; create compressed derivatives from the master.

## 6. Transcript and alignment

- Transcript text must be complete, searchable and independent of the audio player.
- Maintain canonical orthography in the transcript even if spoken numbers or acronyms are expanded.
- Alignment timestamps must refer to the exact audio and transcript versions.
- Check forced alignment manually on a stratified sample and all critical terms.
- Verify Persian tokenization, half-spaces, punctuation, clitics and mixed Latin/Persian spans.
- Chapter markers must land at the beginning of the intended section and use stable IDs.
- If audio is edited, revalidate affected word/phrase timestamps and all downstream chapter offsets.
- Captions should not depend on color, waveform shape or speaker voice alone; label speakers textually where useful.

## 7. Accessibility and learning design

Provide:
- full transcript in accessible text;
- section/chapter navigation;
- speaker labels where they support comprehension;
- playback speed control where supported without unacceptable pitch distortion;
- pause/resume and replay of a segment;
- a text-first equivalent for users who cannot or do not wish to listen;
- clear indication of optional reflection/retrieval pauses;
- no essential information conveyed only by music, sound effect or vocal tone.

Do not treat audio completion, listening duration or player engagement as proof of learning. Use the same approved learning objectives and independent assessments for audio and text pathways.

## 8. Human review protocol

- Use at least one Persian-language reviewer for every production candidate; use a second independent reviewer for high-impact academic episodes, complex formulas, legal/rights-sensitive content or unresolved pronunciation.
- Reviewers must hear the complete episode, not only selected clips.
- Provide blind samples for comparative engine evaluation.
- Log timestamp, issue category, severity, expected result, observed result, decision and reviewer.
- Re-review every repaired critical segment in context and verify neighboring joins.
- A reviewer who authored the script or selected the engine should not be the sole approver.

## 9. Defect severity

| Severity | Example | Required disposition |
|---|---|---|
| Critical | wrong number, negation, formula, answer option, name attribution, missing segment, deceptive voice or rights breach | Block; repair and full affected-scope recheck |
| Major | unintelligible phrase, wrong speaker, broken chapter alignment, repeated/omitted sentence | Block candidate until repaired |
| Moderate | unnatural pause, inconsistent pacing, audible splice, distracting prosody | Repair or document explicit reviewer acceptance |
| Minor | small non-semantic timing or timbre variation | Log and assess against series consistency |

## 10. Final readiness checklist

A candidate is ready for independent review only if:
- source and derivative hashes match the approved job;
- all protected tokens are verified;
- all segments are present and ordered;
- Persian pronunciation review passes;
- voice map and consent/rights checks pass;
- technical checks pass for master and derivatives;
- transcript and alignment match the final audio;
- chapter markers and accessibility alternative exist;
- provenance and checksums are complete;
- unresolved defects are disclosed;
- no audio binary or private source is in Git/Pack.

The independent reviewer records accept/reject and scope. A producer cannot self-certify publication.
