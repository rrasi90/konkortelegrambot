/**
 * بررسی فقط‌خواندنی آمادگی سخت‌افزار و موتور صوت برای تولید آزمایشی فارسی.
 *
 * این ابزار هیچ مدل، وزن، مجوز یا تنظیمی نصب یا تغییر نمی‌دهد و هیچ کلیدی
 * نمی‌خواند. خروجی را فقط در `.ael-work/audio-prep-20261225/hardware-readiness.json`
 * می‌نویسد.
 *
 * اجرا:
 *   node tools/audio-prep/check-audio-readiness.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outputDir = join(root, '.ael-work', 'audio-prep-20261225');
const outputPath = join(outputDir, 'hardware-readiness.json');

function resolveCacheRoot() {
  const localAppData = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  const candidates = [
    process.env.OMNIVOICE_HF_CACHE,
    join(localAppData, 'OmniVoice', 'hf_cache'),
    join(homedir(), '.cache', 'huggingface', 'hub'),
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
}

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(full));
    else {
      const stat = statSync(full);
      files.push({ path: full, bytes: stat.size });
    }
  }
  return files;
}

function inspectModel(cacheRoot, repoName) {
  const modelDir = join(cacheRoot, repoName);
  const files = walkFiles(modelDir);
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const relativeFiles = files.map((file) => ({
    path: relative(modelDir, file.path).replace(/\\/g, '/'),
    bytes: file.bytes,
    mebibytes: Math.round((file.bytes / 1024 / 1024) * 10) / 10,
  }));
  return {
    repo: repoName,
    path: modelDir,
    exists: existsSync(modelDir),
    file_count: files.length,
    total_mebibytes: Math.round((totalBytes / 1024 / 1024) * 10) / 10,
    has_incomplete_marker: files.some((file) => /\.incomplete$|voicestudio-installing$/.test(file.path)),
    files: relativeFiles,
  };
}

function inspectGpu() {
  try {
    const output = execFileSync(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,memory.used,driver_version', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', timeout: 10_000, windowsHide: true },
    ).trim();
    const rows = output
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const [name, totalMiB, usedMiB, driver] = line.split(',').map((part) => part.trim());
        return { name, totalMiB: Number(totalMiB), usedMiB: Number(usedMiB), driver };
      });
    return { available: rows.length > 0, adapters: rows, error: null };
  } catch (error) {
    return { available: false, adapters: [], error: String(error?.message ?? error).slice(0, 240) };
  }
}

async function fetchJson(path) {
  try {
    const response = await fetch(`http://127.0.0.1:3900${path}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return { ok: false, status: response.status, body: null, error: `HTTP ${response.status}` };
    return { ok: true, status: response.status, body: await response.json(), error: null };
  } catch (error) {
    return { ok: false, status: null, body: null, error: String(error?.message ?? error).slice(0, 240) };
  }
}

const cacheRoot = resolveCacheRoot();
const healthResponse = await fetchJson('/health');
const enginesResponse = await fetchJson('/engines');

const engines = enginesResponse.body ?? {};
const ttsActive = engines.tts?.backends?.find((backend) => backend.id === engines.tts?.active) ?? null;
const asrActive = engines.asr?.backends?.find((backend) => backend.id === engines.asr?.active) ?? null;

const gpu = inspectGpu();
const gguf = inspectModel(cacheRoot, 'models--Serveurperso--OmniVoice-GGUF');
const omnivoice = inspectModel(cacheRoot, 'models--k2-fsa--OmniVoice');
const whisperTurbo = inspectModel(cacheRoot, 'models--deepdml--faster-whisper-large-v3-turbo-ct2');
const whisperV3 = inspectModel(cacheRoot, 'models--Systran--faster-whisper-large-v3');

const torchVersion = ttsActive?.execution_evidence?.runtime_versions?.torch ?? null;
const ttsDevice = healthResponse.body?.device ?? ttsActive?.effective_device ?? null;
const asrDevice = asrActive?.effective_device ?? null;
const asrModelWeightsPresent =
  whisperV3.files.some((file) => /model\.bin$/i.test(file.path)) ||
  whisperTurbo.files.some((file) => /model\.bin$/i.test(file.path));
const ggufComplete =
  gguf.exists &&
  !gguf.has_incomplete_marker &&
  gguf.files.some((file) => /omnivoice-base-Q8_0\.gguf$/.test(file.path)) &&
  gguf.files.some((file) => /omnivoice-tokenizer-Q8_0\.gguf$/.test(file.path));

const report = {
  schema: 'ael.pre-audio.hardware-readiness.v1',
  generated_at: new Date().toISOString(),
  mode: 'read_only_no_install_no_model_change',
  backend: {
    url: 'http://127.0.0.1:3900',
    reachable: healthResponse.ok,
    health: healthResponse.body,
    health_error: healthResponse.error,
  },
  gpu,
  tts: {
    engine: engines.tts?.active ?? healthResponse.body?.engine ?? null,
    active_model: engines.tts?.active_model ?? null,
    active_in_health: healthResponse.body?.engine ?? null,
    device: ttsDevice,
    routing_status: ttsActive?.routing_status ?? null,
    routing_reason: ttsActive?.routing_reason ?? null,
    runtime_versions: ttsActive?.execution_evidence?.runtime_versions ?? null,
    min_vram_gb: ttsActive?.min_vram_gb ?? null,
    available: ttsActive?.available ?? null,
    last_error: ttsActive?.last_error ?? null,
    cpu_rendering_confirmed_by_backend: ttsDevice === 'cpu' && /\+cpu$/i.test(torchVersion ?? ''),
    cuda_active: ttsActive?.routing_status === 'cuda' || (ttsDevice !== null && ttsDevice !== 'cpu'),
    expected_slow_cpu_rendering: ttsDevice === 'cpu',
  },
  caches: {
    cache_root: cacheRoot,
    torch_omnivoice: omnivoice,
    gguf_omnivoice: {
      ...gguf,
      complete_for_q8_0: ggufComplete,
      selected_by_active_engine: false,
      benchmarked: false,
    },
    asr_whisper_turbo_ct2: whisperTurbo,
    asr_whisper_large_v3: whisperV3,
  },
  asr: {
    active_engine: engines.asr?.active ?? null,
    active_model: engines.asr?.active_model ?? null,
    device: asrDevice,
    routing_status: asrActive?.routing_status ?? null,
    runtime_versions: asrActive?.execution_evidence?.runtime_versions ?? null,
    model_weights_present: asrModelWeightsPresent,
    ready_for_protected_token_qc: asrModelWeightsPresent && engines.asr?.enabled === true,
  },
  readiness: {
    text_prep_ready: true,
    gguf_weights_complete: ggufComplete,
    active_engine_cpu_confirmed: ttsDevice === 'cpu',
    cuda_ready: ttsActive?.routing_status === 'cuda' || (ttsDevice !== null && ttsDevice !== 'cpu'),
    asr_weights_ready: asrModelWeightsPresent,
    audio_render_blocked_by_owner_rights: true,
    blockers: [
      'group_rights: pending_owner_decision',
      'group_phase4_audio: deferred_by_owner',
      ...(ttsActive?.routing_status === 'cuda' || (ttsDevice !== null && ttsDevice !== 'cpu')
        ? []
        : ['GPU acceleration is not active; active engine reports cpu_fallback.']),
      ...(asrModelWeightsPresent ? [] : ['Local ASR weights are not downloaded; protected-token audio QC cannot run yet.']),
      'Human Persian pronunciation review and independent review are pending.',
    ],
    suggested_next_actions_without_auto_install: [
      'در صورت نیاز به سرعت بیشتر، نسخهٔ CUDA از PyTorch در محیط مجزای VoiceStudio نصب و روی همان اپیزود ثابت بنچمارک شود.',
      'وزن‌های مدل ASR محلی فقط پس از تصمیم مالک دربارهٔ نیاز به QC شنیداری خودکار دانلود شود.',
      'موتور omnivoice-gguf تا اجرای بنچمارک کیفیت و سرعت روی اپیزود ثابت انتخاب نشود.',
    ],
  },
  boundaries: {
    installed_or_downloaded_anything: false,
    changed_voice_engine_setting: false,
    changed_license_or_rights: false,
    generated_audio: false,
    read_secrets: false,
  },
};

mkdirSync(outputDir, { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

console.log(`OK hardware readiness: backend=${report.backend.reachable ? 'reachable' : 'unreachable'}; tts=${report.tts.engine}/${report.tts.device}; torch=${torchVersion ?? 'unknown'}; GPU=${gpu.available ? gpu.adapters[0].name : 'none'}; GGUF complete=${ggufComplete}; ASR weights=${asrModelWeightsPresent}.`);
console.log(`written to ${outputPath}`);
