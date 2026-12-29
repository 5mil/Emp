// Automated CC0 / Open-Source Asset Fetcher for Empire & Kin
// Downloads verified 1K Poly Haven PBR textures, a golden-dusk HDRI,
// glTF 3D props (wine barrel, wooden crate, lantern, street lamp),
// and official Three.js / Khronos GLB rigged character & vehicle samples
// directly into public/assets/cc0/ and writes public/assets/cc0/manifest.json.

import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_ROOT = path.resolve('public/assets/cc0');
const UA = 'EmpireAndKin/1.0 (https://empire-and-kin.local; CC0 asset fetcher)';

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadFile(url, dest) {
  await ensureDir(path.dirname(dest));
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 64) throw new Error(`Suspiciously small file (${buf.length}B): ${url}`);
  await fs.writeFile(dest, buf);
  return buf.length;
}

async function downloadPolyHavenTexture(slug, outName, resKey = '1k') {
  console.log(`[PolyHaven TEX] ${slug} (${resKey})...`);
  const data = await fetchJson(`https://api.polyhaven.com/files/${slug}`);
  const pickMap = (node) => {
    if (!node?.[resKey]) return null;
    return node[resKey].jpg?.url || node[resKey].png?.url || null;
  };
  const diffuseUrl = pickMap(data.Diffuse || data.diff || data.albedo);
  const normalUrl = pickMap(data.nor_gl || data.Normal || data.nor_dx);
  const roughUrl = pickMap(data.Rough || data.rough || data.roughness);
  if (!diffuseUrl) throw new Error(`No diffuse map found for ${slug}`);

  const baseDir = path.join(OUT_ROOT, 'textures', outName);
  const entry = {
    slug,
    source: `https://polyhaven.com/a/${slug}`,
    license: 'CC0',
    resolution: resKey,
    diffuse: `/assets/cc0/textures/${outName}/diffuse.jpg`,
    normal: null,
    roughness: null,
  };
  await downloadFile(diffuseUrl, path.join(baseDir, 'diffuse.jpg'));
  if (normalUrl) {
    const ext = normalUrl.endsWith('.png') ? 'png' : 'jpg';
    await downloadFile(normalUrl, path.join(baseDir, `normal.${ext}`));
    entry.normal = `/assets/cc0/textures/${outName}/normal.${ext}`;
  }
  if (roughUrl) {
    const ext = roughUrl.endsWith('.png') ? 'png' : 'jpg';
    await downloadFile(roughUrl, path.join(baseDir, `roughness.${ext}`));
    entry.roughness = `/assets/cc0/textures/${outName}/roughness.${ext}`;
  }
  console.log(`  ✓ saved texture ${outName}`);
  return entry;
}

async function downloadPolyHavenHdri(slugCandidates, outName, resKey = '1k') {
  for (const slug of slugCandidates) {
    try {
      console.log(`[PolyHaven HDRI] trying ${slug} (${resKey})...`);
      const data = await fetchJson(`https://api.polyhaven.com/files/${slug}`);
      const url = data.hdri?.[resKey]?.hdr?.url;
      if (!url) continue;
      const rel = `/assets/cc0/hdri/${outName}.hdr`;
      const bytes = await downloadFile(url, path.join(OUT_ROOT, 'hdri', `${outName}.hdr`));
      console.log(`  ✓ saved HDRI ${outName}.hdr (${(bytes / 1024).toFixed(0)} KB)`);
      return {
        slug,
        source: `https://polyhaven.com/a/${slug}`,
        license: 'CC0',
        resolution: resKey,
        url: rel,
      };
    } catch (err) {
      console.warn(`  ! skip ${slug}: ${err.message}`);
    }
  }
  throw new Error(`No HDRI candidate succeeded for ${outName}`);
}

async function downloadPolyHavenModel(slugCandidates, outName, resKey = '1k') {
  for (const slug of slugCandidates) {
    try {
      console.log(`[PolyHaven MODEL] trying ${slug} (${resKey})...`);
      const data = await fetchJson(`https://api.polyhaven.com/files/${slug}`);
      const gltfBlock = data.gltf?.[resKey]?.gltf;
      if (!gltfBlock?.url) continue;
      const baseDir = path.join(OUT_ROOT, 'models', outName);
      const gltfFileName = `${outName}.gltf`;
      await downloadFile(gltfBlock.url, path.join(baseDir, gltfFileName));
      const includes = gltfBlock.include || {};
      let incCount = 0;
      for (const [relPath, info] of Object.entries(includes)) {
        if (!info?.url) continue;
        await downloadFile(info.url, path.join(baseDir, relPath));
        incCount++;
      }
      console.log(`  ✓ saved model ${outName} (${incCount} included files)`);
      return {
        slug,
        source: `https://polyhaven.com/a/${slug}`,
        license: 'CC0',
        resolution: resKey,
        url: `/assets/cc0/models/${outName}/${gltfFileName}`,
      };
    } catch (err) {
      console.warn(`  ! skip ${slug}: ${err.message}`);
    }
  }
  console.warn(`  ✗ no model candidate succeeded for ${outName}`);
  return null;
}

async function downloadDirectGlb(urls, outName, meta) {
  for (const url of urls) {
    try {
      console.log(`[GLB] trying ${outName} <- ${url}`);
      const rel = `/assets/cc0/models/${outName}.glb`;
      const bytes = await downloadFile(url, path.join(OUT_ROOT, 'models', `${outName}.glb`));
      console.log(`  ✓ saved ${outName}.glb (${(bytes / 1024).toFixed(0)} KB)`);
      return { ...meta, source: url, url: rel, bytes };
    } catch (err) {
      console.warn(`  ! skip ${url}: ${err.message}`);
    }
  }
  return null;
}

async function main() {
  await ensureDir(OUT_ROOT);
  const manifest = {
    generatedAt: new Date().toISOString(),
    textures: {},
    hdri: {},
    models: {},
  };

  // 1. Real 1K CC0 PBR scans from Poly Haven
  const texJobs = [
    ['cobblestone', ['cobblestone_floor_01', 'cobblestone_02', 'cobblestone_large_01']],
    ['brick', ['red_brick', 'red_brick_03', 'stacked_brick_wall']],
    ['wood', ['oak_wood_planks', 'wood_planks', 'raw_wooden_floor_01']],
    ['plaster', ['plastered_wall_02', 'beige_wall_001', 'rough_plaster_brick']],
    ['asphalt', ['asphalt_02', 'asphalt_01']],
  ];
  for (const [key, slugs] of texJobs) {
    for (const slug of slugs) {
      try {
        manifest.textures[key] = await downloadPolyHavenTexture(slug, key, '1k');
        break;
      } catch (err) {
        console.warn(`  ! texture ${slug} failed: ${err.message}`);
      }
    }
  }

  // 2. Real 1K CC0 Golden-Dusk HDRI
  try {
    manifest.hdri.goldenDusk = await downloadPolyHavenHdri(
      ['venice_sunset', 'kiara_1_dawn', 'golden_gate_hills', 'sunset_jhbcentral', 'grasslands_sunset'],
      'golden_dusk',
      '1k'
    );
  } catch (err) {
    console.warn(`HDRI failed: ${err.message}`);
  }

  // 3. Real 1K CC0 3D Props from Poly Haven
  const propJobs = [
    ['barrel', ['wine_barrel_01', 'wooden_barrel_01']],
    ['crate', ['wooden_crate_01', 'wooden_crate_02']],
    ['lantern', ['Lantern_01', 'wooden_lantern_01']],
    ['streetLamp', ['street_lamp_01', 'street_lamp_02']],
    ['chair', ['dining_chair_02']],
    ['table', ['round_wooden_table_01', 'wooden_table_02']],
    ['brazier', ['barrel_stove']],
    ['hydrant', ['fire_hydrant']],
    ['bookshelf', ['wooden_bookshelf_worn']],
    ['wineBottles', ['wine_bottles_01']],
    ['ammoBox', ['ammo_box']],
  ];
  for (const [key, slugs] of propJobs) {
    const res = await downloadPolyHavenModel(slugs, key, '1k');
    if (res) manifest.models[key] = res;
  }

  // 4. Open-source rigged animated human character (Three.js official sample with Idle/Walk/Run clips)
  const soldier = await downloadDirectGlb(
    [
      'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/Soldier.glb',
      'https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/Soldier.glb',
    ],
    'character_soldier',
    { license: 'MIT (Three.js official example)', role: 'humanoid_animated' }
  );
  if (soldier) manifest.models.character = soldier;

  // 5. Optional lightweight classic sports coupe sample for garage reference
  const car = await downloadDirectGlb(
    [
      'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/ferrari.glb',
    ],
    'vehicle_classic',
    { license: 'Open sample (Three.js examples)', role: 'vehicle' }
  );
  if (car) manifest.models.vehicle = car;

  await fs.writeFile(path.join(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log('\nDone! Wrote public/assets/cc0/manifest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
