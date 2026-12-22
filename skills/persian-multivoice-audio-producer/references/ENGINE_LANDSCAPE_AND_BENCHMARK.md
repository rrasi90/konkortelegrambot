# Persian TTS Engine Landscape and Benchmark Protocol

**Research snapshot:** 2026-12-22. Model cards and repositories change; re-check immutable revisions, licenses, model files and provider terms before every production decision.

## 1. What the benchmark must answer

Do not ask only “which voice sounds most human?” Evaluate the whole AEL production task:

- Persian orthography and normalization;
- intelligibility and pronunciation of standard Iranian Persian;
- ezafe, stress, colloquial/formal register and sentence-final intonation;
- numbers, dates, decimals, percentages, units, formulas and negation;
- names, acronyms and English/Persian code-switching;
- speaker identity stability and turn-level multi-voice control;
- naturalness, expressiveness and long-form consistency;
- chunk-boundary artifacts, silence and assembly;
- latency, real-time factor, throughput, memory/VRAM, CPU/GPU/ONNX/mobile portability;
- model and runtime footprint, install complexity and operational reliability;
- license compatibility, consent, data handling, offline use and total cost.

A model card is a source for candidate discovery, not independent evidence of quality. Distinguish author-reported results, independent evaluations and AEL's own benchmark.

## 2. Initial candidate landscape

The following is a research shortlist, not a winner declaration. Repositories, weights and licenses must be rechecked at immutable commit/revision before use.

| Candidate | Publicly documented strengths | Constraints / risks | Appropriate benchmark role |
|---|---|---|---|
| tiny-ava (mehdi-hf) | Very small ONNX model: model card reports 8.2M parameters, 34.4 MB, Persian + English, CPU/browser/Android inference, and high real-time factors. | CC-BY-4.0 is listed; validate attribution obligations, exact revision, voice diversity and long-form/dialogue quality. Speed/model size do not establish naturalness. | Lightweight offline/mobile baseline. |
| tiny-voca-persian (oddadmix) | 4.53M parameters, two declared voices (fa_male, fa_female), ordinary Persian script, 24 kHz output, Apache-2.0 model card. | Model card says training corpus is synthetic; Arabic-script Persian only, Latin words skipped, G2P can insert/miss ezafe, rule-based stress, no ONNX export stated. | Small local baseline and two-voice test; not presumed production-ready. |
| persian-TTS (alifthi) | VITS, seven speakers, PyTorch/ONNX/TFLite, 22.05 kHz, Piper-compatible I/O. | Requires espeak-ng fa IPA frontend; espeak-ng GPL-3.0 dependency must be considered in distribution. CC-BY-4.0 model card and attribution obligations. Verify seven-speaker identity quality and source data terms. | Local/mobile candidate with explicit phonemizer dependency review. |
| Chatterbox Persian Expressive (ramin-mahmoodi) | Model card claims Persian expressive/emotional speech, diacritics, multi-speaker conversational data and MIT model license. | Self-reported model-card claims; verify exact base/runtime compatibility, source-data rights, speaker stability, GPU footprint and output quality. MIT label alone does not clear dataset/voice rights. | Expressive long-form and dialogue candidate. |
| Chatterbox Farsi (mehdi-hf / OncillaAI) | Model card describes Persian fine-tune, built-in male/female voices and zero-shot voice cloning. | Check exact revision/license and inference dependencies; clone only with documented consent. Benchmark output rather than trusting demo claims. | Multi-speaker / zero-shot candidate if rights and compute pass. |
| ParsVoice-XTTS | Persian XTTS-v2 fine-tune; model card reports 2,200 hours and 1,800+ speakers, MOS 3.6/5 and speaker similarity 4.0/5 on held-out speakers. | The page metadata shows MIT while its license section says inherited Coqui Public Model License and restricts commercial use; treat as a license conflict and block commercial use until resolved. Requires a reference voice clip; evaluate named entities, numbers and out-of-domain accents. | Research comparator for voice cloning and speaker similarity; not production-cleared. |
| pocket-tts-farsi-v2 | CPU-capable, multi-speaker voice-prompt model; model card reports 109.5M parameters and 973 h / 2,978 speakers. | CC-BY-NC-4.0 is non-commercial; phoneme input only, not Persian script. Persian text passed directly may silently produce silence; needs a separate Persian G2P/normalization stage. | Non-commercial research comparator for CPU voice prompting; not a default commercial AEL choice. |
| nimaone/persian_tts / Parsigo | GitHub project reports offline CPU ONNX and Torch paths, Persian frontend/phonemization, WAV output and a compact runtime package; includes voice cloning. | Repository-reported measurements only; audit source/license, model lineage, voice consent, model package size and reproducibility. Do not infer model or dataset rights from the wrapper repository. | Practical CPU/offline integration candidate after provenance audit. |
| Audio8-TTS-Persian | Public Persian adaptation of Audio8 with voice-clone examples and training repository. | Persian is not a base-model language; custom code and trust_remote_code increase supply-chain risk. Check license, base model, training data, hardware and maintenance before execution. | Experimental research candidate only. |
| Hosted commercial TTS (e.g. Google/Gemini or other vendors) | May offer high naturalness, expressive control and managed throughput; a community benchmark reports one configuration as best among its tested samples. | Results are scoped to that benchmark, not universal. Check pricing, regional availability, retention, training use, data residency, API changes, vendor lock-in and commercial terms. | Cloud quality ceiling/comparator if policy permits. |

### Interpretation cautions

- Never rank these candidates by parameter count or claimed speed alone.
- A model's public license field may conflict with its detailed license section. Apply the more restrictive interpretation and block until resolved.
- A code repository's license does not automatically license model weights, training data, voice recordings or generated voices.
- Synthetic or scraped training data can have separate provenance/consent issues.
- Voice cloning is a separate rights and privacy decision from ordinary built-in TTS.
- “Multi-speaker” may mean multiple speaker IDs, zero-shot cloning or separate voice presets; these are not interchangeable.
- Cloud quality claims from a community benchmark are not a substitute for an AEL-controlled blind test.

## 3. Fixed AEL Persian benchmark corpus

Create a versioned corpus from content AEL is authorized to use. Include at least 60 passages across the following strata, with human-verified reference pronunciations:

1. 10 everyday standard Persian sentences, formal and conversational;
2. 10 academic management definitions and theory names;
3. 10 numerical passages: years, decimals, fractions, percentages, ranges and units;
4. 8 formulas, Greek letters, variable names and mathematical expressions with approved spoken renderings;
5. 8 Persian/English code-switching passages and acronyms (SWOT, PESTEL, SLR, OR, DEMATEL, MICMAC);
6. 6 proper-name passages including Iranian and non-Iranian researchers;
7. 4 minimal/near-minimal pronunciation contrasts and ezafe cases;
8. 4 negation, exception, uncertainty and option-label passages.

For dialogue, add 10 multi-turn scenes with at least two speakers, interruptions only where scripted, narrator transitions and a repeated speaker across multiple chunks. Include a long-form sample of 8–12 minutes to test drift and fatigue.

Do not publish copyrighted exam passages or private voice recordings in the benchmark. Use original or rights-cleared text.

## 4. Experimental controls

- Pin model revision, runtime version, tokenizer/G2P version, voice ID, generation parameters and hardware.
- Use the same text, punctuation, chunking policy and target loudness across candidates where technically possible.
- Use at least three fixed seeds where stochastic models permit it; do not cherry-pick the best output.
- Randomize and blind sample labels for human listening.
- Use at least two independent Persian-speaking raters; use a third adjudicator for material disagreements.
- Separate evaluation of single-voice narration, multi-voice dialogue and voice cloning.
- Report failures, timeouts, retries and dropped chunks, not only successful samples.
- Repeat a small canary set after every engine/model/provider revision.
- Keep a separate validation set not used to tune pronunciation rules.

## 5. Metrics and scorecard

Report raw measurements and uncertainty. A suggested weighted score is useful only after hard gates pass; it must never override a critical error.

| Dimension | Suggested evidence |
|---|---|
| Text fidelity | Human comparison and protected-token audit; all numbers, negations, names, formulas and option labels must match. |
| Pronunciation | Error count by word class, proper-name accuracy and adjudicated phonetic issues. |
| Intelligibility | Blind human ratings and comprehension of spoken content. |
| Naturalness | MOS-style ratings with clear anchors and confidence intervals. |
| Prosody | Pauses, stress, phrasing, intonation and appropriate emphasis. |
| Speaker consistency | Same-speaker similarity across chunks and episodes; turn attribution accuracy. |
| Multi-voice control | Speaker assignment accuracy, voice distinction without caricature, turn transition quality. |
| Long-form stability | Drift, fatigue, timbre change, pacing variation and repeated chunk artifacts. |
| Alignment | Word/phrase timestamp error on manually checked sample; chapter boundary accuracy. |
| Performance | Real-time factor, seconds per audio minute, cold/warm start, throughput, peak RAM/VRAM and model download size. |
| Reliability | Error rate, retry rate, deterministic reproducibility and recovery behavior. |
| Cost | Cost per generated audio minute and monthly forecast under measured workload. |
| Governance | License, data retention, training-use terms, consent, attribution and offline capability. |

Do not use ASR word error rate as the only quality metric. ASR may share pronunciation biases, normalize numbers differently or fail on names; it is a diagnostic signal, not a semantic guarantee.

## 6. Decision gates

A candidate is eligible only when:
- Persian support is demonstrated on the fixed corpus;
- protected-token integrity has zero critical mismatches;
- human pronunciation and intelligibility review pass;
- required voice count and continuity pass;
- model/code/dataset/voice rights permit the intended use;
- provider privacy and retention terms pass;
- measured compute, latency and cost fit the deployment envelope;
- reproducible render and rollback are possible.

If no candidate passes, report NO_APPROVED_ENGINE and do not render production audio. Keep research samples in a controlled evaluation area, not in the production Pack or public Git.

## 7. Initial evaluation plan

1. Phase 0: rights and supply-chain audit; no model execution before review of code, model card, dependencies and license.
2. Phase 1: lightweight local baselines (tiny-ava, tiny-voca-persian, persian-TTS) on the same 60-passage corpus.
3. Phase 2: expressive/large candidates (Chatterbox Persian, ParsVoice-XTTS, Audio8-Persian) only after compute and license gates.
4. Phase 3: cloud comparator only if script confidentiality, retention and cost policy allow.
5. Phase 4: blind listening, long-form test, multi-speaker test and independent adjudication.
6. Phase 5: choose primary + fallback, document trade-offs and lock exact revisions.

This is a proposed evaluation plan, not a claim that AEL has run these tests.

## 8. Research sources

Accessed 2026-12-22. Prefer the model's own card/repository and paper; verify current revision and full terms before use.

- tiny-voca Persian model card: https://huggingface.co/oddadmix/tiny-voca-persian
- tiny-ava model card and measurements: https://huggingface.co/mehdi-hf/tiny-ava
- Persian VITS / Piper-compatible model: https://huggingface.co/alifthi/persian-TTS
- Chatterbox Persian Expressive model card: https://huggingface.co/ramin-mahmoodi/Chatterbox-Persian-Expressive
- OncillaAI Chatterbox Farsi: https://huggingface.co/mehdi-hf/chatterbox-farsi
- ParsVoice-XTTS model card: https://huggingface.co/MohammadJRanjbar/ParsVoice-XTTS
- ParsVoice EMNLP 2026 paper: https://aclanthology.org/2026.emnlp-main.2458/
- Pocket-TTS Farsi v2 model card: https://huggingface.co/mehdi-hf/pocket-tts-farsi-v2
- Parsigo / offline Persian TTS GitHub: https://github.com/nimaone/persian_tts
- Audio8 Persian TTS: https://github.com/ard9/Audio8-Persian-TTS
- Community Persian TTS benchmark (scope-limited, not independent universal ranking): https://github.com/mohammadmirashe/persian-tts-benchmark
- Coqui XTTS-v2 base model and license: https://huggingface.co/coqui/XTTS-v2
