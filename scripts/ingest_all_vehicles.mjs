#!/usr/bin/env node
/**
 * Empire & Kin — Automatic Vehicle Batch Ingestor
 *
 * Scans public/assets/cc0/models/ for every vehicle *.glb (skipping character_*),
 * runs scripts/ingest_vehicle_glb.mjs to validate nodes and emit *.physics.json,
 * registers each vehicle in public/assets/cc0/manifest.json, and writes
 * public/assets/cc0/models/vehicles_index.json so the game loads every
 * ingested vehicle automatically as default.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MODELS_DIR = path.resolve('public/assets/cc0/models');
const MANIFEST_PATH = path.resolve('public/assets/cc0/manifest.json');
const INDEX_PATH = path.join(MODELS_DIR, 'vehicles_index.json');
const INGEST_SCRIPT = path.resolve('scripts/ingest_vehicle_glb.mjs');

function inferArchetype(fileName) {
  const low = fileName.toLowerCase();
  if (low.includes('police') || low.includes('cruiser') || low.includes('cop')) return 'police_cruiser';
  if (low.includes('taxi') || low.includes('cab')) return 'taxi';
  if (low.includes('truck') || low.includes('van') || low.includes('hauler') || low.includes('pickup')) return 'truck';
  if (low.includes('sedan') || low.includes('tudor') || low.includes('saloon')) return 'sedan';
  return 'coupe';
}

function isVehicleGlb(fileName) {
  const low = fileName.toLowerCase();
  if (!low.endsWith('.glb')) return false;
  if (low.startsWith('character_') || low.startsWith('npc_') || low.startsWith('player_')) return false;
  if (low.includes('soldier') || low.includes('humanoid') || low.includes('rig')) return false;
  return true;
}

function main() {
  if (!fs.existsSync(MODELS_DIR)) {
    console.error(`[ingest_all_vehicles] Missing directory: ${MODELS_DIR}`);
    process.exit(1);
  }
  const manifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : { generatedAt: new Date().toISOString(), textures: {}, hdri: {}, models: {} };

  const files = fs.readdirSync(MODELS_DIR).filter(isVehicleGlb).sort();
  if (files.length === 0) {
    console.log('[ingest_all_vehicles] No vehicle .glb files found.');
    return;
  }

  const indexEntries = [];
  for (const file of files) {
    const absGlb = path.join(MODELS_DIR, file);
    const baseName = path.basename(file, '.glb');
    const archetype = inferArchetype(baseName);

    // Preserve any existing manifest license/source if already registered
    const existing = Object.values(manifest.models ?? {}).find(
      (m) => m && typeof m.url === 'string' && m.url.endsWith(`/${file}`)
    );
    const license = existing?.license ?? 'CC0';
    const source = existing?.source ?? 'local';

    execFileSync(
      process.execPath,
      [
        INGEST_SCRIPT,
        '--input', absGlb,
        '--out', MODELS_DIR,
        '--name', baseName,
        '--archetype', archetype === 'police_cruiser' ? 'sedan' : archetype,
        '--license', license,
        '--source', source,
      ],
      { stdio: 'inherit' }
    );

    const sidecarPath = path.join(MODELS_DIR, `${baseName}.physics.json`);
    const sidecar = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
    const entry = {
      id: baseName,
      archetype,
      license,
      source,
      url: `/assets/cc0/models/${file}`,
      physicsSidecar: `/assets/cc0/models/${baseName}.physics.json`,
      dracoCompressed: sidecar.dracoCompressed,
      bytes: sidecar.bytes,
      dimensions: {
        width: sidecar.width,
        height: sidecar.height,
        length: sidecar.length,
        wheelbase: sidecar.wheelbase,
        trackWidth: sidecar.trackWidth,
        wheelRadius: sidecar.wheelRadius,
      },
      nodesFound: sidecar.nodesFound,
    };
    indexEntries.push(entry);

    manifest.models = manifest.models ?? {};
    const manifestKey = baseName === 'vehicle_classic' ? 'vehicle' : `vehicle_${baseName}`;
    manifest.models[manifestKey] = {
      license,
      role: 'vehicle',
      archetype,
      source,
      url: entry.url,
      physicsSidecar: entry.physicsSidecar,
      dracoCompressed: entry.dracoCompressed,
      bytes: entry.bytes,
    };
  }

  manifest.generatedAt = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(
    INDEX_PATH,
    JSON.stringify({ generatedAt: manifest.generatedAt, vehicles: indexEntries }, null, 2) + '\n',
    'utf8'
  );
  console.log(`[ingest_all_vehicles] Indexed ${indexEntries.length} default vehicle(s) -> ${path.relative(process.cwd(), INDEX_PATH)}`);
}

main();
