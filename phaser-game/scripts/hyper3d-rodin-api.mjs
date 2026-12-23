#!/usr/bin/env node
/**
 * Official Hyper3D Rodin v2 REST API Client & PokemonKorea 3D Asset Pipeline
 *
 * Replaces the deprecated/broken remote OAuth MCP connector (`{"error":"not_found"}`)
 * with direct Bearer-authenticated REST calls against `https://api.hyper3d.com/api/v2`:
 *   - POST /rodin              (Image-to-3D / Text-to-3D generation)
 *   - POST /rigging            (Auto-rigging & skinning: auto/human/quadruped/bird/dragon/kaiju)
 *   - POST /rodin_texture_only (PBR texture generation for an existing 3D mesh)
 *   - POST /status             (Job polling via subscription_key)
 *   - POST /download           (Signed asset download URLs via task_uuid)
 *
 * Reads `RODIN_API_KEY` (or `HYPER3D_API_KEY`) from `.env.local`, `.env`, or environment.
 * Compatible with Node 16+ (uses built-in `https` + multipart boundary encoder when global
 * `fetch`/`FormData` is absent, and native `fetch` on Node 18+).
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import https from 'node:https';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const MODELS_DIR = path.join(PROJECT_ROOT, 'public', 'assets', 'models3d');
export const MANIFEST_PATH = path.join(MODELS_DIR, 'manifest.json');
export const RODIN_BASE_URL = process.env.RODIN_API_BASE_URL || 'https://api.hyper3d.com/api/v2';
const MAX_MOBILE_GLB_BYTES = 4 * 1024 * 1024;

/** Load `.env.local` and `.env` without external dotenv dependency. */
export function loadLocalEnv(rootDir = PROJECT_ROOT) {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(rootDir, name);
    if (!fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

export function resolveRodinApiKey() {
  loadLocalEnv();
  const key = (process.env.RODIN_API_KEY || process.env.HYPER3D_API_KEY || '').trim();
  if (!key || key === 'your_hyper3d_rodin_api_key_here') return '';
  return key;
}

function requireApiKey() {
  const key = resolveRodinApiKey();
  if (!key) {
    throw new Error(
      'Missing RODIN_API_KEY. Set RODIN_API_KEY in .env.local or your shell environment (from https://developer.hyper3d.ai/).',
    );
  }
  return key;
}

function mimeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.glb') return 'model/gltf-binary';
  if (ext === '.obj') return 'text/plain';
  if (ext === '.fbx') return 'application/octet-stream';
  return 'application/octet-stream';
}

/** Build RFC 7578 multipart/form-data payload buffer (works identically in Node 16..22+). */
async function buildMultipartPayload(fields, files) {
  const boundary = '----PokemonKoreaRodinBoundary' + Math.random().toString(16).slice(2) + Date.now().toString(16);
  const chunks = [];
  const pushText = (s) => chunks.push(Buffer.from(s, 'utf8'));

  for (const [key, value] of Object.entries(fields || {})) {
    if (value === undefined || value === null || value === '') continue;
    const list = Array.isArray(value) ? value : [value];
    for (const item of list) {
      pushText(`--${boundary}\r\n`);
      pushText(`Content-Disposition: form-data; name="${key}"\r\n\r\n`);
      pushText(`${String(item)}\r\n`);
    }
  }

  for (const fileSpec of files || []) {
    const { fieldName, filePath } = fileSpec;
    const abs = path.isAbsolute(filePath) ? filePath : path.resolve(PROJECT_ROOT, filePath);
    const data = await fsp.readFile(abs);
    const filename = path.basename(abs);
    const mime = mimeForFile(abs);
    pushText(`--${boundary}\r\n`);
    pushText(`Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n`);
    pushText(`Content-Type: ${mime}\r\n\r\n`);
    chunks.push(data);
    pushText('\r\n');
  }

  pushText(`--${boundary}--\r\n`);
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/** Perform an HTTPS/HTTP request returning `{ status, headers, bodyBuffer }`. */
function rawHttpRequest(urlString, { method = 'GET', headers = {}, body = null, timeoutMs = 120_000 } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const transport = url.protocol === 'http:' ? http : https;
    const reqHeaders = { ...headers };
    if (body && !reqHeaders['Content-Length']) {
      reqHeaders['Content-Length'] = Buffer.byteLength(body);
    }
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: url.pathname + url.search,
        method,
        headers: reqHeaders,
      },
      (res) => {
        if (res.statusCode && [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          const nextUrl = new URL(res.headers.location, urlString).toString();
          res.resume();
          rawHttpRequest(nextUrl, { method: 'GET', timeoutMs }).then(resolve, reject);
          return;
        }
        const parts = [];
        res.on('data', (chunk) => parts.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            bodyBuffer: Buffer.concat(parts),
          });
        });
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms: ${urlString}`));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function rodinJsonRequest(endpoint, { headers = {}, body = null } = {}) {
  const apiKey = requireApiKey();
  const url = `${RODIN_BASE_URL.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
  const res = await rawHttpRequest(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      ...headers,
    },
    body,
  });
  const text = res.bodyBuffer.toString('utf8');
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Hyper3D Rodin API HTTP ${res.status} returned non-JSON response: ${text.slice(0, 320)}`);
  }
  // Rodin v2 quirk: validation errors can arrive with HTTP 201 and `{ "error": "API_..." }`
  if (res.status >= 400 || json?.error) {
    const detail = json?.message || json?.detail || json?.error || text.slice(0, 320);
    throw new Error(`Hyper3D Rodin API error (${endpoint}, HTTP ${res.status}): ${detail}`);
  }
  return json;
}

/**
 * Submit a Rodin v2 Image-to-3D or Text-to-3D generation task (`POST /rodin`).
 */
export async function createRodinTask({
  images = [],
  prompt = '',
  tier = 'Gen-2.5-Medium',
  geometryFileFormat = 'glb',
  material = 'PBR',
  quality = 'medium',
  meshMode = 'Raw',
  conditionMode = 'concat',
  seed,
} = {}) {
  const imageList = Array.isArray(images) ? images.filter(Boolean) : [images].filter(Boolean);
  if (imageList.length === 0 && !prompt) {
    throw new Error('createRodinTask requires at least one image path (`images`) or a text `prompt`.');
  }
  if (imageList.length > 5) {
    throw new Error('Hyper3D Rodin v2 accepts at most 5 reference images per task.');
  }

  const fields = {
    tier,
    geometry_file_format: geometryFileFormat,
    material,
    quality,
    mesh_mode: meshMode,
  };
  if (prompt) fields.prompt = prompt;
  if (imageList.length > 1) fields.condition_mode = conditionMode;
  if (seed !== undefined) fields.seed = seed;

  const files = imageList.map((filePath) => ({ fieldName: 'images', filePath }));
  const mp = await buildMultipartPayload(fields, files);
  const json = await rodinJsonRequest('/rodin', {
    headers: { 'Content-Type': mp.contentType },
    body: mp.body,
  });
  if (!json?.uuid || !json?.jobs?.subscription_key) {
    throw new Error(`Unexpected /rodin response (missing uuid or subscription_key): ${JSON.stringify(json)}`);
  }
  return {
    taskUuid: json.uuid,
    subscriptionKey: json.jobs.subscription_key,
    jobUuids: json.jobs.uuids || [],
    raw: json,
  };
}

/**
 * Submit a Rodin Rigging API task (`POST /rigging`) to rig & skin a 3D creature/character.
 */
export async function createRodinRiggingTask({
  assetId = '',
  modelPath = '',
  imagePath = '',
  boneTemplate = 'auto',
  skeletonDescription = '',
  skinningMethod = 'shell',
  material = 'PBR',
  geometryFileFormat = 'glb',
} = {}) {
  if (!assetId && !modelPath) {
    throw new Error('createRodinRiggingTask requires either `assetId` (prior Rodin task UUID) or `modelPath`.');
  }
  const fields = {
    bone_template: boneTemplate,
    skinning_method: skinningMethod,
    material,
    geometry_file_format: geometryFileFormat,
  };
  if (assetId) fields.asset_id = assetId;
  if (skeletonDescription) fields.skeleton_description = skeletonDescription;

  const files = [];
  if (modelPath) files.push({ fieldName: 'model', filePath: modelPath });
  if (imagePath) files.push({ fieldName: 'image', filePath: imagePath });

  const mp = await buildMultipartPayload(fields, files);
  const json = await rodinJsonRequest('/rigging', {
    headers: { 'Content-Type': mp.contentType },
    body: mp.body,
  });
  if (!json?.uuid || !json?.jobs?.subscription_key) {
    throw new Error(`Unexpected /rigging response: ${JSON.stringify(json)}`);
  }
  return {
    taskUuid: json.uuid,
    subscriptionKey: json.jobs.subscription_key,
    jobUuids: json.jobs.uuids || [],
    raw: json,
  };
}

/**
 * Submit a Rodin Texture-Only task (`POST /rodin_texture_only`).
 */
export async function createRodinTextureTask({
  modelPath,
  imagePath = '',
  prompt = '',
  material = 'PBR',
  resolution = 'High',
  geometryFileFormat = 'glb',
} = {}) {
  if (!modelPath) throw new Error('createRodinTextureTask requires `modelPath`.');
  const fields = {
    material,
    resolution,
    geometry_file_format: geometryFileFormat,
  };
  if (prompt) fields.prompt = prompt;
  const files = [{ fieldName: 'model', filePath: modelPath }];
  if (imagePath) files.push({ fieldName: 'image', filePath: imagePath });

  const mp = await buildMultipartPayload(fields, files);
  const json = await rodinJsonRequest('/rodin_texture_only', {
    headers: { 'Content-Type': mp.contentType },
    body: mp.body,
  });
  if (!json?.uuid || !json?.jobs?.subscription_key) {
    throw new Error(`Unexpected /rodin_texture_only response: ${JSON.stringify(json)}`);
  }
  return {
    taskUuid: json.uuid,
    subscriptionKey: json.jobs.subscription_key,
    jobUuids: json.jobs.uuids || [],
    raw: json,
  };
}

/** Check job status via `POST /status` (`{ subscription_key }`). */
export async function checkRodinStatus(subscriptionKey) {
  if (!subscriptionKey) throw new Error('checkRodinStatus requires `subscriptionKey`.');
  const body = Buffer.from(JSON.stringify({ subscription_key: subscriptionKey }), 'utf8');
  const json = await rodinJsonRequest('/status', {
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  const jobs = Array.isArray(json?.jobs) ? json.jobs : [];
  const statuses = jobs.map((j) => j.status);
  const failed = jobs.find((j) => j.status === 'Failed' || j.status === 'Canceled');
  const allDone = jobs.length > 0 && jobs.every((j) => j.status === 'Done');
  return {
    allDone,
    failed: Boolean(failed),
    statuses,
    jobs,
    raw: json,
  };
}

/** Poll `POST /status` until all sub-jobs reach `Done` (or fail / time out). */
export async function waitForRodinCompletion(
  subscriptionKey,
  { pollIntervalMs = 5000, timeoutMs = 420_000, onProgress = null } = {},
) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const st = await checkRodinStatus(subscriptionKey);
    if (onProgress) onProgress(st);
    if (st.failed) {
      throw new Error(`Hyper3D Rodin job failed: ${JSON.stringify(st.jobs)}`);
    }
    if (st.allDone) return st;
    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }
  throw new Error(`Timed out waiting for Hyper3D Rodin job (${timeoutMs}ms).`);
}

/** Fetch signed download URLs via `POST /download` (`{ task_uuid }`). */
export async function fetchRodinDownloads(taskUuid) {
  if (!taskUuid) throw new Error('fetchRodinDownloads requires `taskUuid`.');
  const body = Buffer.from(JSON.stringify({ task_uuid: taskUuid }), 'utf8');
  const json = await rodinJsonRequest('/download', {
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  const list = Array.isArray(json?.list) ? json.list : [];
  return list;
}

/** Download a signed asset URL to a local file path. */
export async function downloadFileTo(url, destPath) {
  await fsp.mkdir(path.dirname(destPath), { recursive: true });
  const res = await rawHttpRequest(url, { method: 'GET', timeoutMs: 180_000 });
  if (res.status >= 400) {
    throw new Error(`Failed to download asset HTTP ${res.status}: ${url}`);
  }
  await fsp.writeFile(destPath, res.bodyBuffer);
  return destPath;
}

/**
 * Optimize a downloaded GLB for PokemonKorea mobile/desktop budgets (Draco + WebP 1024, < 4 MiB)
 * and register it in `public/assets/models3d/manifest.json` with `source: "hyper3d-rodin"`.
 */
export async function optimizeAndRegisterPokemonGlb({
  key,
  inputGlbPath,
  generationId = '',
  rotX,
  rotY,
  rotZ,
  scale,
  updateManifest = true,
}) {
  if (!key) throw new Error('optimizeAndRegisterPokemonGlb requires species `key`.');
  const normalizedKey = String(key).trim().toLowerCase();
  const outGlbPath = path.join(MODELS_DIR, `${normalizedKey}.glb`);
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'rodin-glb-'));
  const stagedOut = path.join(tmpDir, `${normalizedKey}.opt.glb`);

  try {
    const localBin = path.join(PROJECT_ROOT, 'node_modules', '.bin', 'gltf-transform');
    if (fs.existsSync(localBin)) {
      await execFileAsync(localBin, [
        'optimize',
        inputGlbPath,
        stagedOut,
        '--compress', 'draco',
        '--texture-compress', 'webp',
        '--texture-size', '1024',
      ]);
    } else {
      await execFileAsync('npx', [
        '--yes',
        '@gltf-transform/cli@4.2.1',
        'optimize',
        inputGlbPath,
        stagedOut,
        '--compress', 'draco',
        '--texture-compress', 'webp',
        '--texture-size', '1024',
      ]);
    }
  } catch {
    // Fallback if external optimizer CLI is offline: copy raw GLB directly if within budget
    await fsp.copyFile(inputGlbPath, stagedOut);
  }

  const stat = await fsp.stat(stagedOut);
  if (stat.size > MAX_MOBILE_GLB_BYTES) {
    throw new Error(
      `Optimized GLB for "${normalizedKey}" is ${(stat.size / (1024 * 1024)).toFixed(2)} MiB (exceeds 4.00 MiB mobile limit).`,
    );
  }

  await fsp.mkdir(MODELS_DIR, { recursive: true });
  await fsp.copyFile(stagedOut, outGlbPath);
  await fsp.rm(tmpDir, { recursive: true, force: true });

  if (updateManifest && fs.existsSync(MANIFEST_PATH)) {
    const manifest = JSON.parse(await fsp.readFile(MANIFEST_PATH, 'utf8'));
    const models = Array.isArray(manifest.models) ? manifest.models : [];
    const idx = models.findIndex((m) => (typeof m === 'string' ? m : m?.key) === normalizedKey);
    const prev = idx >= 0 && typeof models[idx] === 'object' ? models[idx] : {};
    const nextEntry = {
      ...prev,
      key: normalizedKey,
      source: 'hyper3d-rodin',
      ...(generationId ? { generationId } : {}),
      lightweight: true,
      optimized: true,
      ...(typeof rotX === 'number' ? { rotX } : {}),
      ...(typeof rotY === 'number' ? { rotY } : {}),
      ...(typeof rotZ === 'number' ? { rotZ } : {}),
      ...(typeof scale === 'number' ? { scale } : {}),
    };
    if (idx >= 0) models[idx] = nextEntry;
    else models.push(nextEntry);
    manifest.models = models;
    await fsp.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  }

  return {
    key: normalizedKey,
    glbPath: outGlbPath,
    bytes: stat.size,
    generationId,
  };
}

/**
 * End-to-end helper: generate (and optionally rig) a Pokémon GLB via Rodin v2 REST API,
 * wait for completion, download `.glb`, optimize, and register in `manifest.json`.
 */
export async function generateAndImportPokemonGlb({
  key,
  images = [],
  prompt = '',
  tier = 'Gen-2.5-Medium',
  quality = 'medium',
  autoRig = false,
  boneTemplate = 'auto',
  rotY,
  scale,
  onProgress = null,
}) {
  const genTask = await createRodinTask({ images, prompt, tier, quality });
  await waitForRodinCompletion(genTask.subscriptionKey, { onProgress });

  let finalTaskUuid = genTask.taskUuid;
  if (autoRig) {
    const rigTask = await createRodinRiggingTask({
      assetId: genTask.taskUuid,
      boneTemplate,
    });
    await waitForRodinCompletion(rigTask.subscriptionKey, { onProgress });
    finalTaskUuid = rigTask.taskUuid;
  }

  const downloads = await fetchRodinDownloads(finalTaskUuid);
  const glbItem = downloads.find((item) => /\.glb(\?|$)/i.test(item.name || item.url || '')) || downloads[0];
  if (!glbItem?.url) {
    throw new Error(`No downloadable GLB returned for task ${finalTaskUuid}: ${JSON.stringify(downloads)}`);
  }

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'rodin-dl-'));
  const rawGlbPath = path.join(tmpDir, `${key || finalTaskUuid}.raw.glb`);
  await downloadFileTo(glbItem.url, rawGlbPath);

  if (!key) {
    return { taskUuid: finalTaskUuid, downloadedPath: rawGlbPath, downloads };
  }

  const imported = await optimizeAndRegisterPokemonGlb({
    key,
    inputGlbPath: rawGlbPath,
    generationId: finalTaskUuid,
    rotY,
    scale,
  });
  await fsp.rm(tmpDir, { recursive: true, force: true });
  return {
    ...imported,
    taskUuid: finalTaskUuid,
  };
}

/** Diagnostic check (`npm run rodin -- doctor`). */
export async function runRodinDoctor() {
  loadLocalEnv();
  const apiKey = resolveRodinApiKey();
  const manifestExists = fs.existsSync(MANIFEST_PATH);
  let rodinCount = 0;
  if (manifestExists) {
    const m = JSON.parse(await fsp.readFile(MANIFEST_PATH, 'utf8'));
    rodinCount = (m.models || []).filter((e) => typeof e === 'object' && e.source === 'hyper3d-rodin').length;
  }
  return {
    ok: true,
    mode: 'hyper3d-rodin-v2-rest',
    baseUrl: RODIN_BASE_URL,
    apiKeyConfigured: Boolean(apiKey),
    apiKeyPreview: apiKey ? `${apiKey.slice(0, 6)}...${apiKey.slice(-4)}` : 'not_set (set RODIN_API_KEY in .env.local)',
    manifestPath: MANIFEST_PATH,
    registeredHyper3dModels: rodinCount,
    endpoints: [
      'POST /rodin',
      'POST /rigging',
      'POST /rodin_texture_only',
      'POST /status',
      'POST /download',
    ],
  };
}

function parseCliArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const k = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[k] = true;
      } else {
        if (flags[k] !== undefined) {
          flags[k] = Array.isArray(flags[k]) ? [...flags[k], next] : [flags[k], next];
        } else {
          flags[k] = next;
        }
        i++;
      }
    } else {
      positional.push(arg);
    }
  }
  return { cmd: positional[0] || 'doctor', positional: positional.slice(1), flags };
}

async function main() {
  const { cmd, flags } = parseCliArgs(process.argv.slice(2));
  if (cmd === 'doctor') {
    const report = await runRodinDoctor();
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  if (cmd === 'status') {
    const res = await checkRodinStatus(flags['subscription-key'] || flags.key);
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (cmd === 'download') {
    const uuid = flags['task-uuid'] || flags.uuid;
    const list = await fetchRodinDownloads(uuid);
    if (flags.out && list[0]?.url) {
      await downloadFileTo(list[0].url, path.resolve(process.cwd(), String(flags.out)));
    }
    console.log(JSON.stringify({ taskUuid: uuid, list }, null, 2));
    return;
  }
  if (cmd === 'rig') {
    const task = await createRodinRiggingTask({
      assetId: flags['asset-id'] || '',
      modelPath: flags.model || '',
      imagePath: flags.image || '',
      boneTemplate: flags.template || 'auto',
      skeletonDescription: flags.skeleton || '',
      skinningMethod: flags.skinning || 'shell',
    });
    if (flags.wait) {
      await waitForRodinCompletion(task.subscriptionKey, {
        onProgress: (s) => process.stderr.write(`[rodin:rig] ${s.statuses.join(', ')}\n`),
      });
      const list = await fetchRodinDownloads(task.taskUuid);
      console.log(JSON.stringify({ ...task, downloads: list }, null, 2));
      return;
    }
    console.log(JSON.stringify(task, null, 2));
    return;
  }
  if (cmd === 'texture') {
    const task = await createRodinTextureTask({
      modelPath: flags.model,
      imagePath: flags.image || '',
      prompt: flags.prompt || '',
      resolution: flags.resolution || 'High',
    });
    console.log(JSON.stringify(task, null, 2));
    return;
  }
  if (cmd === 'generate' || cmd === 'import') {
    const images = flags.image ? (Array.isArray(flags.image) ? flags.image : [flags.image]) : [];
    if (cmd === 'import' || flags.key) {
      const result = await generateAndImportPokemonGlb({
        key: flags.key,
        images,
        prompt: flags.prompt || '',
        tier: flags.tier || 'Gen-2.5-Medium',
        quality: flags.quality || 'medium',
        autoRig: Boolean(flags.rig),
        boneTemplate: flags.template || 'auto',
        rotY: flags.rotY !== undefined ? Number(flags.rotY) : undefined,
        scale: flags.scale !== undefined ? Number(flags.scale) : undefined,
        onProgress: (s) => process.stderr.write(`[rodin] ${s.statuses.join(', ')}\n`),
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    const task = await createRodinTask({
      images,
      prompt: flags.prompt || '',
      tier: flags.tier || 'Gen-2.5-Medium',
      quality: flags.quality || 'medium',
    });
    console.log(JSON.stringify(task, null, 2));
    return;
  }

  console.error(`Unknown command "${cmd}". Supported: doctor | generate | import | rig | texture | status | download`);
  process.exitCode = 1;
}

if (path.resolve(process.argv[1] || '') === __filename) {
  main().catch((err) => {
    console.error('[hyper3d-rodin-api]', err.message || err);
    process.exitCode = 1;
  });
}
