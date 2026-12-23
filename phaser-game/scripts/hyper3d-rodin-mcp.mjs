#!/usr/bin/env node
/**
 * Local Zero-OAuth Hyper3D Rodin v2 REST MCP Server (stdio JSON-RPC 2.0)
 *
 * Replaces the broken remote `https://api.hyper3d.com/api/mcp` OAuth connector
 * (which returned `{"error":"not_found"}`) with a local stdio MCP server
 * powered directly by Hyper3D Rodin's official v2 REST API (`https://api.hyper3d.com/api/v2`).
 */

import {
  checkRodinStatus,
  createRodinRiggingTask,
  createRodinTask,
  createRodinTextureTask,
  downloadFileTo,
  fetchRodinDownloads,
  generateAndImportPokemonGlb,
  runRodinDoctor,
} from './hyper3d-rodin-api.mjs';

const SERVER_INFO = {
  name: 'hyper3d-rodin-rest-mcp',
  version: '2.0.0',
};

const TOOLS = [
  {
    name: 'rodin_doctor',
    description: 'Verify Hyper3D Rodin v2 REST API configuration, API key status, and PokemonKorea manifest status.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'rodin_create_task',
    description: 'Create an Image-to-3D or Text-to-3D generation task via official Hyper3D Rodin v2 REST API (POST /api/v2/rodin).',
    inputSchema: {
      type: 'object',
      properties: {
        images: { type: 'array', items: { type: 'string' }, description: '1 to 5 local image paths.' },
        prompt: { type: 'string', description: 'Text description or conditioning prompt.' },
        tier: { type: 'string', default: 'Gen-2.5-Medium' },
        quality: { type: 'string', enum: ['high', 'medium', 'low', 'extra-low'], default: 'medium' },
        material: { type: 'string', enum: ['PBR', 'Shaded', 'All'], default: 'PBR' },
      },
    },
  },
  {
    name: 'rodin_rig_model',
    description: 'Rig and skin a 3D model via Hyper3D Rodin Rigging REST API (POST /api/v2/rigging).',
    inputSchema: {
      type: 'object',
      properties: {
        assetId: { type: 'string', description: 'Task UUID of a completed Rodin generation task.' },
        modelPath: { type: 'string', description: 'Local .glb/.fbx/.obj file path.' },
        imagePath: { type: 'string', description: 'Optional front reference image path.' },
        boneTemplate: { type: 'string', enum: ['auto', 'human', 'quadruped', 'bird', 'dragon', 'kaiju', 'custom'], default: 'auto' },
        skeletonDescription: { type: 'string' },
        skinningMethod: { type: 'string', enum: ['shell', 'core'], default: 'shell' },
      },
    },
  },
  {
    name: 'rodin_texture_model',
    description: 'Generate PBR textures for an untextured 3D mesh via Rodin REST API (POST /api/v2/rodin_texture_only).',
    inputSchema: {
      type: 'object',
      properties: {
        modelPath: { type: 'string' },
        imagePath: { type: 'string' },
        prompt: { type: 'string' },
        resolution: { type: 'string', enum: ['Basic', 'High'], default: 'High' },
      },
      required: ['modelPath'],
    },
  },
  {
    name: 'rodin_check_status',
    description: 'Check Rodin v2 task job statuses using subscription_key (POST /api/v2/status).',
    inputSchema: {
      type: 'object',
      properties: { subscriptionKey: { type: 'string' } },
      required: ['subscriptionKey'],
    },
  },
  {
    name: 'rodin_download_task',
    description: 'Fetch signed download URLs (and optionally save locally) for a completed Rodin task_uuid (POST /api/v2/download).',
    inputSchema: {
      type: 'object',
      properties: {
        taskUuid: { type: 'string' },
        outputPath: { type: 'string' },
      },
      required: ['taskUuid'],
    },
  },
  {
    name: 'rodin_generate_pokemon_glb',
    description: 'End-to-end PokemonKorea pipeline: generate (and optionally rig) a 3D Pokémon via Rodin v2 REST API, poll until Done, optimize (Draco + WebP 1024 < 4 MiB), and register in public/assets/models3d/manifest.json.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        images: { type: 'array', items: { type: 'string' } },
        prompt: { type: 'string' },
        tier: { type: 'string', default: 'Gen-2.5-Medium' },
        quality: { type: 'string', default: 'medium' },
        autoRig: { type: 'boolean', default: false },
        boneTemplate: { type: 'string', default: 'auto' },
        rotY: { type: 'number' },
        scale: { type: 'number' },
      },
      required: ['key'],
    },
  },
];

let useContentLengthFraming = false;

function sendJsonRpc(payload) {
  const json = JSON.stringify(payload);
  if (useContentLengthFraming) {
    const byteLen = Buffer.byteLength(json, 'utf8');
    process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'rodin_doctor':
      return await runRodinDoctor();
    case 'rodin_create_task':
      return await createRodinTask(args);
    case 'rodin_rig_model':
      return await createRodinRiggingTask(args);
    case 'rodin_texture_model':
      return await createRodinTextureTask(args);
    case 'rodin_check_status':
      return await checkRodinStatus(args.subscriptionKey);
    case 'rodin_download_task': {
      const list = await fetchRodinDownloads(args.taskUuid);
      let savedTo = null;
      if (args.outputPath && list[0]?.url) {
        savedTo = await downloadFileTo(list[0].url, args.outputPath);
      }
      return { taskUuid: args.taskUuid, savedTo, list };
    }
    case 'rodin_generate_pokemon_glb':
      return await generateAndImportPokemonGlb(args);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;
  if (id === undefined || id === null) return;

  try {
    if (method === 'initialize') {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }
    if (method === 'ping') {
      sendJsonRpc({ jsonrpc: '2.0', id, result: {} });
      return;
    }
    if (method === 'tools/list') {
      sendJsonRpc({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }
    if (method === 'tools/call') {
      try {
        const out = await handleToolCall(params?.name, params?.arguments || {});
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], isError: false },
        });
      } catch (toolErr) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: String(toolErr?.message || toolErr) }], isError: true },
        });
      }
      return;
    }
    sendJsonRpc({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (err) {
    sendJsonRpc({ jsonrpc: '2.0', id, error: { code: -32603, message: String(err?.message || err) } });
  }
}

let incomingBuffer = Buffer.alloc(0);

function drainBuffer() {
  while (incomingBuffer.length > 0) {
    const head = incomingBuffer.slice(0, Math.min(64, incomingBuffer.length)).toString('utf8');
    if (/^Content-Length:/i.test(head)) {
      useContentLengthFraming = true;
      const headerEnd = incomingBuffer.indexOf('\r\n\r\n');
      if (headerEnd < 0) return;
      const headerText = incomingBuffer.slice(0, headerEnd).toString('utf8');
      const m = headerText.match(/Content-Length:\s*(\d+)/i);
      if (!m) {
        incomingBuffer = incomingBuffer.slice(headerEnd + 4);
        continue;
      }
      const len = Number(m[1]);
      const msgEnd = headerEnd + 4 + len;
      if (incomingBuffer.length < msgEnd) return;
      const jsonStr = incomingBuffer.slice(headerEnd + 4, msgEnd).toString('utf8');
      incomingBuffer = incomingBuffer.slice(msgEnd);
      try { void handleRpcMessage(JSON.parse(jsonStr)); } catch { /* ignore */ }
      continue;
    }

    const nl = incomingBuffer.indexOf(0x0a);
    if (nl < 0) return;
    const line = incomingBuffer.slice(0, nl).toString('utf8').trim();
    incomingBuffer = incomingBuffer.slice(nl + 1);
    if (!line) continue;
    try { void handleRpcMessage(JSON.parse(line)); } catch { /* ignore */ }
  }
}

process.stdin.on('data', (chunk) => {
  incomingBuffer = Buffer.concat([incomingBuffer, chunk]);
  drainBuffer();
});
