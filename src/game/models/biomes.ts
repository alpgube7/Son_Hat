import * as THREE from 'three';
import {
  createArmorPanelPBR,
  createBiomeFloorPBR,
  createContactShadowTexture,
  createCustomSkyTexture,
  createHorizonGlowTexture,
} from '../textures';
import type { AABB, LevelConfig } from '../types';
import { type EnvironmentBuild, buildCityEnvironment, buildSocketPad } from './environment';

type TrackFn = <T extends { dispose: () => void }>(item: T) => T;

export function buildLevelEnvironment(
  level: LevelConfig,
  maxAnisotropy: number,
): EnvironmentBuild {
  if (level.biome === 'street') {
    return buildCityEnvironment(maxAnisotropy);
  }

  const root = new THREE.Group();
  const farDecorGroup = new THREE.Group();
  root.add(farDecorGroup);
  const disposables: Array<{ dispose: () => void }> = [];
  const track: TrackFn = (item) => {
    disposables.push(item);
    return item;
  };

  const contactShadowTex = track(createContactShadowTexture());

  // 1. Custom Biome Sky Dome
  const skyTex = track(createCustomSkyTexture(level.sky));
  const skyDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(260, 28, 18)),
    track(
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    ),
  );
  skyDome.rotation.y = Math.PI / 2;
  skyDome.position.set(0, -8, -25);
  root.add(skyDome);

  // 2. Main Playable Biome Deck / Floor (PBR)
  const floorPBR = track(createBiomeFloorPBR(level.biome, maxAnisotropy));
  const arenaW = level.arena.maxX - level.arena.minX + (level.biome === 'labyrinth' ? 12 : 3.2);
  const arenaD = level.arena.maxZ - level.arena.minZ;
  const deckLength = Math.max(148, arenaD + 44);
  const deckCenterZ =
    level.biome === 'labyrinth'
      ? (level.arena.minZ + level.arena.maxZ) * 0.5
      : -24;
  const floorRoughness =
    level.biome === 'arctic'
      ? 0.42
      : level.biome === 'harbor'
        ? 0.38
        : level.biome === 'skybridge' || level.biome === 'orbital'
          ? 0.46
          : level.biome === 'crystal'
            ? 0.35
            : 0.84;
  const floorMetalness =
    level.biome === 'foundry' || level.biome === 'orbital'
      ? 0.42
      : level.biome === 'skybridge' || level.biome === 'crystal' || level.biome === 'labyrinth'
        ? 0.25
        : 0.08;

  const mainDeck = new THREE.Mesh(
    track(new THREE.PlaneGeometry(arenaW, deckLength)),
    track(
      new THREE.MeshStandardMaterial({
        map: floorPBR.map,
        roughnessMap: floorPBR.roughnessMap,
        normalMap: floorPBR.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: floorRoughness,
        metalness: floorMetalness,
        envMapIntensity:
          level.biome === 'arctic' || level.biome === 'harbor' || level.biome === 'crystal'
            ? 1.3
            : 1.05,
      }),
    ),
  );
  mainDeck.rotation.x = -Math.PI / 2;
  mainDeck.position.set(0, 0, deckCenterZ);
  mainDeck.receiveShadow = true;
  root.add(mainDeck);

  // 3. Dispatch Bespoke 3D World Builder
  let update: ((dt: number, time: number) => void) | undefined;

  switch (level.biome) {
    case 'arctic':
      update = buildArcticBiome(level, root, farDecorGroup, maxAnisotropy, contactShadowTex, track);
      break;
    case 'canyon':
      update = buildCanyonBiome(level, root, farDecorGroup, maxAnisotropy, contactShadowTex, track);
      break;
    case 'harbor':
      update = buildHarborBiome(level, root, farDecorGroup, maxAnisotropy, contactShadowTex, track);
      break;
    case 'foundry':
      update = buildFoundryBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'biodome':
      update = buildBiodomeBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'skybridge':
      update = buildSkybridgeBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'metro':
      update = buildMetroBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'desert':
      update = buildDesertBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'orbital':
      update = buildOrbitalBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'crystal':
      update = buildCrystalBiome(level, root, farDecorGroup, contactShadowTex, track);
      break;
    case 'labyrinth':
      update = buildLabyrinthBiome(level, root, farDecorGroup, maxAnisotropy, contactShadowTex, track);
      break;
  }

  // 4. Grounded Relay Sockets A & B (matching exact level coordinates)
  const socketA = buildSocketPad('A', level.sockets.A.x, level.sockets.A.z, '#34E6FF', track);
  const socketB = buildSocketPad('B', level.sockets.B.x, level.sockets.B.z, level.themeColor, track);
  root.add(socketA.group);
  root.add(socketB.group);

  return {
    root,
    farDecorGroup,
    socketA,
    socketB,
    disposables,
    update,
  };
}

function aabbMetrics(c: AABB) {
  return {
    cx: (c.minX + c.maxX) * 0.5,
    cz: (c.minZ + c.maxZ) * 0.5,
    w: c.maxX - c.minX,
    d: c.maxZ - c.minZ,
    h: c.maxY - c.minY,
  };
}

function addGroundShadow(
  parent: THREE.Object3D,
  w: number,
  d: number,
  shadowTex: THREE.Texture,
  track: TrackFn,
  opacity = 0.62,
): void {
  const m = new THREE.Mesh(
    track(new THREE.PlaneGeometry(w, d)).rotateX(-Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity,
      }),
    ),
  );
  m.position.y = 0.025;
  parent.add(m);
}

// ============================================================================
// LEVEL 2: ARCTIC GLACIER OUTPOST (Buzul İstasyonu K-9)
// ============================================================================
function buildArcticBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const snowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe6f2fa, roughness: 0.72, metalness: 0.04 }),
  );
  const glacierIceMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8bd6f8,
      roughness: 0.16,
      metalness: 0.05,
      transmission: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );
  const orangeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xea6d20, roughness: 0.42, metalness: 0.2 }),
  );
  const darkSlateMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2d3b4d, roughness: 0.5, metalness: 0.45 }),
  );
  const whiteMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdce6f0, roughness: 0.36, metalness: 0.3 }),
  );
  const amberGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffc66d,
      emissive: 0xff8c24,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  // Expansive snowy plain apron
  const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 280)), snowMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.06, -30);
  root.add(apron);

  // Towering glacier canyon cliff walls framing both sides
  const cliffGeo = track(new THREE.ConeGeometry(1, 1, 5));
  for (let i = 0; i < 16; i++) {
    const z = 34 - i * 10.5;
    for (const side of [-1, 1]) {
      const h = 11 + ((i * 7 + (side > 0 ? 3 : 0)) % 11);
      const r = 6.5 + (i % 3) * 2.2;
      const cliff = new THREE.Mesh(cliffGeo, i % 3 === 0 ? glacierIceMat : snowMat);
      cliff.position.set(side * (16.8 + (i % 2) * 2.2), h * 0.42, z);
      cliff.scale.set(r, h, r * 1.15);
      cliff.rotation.y = i * 0.9 + side;
      cliff.castShadow = i < 9;
      cliff.receiveShadow = true;
      (i < 9 ? root : farDecor).add(cliff);
    }
  }

  // Arctic glowing beacon poles along the glacial corridor
  const poleGeo = track(new THREE.CylinderGeometry(0.1, 0.14, 4.4, 8));
  const beaconGeo = track(new THREE.BoxGeometry(0.36, 0.36, 0.36));
  for (const bz of [22, 8, -6, -20, -34]) {
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(poleGeo, orangeMat);
      p.position.set(side * 12.6, 2.2, bz);
      root.add(p);
      const b = new THREE.Mesh(beaconGeo, amberGlowMat);
      b.position.set(side * 12.6, 4.5, bz);
      root.add(b);
    }
  }

  // Far Arctic Radar Outpost Tower & Rotating Dish on left horizon
  const radarTower = new THREE.Group();
  radarTower.position.set(-19, 0, -68);
  const towerBase = new THREE.Mesh(track(new THREE.CylinderGeometry(2.8, 4.2, 18, 8)), whiteMetalMat);
  towerBase.position.y = 9;
  radarTower.add(towerBase);
  const towerStripe = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.5, 3.2, 8)), orangeMat);
  towerStripe.position.y = 13.5;
  radarTower.add(towerStripe);
  const radarDishGroup = new THREE.Group();
  radarDishGroup.position.set(0, 20.5, 0);
  const dish = new THREE.Mesh(
    track(new THREE.SphereGeometry(5.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42)),
    whiteMetalMat,
  );
  dish.rotation.x = Math.PI * 0.65;
  radarDishGroup.add(dish);
  radarTower.add(radarDishGroup);
  farDecor.add(radarTower);

  // Far ice arch bridge framing horizon Boss
  const archLeft = new THREE.Mesh(track(new THREE.BoxGeometry(8, 28, 9)), glacierIceMat);
  archLeft.position.set(-22, 14, -95);
  archLeft.rotation.z = -0.18;
  farDecor.add(archLeft);
  const archRight = new THREE.Mesh(track(new THREE.BoxGeometry(8, 28, 9)), glacierIceMat);
  archRight.position.set(22, 14, -95);
  archRight.rotation.z = 0.18;
  farDecor.add(archRight);
  const archTop = new THREE.Mesh(track(new THREE.BoxGeometry(42, 6, 8)), snowMat);
  archTop.position.set(0, 26, -95);
  farDecor.add(archTop);

  // Exact 1:1 Cover Colliders
  const panelPBR = track(createArmorPanelPBR(maxAnisotropy, '#EA6D20', 0.2));
  const snowcatBodyMat = track(
    new THREE.MeshStandardMaterial({
      map: panelPBR.map,
      roughnessMap: panelPBR.roughnessMap,
      normalMap: panelPBR.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.44,
      metalness: 0.24,
      envMapIntensity: 1.2,
    }),
  );

  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.4, d + 1.4, shadowTex, track, 0.55);

    if (c.id === 'snowcat_left') {
      // High-visibility Orange Arctic Tracked Snowcat Crawler
      for (const tx of [-w * 0.36, w * 0.36]) {
        const tread = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.9, d * 0.95)), darkSlateMat);
        tread.position.set(tx, 0.45, 0);
        tread.castShadow = true;
        g.add(tread);
      }
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.86, 1.15, d * 0.92)), snowcatBodyMat);
      hull.position.set(0, 1.32, 0);
      hull.castShadow = true;
      hull.receiveShadow = true;
      g.add(hull);
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.72, 0.9, d * 0.45)), snowcatBodyMat);
      cab.position.set(0, 2.25, -d * 0.14);
      cab.castShadow = true;
      g.add(cab);
      const glass = new THREE.Mesh(
        track(new THREE.BoxGeometry(w * 0.62, 0.52, 0.18)),
        track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.7 })),
      );
      glass.position.set(0, 2.28, -d * 0.36);
      g.add(glass);
      const lightBar = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.16, 0.16)), amberGlowMat);
      lightBar.position.set(0, 2.75, -d * 0.32);
      g.add(lightBar);
    } else if (c.id === 'arctic_pod_right') {
      // Geodesic Polar Research Habitat Dome
      const base = new THREE.Mesh(track(new THREE.CylinderGeometry(w * 0.48, w * 0.5, 0.75, 10)), darkSlateMat);
      base.position.y = 0.38;
      base.castShadow = true;
      g.add(base);
      const dome = new THREE.Mesh(
        track(new THREE.SphereGeometry(w * 0.48, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        whiteMetalMat,
      );
      dome.position.y = 0.72;
      dome.scale.y = 1.05;
      dome.castShadow = true;
      dome.receiveShadow = true;
      g.add(dome);
      const stripe = new THREE.Mesh(track(new THREE.TorusGeometry(w * 0.44, 0.16, 8, 20)), orangeMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = 1.42;
      g.add(stripe);
      const windowBand = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.52, 1.6)), amberGlowMat);
      windowBand.position.set(-w * 0.46, 1.55, 0);
      g.add(windowBand);
    } else if (c.id.includes('ice')) {
      // Jagged crystalline glacier ice ridge
      for (let k = -1; k <= 1; k++) {
        const shard = new THREE.Mesh(track(new THREE.ConeGeometry(w * 0.28, h * (1.0 - Math.abs(k) * 0.18), 5)), glacierIceMat);
        shard.position.set(k * w * 0.25, h * 0.46, (k % 2) * 0.2);
        shard.rotation.z = k * 0.22;
        shard.castShadow = true;
        shard.receiveShadow = true;
        g.add(shard);
      }
    } else {
      // Insulated Arctic Polar Supply Container
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), whiteMetalMat);
      box.position.y = h * 0.5;
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.12, 0.32, d + 0.12)), orangeMat);
      trim.position.y = h * 0.72;
      g.add(trim);
    }

    root.add(g);
  }

  // Animated Falling Snowflakes (InstancedMesh, zero GC in update)
  const snowCount = 160;
  const flakeGeo = track(new THREE.OctahedronGeometry(0.11, 0));
  const flakeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }));
  const snowInst = new THREE.InstancedMesh(flakeGeo, flakeMat, snowCount);
  const snowSeeds: Array<{ x: number; y: number; z: number; sp: number }> = [];
  for (let i = 0; i < snowCount; i++) {
    snowSeeds.push({
      x: (Math.sin(i * 12.7) * 0.5 + (Math.cos(i * 3.1) * 0.5)) * 28,
      y: ((i * 7.3) % 16) + 0.5,
      z: 28 - ((i * 19.1) % 72),
      sp: 2.2 + (i % 5) * 0.55,
    });
  }
  root.add(snowInst);

  const dummy = new THREE.Object3D();
  return (dt, time) => {
    radarDishGroup.rotation.y = time * 0.45;
    for (let i = 0; i < snowCount; i++) {
      const s = snowSeeds[i];
      s.y -= s.sp * dt;
      if (s.y < 0.2) s.y = 16.5;
      dummy.position.set(s.x + Math.sin(time * 1.4 + i) * 0.9, s.y, s.z);
      dummy.rotation.set(time + i, time * 0.7, 0);
      dummy.updateMatrix();
      snowInst.setMatrixAt(i, dummy.matrix);
    }
    snowInst.instanceMatrix.needsUpdate = true;
  };
}

// ============================================================================
// LEVEL 3: RED CANYON MINE (Kızıl Kanyon Madeni)
// ============================================================================
function buildCanyonBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const mesaDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x8a3d24, roughness: 0.92, metalness: 0.04 }),
  );
  const mesaLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xc2633a, roughness: 0.88, metalness: 0.04 }),
  );
  const rustSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x523930, roughness: 0.58, metalness: 0.48 }),
  );
  const yellowMineMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdea126, roughness: 0.45, metalness: 0.28 }),
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({ color: 0x262426, roughness: 0.9, metalness: 0.1 }),
  );
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffd27d, emissive: 0xff9224, emissiveIntensity: 2.3 }),
  );

  // Martian floor apron
  const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 280)), mesaDarkMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.06, -32);
  root.add(apron);

  // Stepped Layered Red-Rock Canyon Mesa Walls on both sides
  for (let i = 0; i < 15; i++) {
    const z = 34 - i * 11.5;
    for (const side of [-1, 1]) {
      const baseW = 10 + (i % 3) * 3;
      const h1 = 8 + (i % 4) * 2.5;
      const tier1 = new THREE.Mesh(track(new THREE.BoxGeometry(baseW, h1, 12.5)), mesaDarkMat);
      tier1.position.set(side * (16.5 + baseW * 0.4), h1 * 0.5, z);
      tier1.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.06;
      tier1.castShadow = i < 8;
      tier1.receiveShadow = true;
      (i < 8 ? root : farDecor).add(tier1);

      const h2 = 6 + ((i + 1) % 3) * 3;
      const tier2 = new THREE.Mesh(
        track(new THREE.BoxGeometry(baseW * 0.72, h2, 10.2)),
        mesaLightMat,
      );
      tier2.position.set(side * (18.2 + baseW * 0.4), h1 + h2 * 0.5, z);
      (i < 8 ? root : farDecor).add(tier2);
    }
  }

  // Colossal Ore Conveyor Archway spanning across canyon mid-distance
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 15.5, -52);
  const girder = new THREE.Mesh(track(new THREE.BoxGeometry(44, 2.4, 3.6)), rustSteelMat);
  bridgeGroup.add(girder);
  const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(40, 0.55, 3.72)), yellowMineMat);
  stripe.position.y = -0.6;
  bridgeGroup.add(stripe);
  for (const sx of [-16, 16]) {
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 16, 2.8)), rustSteelMat);
    leg.position.set(sx, -8, 0);
    bridgeGroup.add(leg);
  }
  farDecor.add(bridgeGroup);

  // Giant Ringed Martian Gas Planet rising in far dusty sky
  const planetGroup = new THREE.Group();
  planetGroup.position.set(-28, 42, -165);
  const planet = new THREE.Mesh(
    track(new THREE.SphereGeometry(22, 24, 18)),
    track(new THREE.MeshBasicMaterial({ color: 0xe69f70, fog: false })),
  );
  planetGroup.add(planet);
  const ring = new THREE.Mesh(
    track(new THREE.RingGeometry(28, 40, 44)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xf6c79c,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        fog: false,
      }),
    ),
  );
  ring.rotation.set(1.25, 0.25, 0.3);
  planetGroup.add(ring);
  farDecor.add(planetGroup);

  // Exact 1:1 Cover Colliders
  const haulerPBR = track(createArmorPanelPBR(maxAnisotropy, '#D99B28', 0.25));
  const haulerMat = track(
    new THREE.MeshStandardMaterial({
      map: haulerPBR.map,
      roughnessMap: haulerPBR.roughnessMap,
      normalMap: haulerPBR.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.5,
      metalness: 0.3,
      envMapIntensity: 1.2,
    }),
  );

  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.5, d + 1.5, shadowTex, track, 0.65);

    if (c.id === 'ore_hauler_left') {
      // Heavy Industrial Red-Canyon Mining Dump Hauler
      const bed = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.92, 1.55, d * 0.88)), haulerMat);
      bed.position.set(0, 1.85, 0.2);
      bed.castShadow = true;
      bed.receiveShadow = true;
      g.add(bed);
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.55, 1.0, d * 0.3)), rustSteelMat);
      cab.position.set(0, 2.25, -d * 0.34);
      g.add(cab);
      const wheelGeo = track(new THREE.CylinderGeometry(0.76, 0.76, 0.72, 14));
      wheelGeo.rotateZ(Math.PI / 2);
      for (const wx of [-w * 0.42, w * 0.42]) {
        for (const wz of [-d * 0.32, d * 0.28]) {
          const wh = new THREE.Mesh(wheelGeo, tireMat);
          wh.position.set(wx, 0.76, wz);
          wh.castShadow = true;
          g.add(wh);
        }
      }
      const hl = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.22, 0.16)), lampGlowMat);
      hl.position.set(0, 1.45, -d * 0.45);
      g.add(hl);
    } else if (c.id === 'drill_rig_left') {
      // Industrial Canyon Ore Drill Tower
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.9, 1.4, d * 0.9)), rustSteelMat);
      base.position.y = 0.7;
      base.castShadow = true;
      g.add(base);
      const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.78, h * 1.45, 8)), yellowMineMat);
      mast.position.y = h * 0.85;
      mast.castShadow = true;
      g.add(mast);
      const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 10, 8)), lampGlowMat);
      beacon.position.y = h * 1.62;
      g.add(beacon);
    } else {
      // Sculpted Stepped Sandstone Boulder / Central Monolith
      const lowRock = new THREE.Mesh(track(new THREE.DodecahedronGeometry(1, 0)), mesaDarkMat);
      lowRock.scale.set(w * 0.54, h * 0.48, d * 0.54);
      lowRock.position.y = h * 0.4;
      lowRock.castShadow = true;
      lowRock.receiveShadow = true;
      g.add(lowRock);
      const topRock = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.76, h * 0.42, d * 0.74)), mesaLightMat);
      topRock.position.y = h * 0.72;
      topRock.rotation.y = 0.22;
      topRock.castShadow = true;
      g.add(topRock);
    }

    root.add(g);
  }

  return (_dt, time) => {
    planetGroup.rotation.y = time * 0.015;
  };
}

// ============================================================================
// LEVEL 4: MIDNIGHT CYBER-HARBOR PIER (Gece Limanı: Rıhtım 09)
// ============================================================================
function buildHarborBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const quayWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3 }),
  );
  const craneYellowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.35 }),
  );
  const oceanMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1f3a,
      roughness: 0.14,
      metalness: 0.55,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
    }),
  );
  const cyanLampMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7ef6ff, emissive: 0x06b6d4, emissiveIntensity: 2.5 }),
  );
  const amberLampMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffe29a, emissive: 0xf59e0b, emissiveIntensity: 2.4 }),
  );

  // Shimmering Midnight Ocean surrounding the elevated concrete pier
  const ocean = new THREE.Mesh(track(new THREE.PlaneGeometry(340, 320)), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, -1.65, -35);
  root.add(ocean);

  // Concrete pier edge aprons dropping down into the dark ocean
  const edgeGeo = track(new THREE.BoxGeometry(1.1, 2.0, 150));
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(edgeGeo, quayWallMat);
    edge.position.set(side * 12.8, -0.82, -24);
    root.add(edge);
  }

  // Towering Yellow Overhead Harbor Gantry Cranes spanning the shipping pier!
  const buildGantryCrane = (z: number, parent: THREE.Group) => {
    const cg = new THREE.Group();
    cg.position.set(0, 0, z);
    for (const sx of [-13.4, 13.4]) {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 17.5, 1.8)), craneYellowMat);
      leg.position.set(sx, 8.75, 0);
      leg.castShadow = parent === root;
      cg.add(leg);
      const flood = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.5, 1.6)), amberLampMat);
      flood.position.set(sx > 0 ? sx - 0.8 : sx + 0.8, 13.5, 0);
      cg.add(flood);
    }
    const crossBeam = new THREE.Mesh(track(new THREE.BoxGeometry(36, 1.6, 2.2)), craneYellowMat);
    crossBeam.position.set(0, 17.6, 0);
    cg.add(crossBeam);
    const trolley = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 1.4, 2.8)), quayWallMat);
    trolley.position.set(4.5, 16.4, 0);
    cg.add(trolley);
    parent.add(cg);
  };
  buildGantryCrane(12, root);
  buildGantryCrane(-14, root);
  buildGantryCrane(-42, farDecor);
  buildGantryCrane(-74, farDecor);

  // Glowing cyan quay bollards lining pier edges
  const bollardGeo = track(new THREE.CylinderGeometry(0.32, 0.42, 0.9, 10));
  for (const bz of [24, 10, -4, -18, -32]) {
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(bollardGeo, quayWallMat);
      b.position.set(side * 11.9, 0.45, bz);
      root.add(b);
      const glow = new THREE.Mesh(track(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 10)), cyanLampMat);
      glow.position.set(side * 11.9, 0.78, bz);
      root.add(glow);
    }
  }

  // Distant Harbor Beacon Lighthouse & Shipping Silhouette
  const lighthouse = new THREE.Mesh(track(new THREE.CylinderGeometry(1.6, 2.8, 26, 10)), quayWallMat);
  lighthouse.position.set(36, 11.5, -110);
  farDecor.add(lighthouse);
  const beaconSpin = new THREE.Group();
  beaconSpin.position.set(36, 25, -110);
  const beaconCore = new THREE.Mesh(track(new THREE.SphereGeometry(1.6, 12, 10)), cyanLampMat);
  beaconSpin.add(beaconCore);
  farDecor.add(beaconSpin);

  // Exact 1:1 Corrugated Multi-Color Cargo Shipping Containers
  const contColors = ['#C83E3B', '#2563EB', '#D97706', '#0D9488', '#475569'];
  level.colliders.forEach((c, idx) => {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.4, d + 1.4, shadowTex, track, 0.72);

    const pbr = track(createArmorPanelPBR(maxAnisotropy, contColors[idx % contColors.length], 0.32));
    const cMat = track(
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        roughnessMap: pbr.roughnessMap,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.46,
        metalness: 0.35,
        envMapIntensity: 1.25,
      }),
    );
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), cMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Steel structural end frames & corner posts
    for (const fz of [-d * 0.48, d * 0.48]) {
      const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.14, h + 0.1, 0.24)), quayWallMat);
      frame.position.set(0, h * 0.5, fz);
      g.add(frame);
    }
    // Glowing cyan ID strip on container upper side
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.08, 0.14, 1.4)), cyanLampMat);
    strip.position.set(0, h - 0.36, 0);
    g.add(strip);

    root.add(g);
  });

  return (_dt, time) => {
    ocean.position.y = -1.65 + Math.sin(time * 1.4) * 0.12;
    beaconSpin.scale.setScalar(1 + Math.sin(time * 3.5) * 0.18);
  };
}

// ============================================================================
// LEVEL 5: VOLCANIC MAGMA FOUNDRY BRIDGE (Volkanik Dökümhane)
// ============================================================================
function buildFoundryBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const darkIronMat = track(
    new THREE.MeshStandardMaterial({ color: 0x26262e, roughness: 0.52, metalness: 0.65 }),
  );
  const basaltMat = track(
    new THREE.MeshStandardMaterial({ color: 0x241918, roughness: 0.94, metalness: 0.05 }),
  );
  const lavaMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      emissive: 0xff3b00,
      emissiveIntensity: 2.2,
      roughness: 0.3,
    }),
  );
  const emberGlowMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffae33, transparent: true, opacity: 0.9 }),
  );

  // Blazing Molten Magma Lake flanking both sides beneath the narrow steel bridge!
  const lavaLake = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 260)), lavaMat);
  lavaLake.rotation.x = -Math.PI / 2;
  lavaLake.position.set(0, -2.6, -28);
  root.add(lavaLake);

  // Steel Bridge Side Walls & Low Guardrails
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 3.2, 150)), darkIronMat);
    skirt.position.set(side * 10.2, -1.4, -24);
    root.add(skirt);

    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.22, 150)), darkIronMat);
    rail.position.set(side * 9.6, 1.05, -24);
    root.add(rail);

    for (let z = 28; z >= -48; z -= 8) {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 1.2, 0.45)), darkIronMat);
      post.position.set(side * 9.6, 0.6, z);
      root.add(post);
    }
  }

  // Towering Industrial Foundry Steel Ribs arching over the bridge
  for (const az of [18, 0, -18, -36, -56, -78]) {
    const parent = az > -42 ? root : farDecor;
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 16, 2.2)), darkIronMat);
      col.position.set(side * 11.4, 7.5, az);
      col.rotation.z = side * 0.12;
      parent.add(col);
    }
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(26, 1.8, 2.4)), darkIronMat);
    beam.position.set(0, 15.2, az);
    parent.add(beam);
  }

  // Volcanic Basalt Cliff Pillars rising out of the lava beyond bridge edges
  const rockGeo = track(new THREE.ConeGeometry(1, 1, 6));
  for (let i = 0; i < 14; i++) {
    const z = 30 - i * 12;
    for (const side of [-1, 1]) {
      const h = 14 + (i % 4) * 5;
      const rock = new THREE.Mesh(rockGeo, basaltMat);
      rock.position.set(side * (24 + (i % 3) * 5), h * 0.35, z);
      rock.scale.set(7.5, h, 8.5);
      farDecor.add(rock);
    }
  }

  // Exact 1:1 Smelter Furnace Cover Pillars & Heat Shields
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.2, d + 1.2, shadowTex, track, 0.72);

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), darkIronMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Glowing furnace vent core slots
    const vent = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.62, 0.34, d + 0.08)), lavaMat);
    vent.position.y = h * 0.65;
    g.add(vent);
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.24, 0.28, d + 0.24)), darkIronMat);
    cap.position.y = h + 0.1;
    g.add(cap);

    root.add(g);
  }

  // Rising Glowing Magma Embers (InstancedMesh)
  const emberCount = 110;
  const emberGeo = track(new THREE.OctahedronGeometry(0.12, 0));
  const emberInst = new THREE.InstancedMesh(emberGeo, emberGlowMat, emberCount);
  const embers: Array<{ x: number; y: number; z: number; sp: number }> = [];
  for (let i = 0; i < emberCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    embers.push({
      x: side * (9.5 + ((i * 5.7) % 14)),
      y: ((i * 3.9) % 14) - 2,
      z: 28 - ((i * 17.3) % 78),
      sp: 1.8 + (i % 4) * 0.6,
    });
  }
  root.add(emberInst);

  const dummy = new THREE.Object3D();
  return (dt, time) => {
    lavaMat.emissiveIntensity = 2.0 + Math.sin(time * 2.4) * 0.38;
    for (let i = 0; i < emberCount; i++) {
      const e = embers[i];
      e.y += e.sp * dt;
      if (e.y > 14) e.y = -2.2;
      dummy.position.set(e.x + Math.sin(time * 2 + i) * 0.6, e.y, e.z);
      dummy.rotation.set(time * 2, i, 0);
      dummy.updateMatrix();
      emberInst.setMatrixAt(i, dummy.matrix);
    }
    emberInst.instanceMatrix.needsUpdate = true;
  };
}

// ============================================================================
// LEVEL 6: OVERGROWN BOTANICAL BIODOME (Yosun Vadisi: Biyo-Kubbe)
// ============================================================================
function buildBiodomeBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const barkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c4332, roughness: 0.9, metalness: 0.02 }),
  );
  const leafDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1f6e4b, roughness: 0.78, metalness: 0.02 }),
  );
  const leafBrightMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3da368, roughness: 0.72, metalness: 0.02 }),
  );
  const mossStoneMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6f7f73, roughness: 0.88, metalness: 0.04 }),
  );
  const domeSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x45605c, roughness: 0.45, metalness: 0.55 }),
  );
  const domeGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      transparent: true,
      opacity: 0.12,
      roughness: 0.15,
      metalness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const bioGlowMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x10b981, emissiveIntensity: 2.3 }),
  );

  // Lush moss ground apron
  const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 260)), leafDarkMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.06, -30);
  root.add(apron);

  // Giant Geodesic Conservatory Glass-and-Steel Dome Arches overhead!
  const archGeo = track(new THREE.TorusGeometry(20.5, 0.55, 8, 28, Math.PI));
  for (const az of [22, 4, -14, -32, -52, -74]) {
    const parent = az > -40 ? root : farDecor;
    const rib = new THREE.Mesh(archGeo, domeSteelMat);
    rib.position.set(0, -0.5, az);
    parent.add(rib);
  }
  // Longitudinal dome purlins & translucent glass canopy vault
  const vault = new THREE.Mesh(
    track(new THREE.CylinderGeometry(20.4, 20.4, 136, 16, 1, true, -Math.PI * 0.5, Math.PI)),
    domeGlassMat,
  );
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.position.set(0, -0.4, -26);
  farDecor.add(vault);

  // Flanking botanical hedge planters & glowing bioluminescent mushrooms
  const shroomCapGeo = track(new THREE.ConeGeometry(0.65, 0.42, 10));
  for (let z = 28; z >= -46; z -= 9) {
    for (const side of [-1, 1]) {
      const bush = new THREE.Mesh(track(new THREE.DodecahedronGeometry(2.6, 1)), leafDarkMat);
      bush.position.set(side * 15.2, 1.5, z);
      bush.scale.set(1.2, 1.1, 1.6);
      root.add(bush);

      const cap = new THREE.Mesh(shroomCapGeo, bioGlowMat);
      cap.position.set(side * 12.6, 0.95, z + 2.2);
      root.add(cap);
    }
  }

  // Exact 1:1 Cover Colliders (Giant Trees + Ancient Mossy Stone Ruins)
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 2.2, d + 2.2, shadowTex, track, 0.6);

    if (c.id.startsWith('tree_trunk')) {
      const r = Math.min(w, d) * 0.46;
      const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.72, r * 1.08, 7.6, 9)), barkMat);
      trunk.position.y = 3.8;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      g.add(trunk);

      // Multi-tiered lush emerald foliage canopy high above player sightline
      const can1 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(3.4, 1)), leafDarkMat);
      can1.position.set(0, 8.2, 0);
      can1.scale.set(1.25, 0.78, 1.25);
      can1.castShadow = true;
      g.add(can1);
      const can2 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(2.5, 1)), leafBrightMat);
      can2.position.set(0.7, 9.6, -0.5);
      g.add(can2);

      // Bioluminescent root mushrooms at base
      const glow = new THREE.Mesh(shroomCapGeo, bioGlowMat);
      glow.position.set(r * 0.95, 0.55, 0.4);
      g.add(glow);
    } else {
      // Mossy Stone Ruin Wall with carved top lintel
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mossStoneMat);
      wall.position.y = h * 0.5;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
      const mossCap = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.16, 0.35, d + 0.16)), leafBrightMat);
      mossCap.position.y = h + 0.1;
      g.add(mossCap);
    }

    root.add(g);
  }

  return (_dt, time) => {
    bioGlowMat.emissiveIntensity = 1.9 + Math.sin(time * 2.2) * 0.45;
  };
}

// ============================================================================
// LEVEL 7: HIGH-ALTITUDE CLOUD SKY-BRIDGE (Güneş Kulesi: Bulut Köprüsü)
// ============================================================================
function buildSkybridgeBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const pearlMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeef4fa, roughness: 0.32, metalness: 0.25 }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.72 }),
  );
  const glassRailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.3,
    }),
  );
  const cyanGlowMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 2.3 }),
  );

  // Under-deck bridge hull thickness & sleek gold-trimmed glass side balustrades
  const underDeck = new THREE.Mesh(track(new THREE.BoxGeometry(23.5, 1.8, 150)), pearlMat);
  underDeck.position.set(0, -0.95, -24);
  root.add(underDeck);

  for (const side of [-1, 1]) {
    const goldEdge = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.4, 150)), goldMat);
    goldEdge.position.set(side * 11.4, 0.18, -24);
    root.add(goldEdge);
    const glassWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.15, 150)), glassRailMat);
    glassWall.position.set(side * 11.4, 0.85, -24);
    root.add(glassWall);
  }

  // Soaring White-and-Gold Suspension Pylon Arches & Solar Collector Wings
  for (const pz of [14, -14, -44, -76]) {
    const parent = pz > -38 ? root : farDecor;
    const arch = new THREE.Mesh(track(new THREE.TorusGeometry(13.8, 0.65, 10, 28, Math.PI)), pearlMat);
    arch.position.set(0, 0, pz);
    parent.add(arch);
    const goldAccent = new THREE.Mesh(track(new THREE.TorusGeometry(14.3, 0.22, 8, 28, Math.PI)), goldMat);
    goldAccent.position.set(0, 0, pz);
    parent.add(goldAccent);

    // Floating solar wing panels on left & right flanks
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(
        track(new THREE.BoxGeometry(7.5, 0.22, 3.2)),
        track(new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.2, metalness: 0.7 })),
      );
      wing.position.set(side * 17.5, 2.2, pz);
      wing.rotation.z = side * 0.22;
      parent.add(wing);
    }
  }

  // Monumental Solar Spire Gate on far horizon
  const spireLeft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 2.8, 48, 8)), pearlMat);
  spireLeft.position.set(-16, 20, -108);
  farDecor.add(spireLeft);
  const spireRight = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 2.8, 48, 8)), pearlMat);
  spireRight.position.set(16, 20, -108);
  farDecor.add(spireRight);
  const sunRing = new THREE.Mesh(track(new THREE.TorusGeometry(12, 0.75, 12, 36)), goldMat);
  sunRing.position.set(0, 26, -108);
  farDecor.add(sunRing);

  // Expansive Animated Sea of Fluffy Sunlit White Clouds below the bridge!
  const cloudCount = 64;
  const cloudGeo = track(new THREE.SphereGeometry(1, 12, 8));
  const cloudMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.92, metalness: 0 }),
  );
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  const clouds: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; sp: number }> = [];
  for (let i = 0; i < cloudCount; i++) {
    clouds.push({
      x: ((i * 29.3) % 190) - 95,
      y: -6.5 - (i % 5) * 2.2,
      z: 36 - ((i * 19.7) % 165),
      sx: 7 + (i % 4) * 4.5,
      sy: 2.2 + (i % 3) * 1.1,
      sz: 6 + (i % 5) * 3.5,
      sp: 1.4 + (i % 4) * 0.5,
    });
  }
  root.add(cloudInst);

  // Exact 1:1 Sleek Pearl & Gold Solar Shield Cover Barriers
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.2, d + 1.2, shadowTex, track, 0.45);

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d * 0.85)), pearlMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const topBar = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.14, 0.22, d * 0.9)), goldMat);
    topBar.position.y = h;
    g.add(topBar);
    const led = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.72, 0.16, d * 0.92)), cyanGlowMat);
    led.position.y = h * 0.55;
    g.add(led);

    root.add(g);
  }

  const dummy = new THREE.Object3D();
  return (dt, time) => {
    sunRing.rotation.z = time * 0.16;
    for (let i = 0; i < cloudCount; i++) {
      const cl = clouds[i];
      cl.x += cl.sp * dt;
      if (cl.x > 100) cl.x = -100;
      dummy.position.set(cl.x, cl.y, cl.z);
      dummy.scale.set(cl.sx, cl.sy, cl.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(i, dummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
  };
}

// ============================================================================
// LEVEL 8: SUBTERRANEAN ABANDONED METRO TUNNEL (Yeraltı Metrosu: Hat 12)
// ============================================================================
function buildMetroBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const tunnelConcreteMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.86, metalness: 0.1 }),
  );
  const darkRibMat = track(
    new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.62, metalness: 0.42 }),
  );
  const trainSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.36, metalness: 0.62 }),
  );
  const orangeStripeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xea6a1f, roughness: 0.44, metalness: 0.22 }),
  );
  const warmLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffe4b5, emissive: 0xffa83e, emissiveIntensity: 2.3 }),
  );
  const cyanSignMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7ef6ff, emissive: 0x06b6d4, emissiveIntensity: 2.0 }),
  );

  // Enclosed Arched Concrete Vaulted Subway Tunnel Shell (high clearance Y=13.5 so camera never clips!)
  const vault = new THREE.Mesh(
    track(new THREE.CylinderGeometry(13.6, 13.6, 152, 18, 1, true, 0, Math.PI)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x2d3442,
        roughness: 0.9,
        metalness: 0.1,
        side: THREE.BackSide,
      }),
    ),
  );
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.position.set(0, 1.5, -24);
  root.add(vault);

  // Raised Subway Side Station Platforms
  for (const side of [-1, 1]) {
    const plat = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.95, 150)), tunnelConcreteMat);
    plat.position.set(side * 11.7, 0.45, -24);
    plat.receiveShadow = true;
    root.add(plat);

    const yellowLine = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.06, 150)), orangeStripeMat);
    yellowLine.position.set(side * 10.15, 0.95, -24);
    root.add(yellowLine);
  }

  // Heavy Vaulted Tunnel Support Ribs & Overhead Fluorescent Strip Lights
  const ribGeo = track(new THREE.TorusGeometry(13.1, 0.52, 8, 22, Math.PI));
  const ceilingLights: THREE.MeshStandardMaterial[] = [];
  for (let z = 28; z >= -80; z -= 10) {
    const parent = z > -46 ? root : farDecor;
    const rib = new THREE.Mesh(ribGeo, darkRibMat);
    rib.position.set(0, 1.4, z);
    parent.add(rib);

    const lMat = z === -12 ? track(warmLightMat.clone()) : warmLightMat;
    if (z === -12) ceilingLights.push(lMat);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.2, 0.45)), lMat);
    bar.position.set(0, 13.7, z);
    parent.add(bar);

    // Side platform glowing station marker
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.55, 2.2)), cyanSignMat);
      sign.position.set(side * 11.4, 3.6, z);
      parent.add(sign);
    }
  }

  // Exact 1:1 Derailed Futuristic Subway Cars & Tunnel Columns
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.4, d + 1.4, shadowTex, track, 0.72);

    if (c.id.startsWith('metro_car')) {
      // Composite Futuristic Subway Train Car
      const bogie = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.76, 0.65, d * 0.9)), darkRibMat);
      bogie.position.y = 0.35;
      g.add(bogie);
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.94, h - 0.65, d * 0.96)), trainSteelMat);
      hull.position.y = 0.65 + (h - 0.65) * 0.5;
      hull.castShadow = true;
      hull.receiveShadow = true;
      g.add(hull);
      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.98, 0.36, d * 0.97)), orangeStripeMat);
      stripe.position.y = 1.45;
      g.add(stripe);
      // Glowing cabin windows along car sides
      for (let wz = -d * 0.34; wz <= d * 0.34; wz += d * 0.22) {
        const win = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.99, 0.72, 1.35)), warmLightMat);
        win.position.set(0, 2.25, wz);
        g.add(win);
      }
      // Roof AC pods
      for (const rz of [-d * 0.22, d * 0.22]) {
        const ac = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.55, 0.34, 2.1)), darkRibMat);
        ac.position.set(0, h + 0.14, rz);
        g.add(ac);
      }
    } else if (c.id === 'metro_pillar_c') {
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(w, 13.8, d)), tunnelConcreteMat);
      col.position.y = 6.9;
      col.castShadow = true;
      g.add(col);
      const band = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.1, 0.45, d + 0.1)), orangeStripeMat);
      band.position.y = 1.8;
      g.add(band);
    } else {
      const crate = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), darkRibMat);
      crate.position.y = h * 0.5;
      crate.castShadow = true;
      g.add(crate);
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.08, 0.24, d + 0.08)), orangeStripeMat);
      trim.position.y = h * 0.75;
      g.add(trim);
    }

    root.add(g);
  }

  return (_dt, time) => {
    for (const m of ceilingLights) {
      const flicker = Math.sin(time * 27) > 0.85 ? 0.6 : 2.3;
      m.emissiveIntensity = flicker;
    }
  };
}

// ============================================================================
// LEVEL 9: GOLDEN SAND SOLAR TEMPLE PLAZA (Altın Kum Tapınağı)
// ============================================================================
function buildDesertBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const sandMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdfb470, roughness: 0.9, metalness: 0.02 }),
  );
  const stoneMat = track(
    new THREE.MeshStandardMaterial({ color: 0xc99c5e, roughness: 0.82, metalness: 0.06 }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf0be42, roughness: 0.28, metalness: 0.78 }),
  );
  const turquoiseMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x14b8a6, emissiveIntensity: 2.2 }),
  );

  // Endless Golden Desert Dunes flanking the sandstone temple causeway
  const desertFloor = new THREE.Mesh(track(new THREE.PlaneGeometry(320, 320)), sandMat);
  desertFloor.rotation.x = -Math.PI / 2;
  desertFloor.position.set(0, -0.08, -35);
  root.add(desertFloor);

  const duneGeo = track(new THREE.SphereGeometry(1, 14, 10));
  for (let i = 0; i < 16; i++) {
    const z = 36 - i * 13;
    for (const side of [-1, 1]) {
      const dune = new THREE.Mesh(duneGeo, sandMat);
      dune.position.set(side * (26 + (i % 3) * 8), -1.8, z);
      dune.scale.set(14 + (i % 3) * 4, 4.5 + (i % 4) * 1.4, 14);
      (i < 8 ? root : farDecor).add(dune);
    }
  }

  // Carved Temple Side Low Walls & Braziers
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 1.35, 144)), stoneMat);
    wall.position.set(side * 13.8, 0.68, -22);
    wall.receiveShadow = true;
    root.add(wall);
  }

  // Colossal Stepped Sandstone Pyramid Gate on Far Horizon
  const pyrGroup = new THREE.Group();
  pyrGroup.position.set(0, 0, -112);
  for (let tier = 0; tier < 5; tier++) {
    const size = 62 - tier * 10;
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(size, 6.2, size * 0.55)), stoneMat);
    step.position.y = tier * 6 + 3.1;
    pyrGroup.add(step);
  }
  const apex = new THREE.Mesh(track(new THREE.ConeGeometry(8, 10, 4)), goldMat);
  apex.position.y = 35;
  apex.rotation.y = Math.PI / 4;
  pyrGroup.add(apex);
  farDecor.add(pyrGroup);

  // Giant Counter-Rotating Floating Golden Solar Rings in the Sky above the Temple!
  const solarRings = new THREE.Group();
  solarRings.position.set(0, 26, -68);
  const r1 = new THREE.Mesh(track(new THREE.TorusGeometry(15, 0.55, 10, 40)), goldMat);
  const r2 = new THREE.Mesh(track(new THREE.TorusGeometry(11.5, 0.42, 10, 36)), goldMat);
  const r3 = new THREE.Mesh(track(new THREE.TorusGeometry(8, 0.28, 8, 32)), turquoiseMat);
  solarRings.add(r1, r2, r3);
  farDecor.add(solarRings);

  // Exact 1:1 Sandstone & Gold Obelisks
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.5, d + 1.5, shadowTex, track, 0.58);

    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.8, d)), stoneMat);
    plinth.position.y = 0.4;
    plinth.castShadow = true;
    g.add(plinth);
    const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(w * 0.32, w * 0.48, h - 1.8, 4)), stoneMat);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.y = 0.8 + (h - 1.8) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    const tip = new THREE.Mesh(track(new THREE.ConeGeometry(w * 0.34, 1.3, 4)), goldMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = h - 0.35;
    g.add(tip);
    const runeBand = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.72, 0.28, d * 0.72)), turquoiseMat);
    runeBand.position.y = 2.6;
    g.add(runeBand);

    root.add(g);
  }

  return (_dt, time) => {
    r1.rotation.z = time * 0.18;
    r1.rotation.x = Math.sin(time * 0.3) * 0.25;
    r2.rotation.y = time * 0.28;
    r2.rotation.x = Math.PI / 3;
    r3.rotation.z = -time * 0.42;
  };
}

// ============================================================================
// LEVEL 10: ORBITAL STARSHIP CARRIER DECK (Yörünge Hangarı)
// ============================================================================
function buildOrbitalBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const hullDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 }),
  );
  const hullWhiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.32 }),
  );
  const accentBlueMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.38, metalness: 0.35 }),
  );
  const cyanGlowMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 2.5 }),
  );
  const fieldMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  // Carrier Flight Deck Bulkhead Side Walls & Overhead Structural Hangar Bay Frames
  for (const side of [-1, 1]) {
    const bulkhead = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 13.5, 115)), hullDarkMat);
    bulkhead.position.set(side * 14.5, 6.2, -16);
    root.add(bulkhead);

    // Glowing blue runway guide strips along flight deck floor
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.08, 132)), cyanGlowMat);
    strip.position.set(side * 12.2, 0.05, -22);
    root.add(strip);
  }

  for (const bz of [20, 2, -16, -34]) {
    const frameTop = new THREE.Mesh(track(new THREE.BoxGeometry(31, 1.5, 2.2)), hullDarkMat);
    frameTop.position.set(0, 13.8, bz);
    root.add(frameTop);
  }

  // Translucent Blue Atmospheric Containment Forcefield at the Open Hangar Lip!
  const forcefield = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 14)), fieldMat);
  forcefield.position.set(0, 6.8, -48);
  root.add(forcefield);

  // COLOSSAL GLOWING RINGED GAS GIANT PLANET LOOMING DEAD-AHEAD IN DEEP SPACE!
  const planetGroup = new THREE.Group();
  planetGroup.position.set(14, 18, -145);
  const gasGiant = new THREE.Mesh(
    track(new THREE.SphereGeometry(38, 32, 24)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x2a66b8,
        emissive: 0x0c244f,
        emissiveIntensity: 0.85,
        roughness: 0.65,
        fog: false,
      }),
    ),
  );
  planetGroup.add(gasGiant);
  const planetGlow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(110, 110)),
    track(
      new THREE.MeshBasicMaterial({
        map: track(createHorizonGlowTexture('rgba(96, 165, 250, 0.5)', 'rgba(56, 189, 248, 0.16)')),
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  planetGlow.position.z = -12;
  planetGroup.add(planetGlow);
  const planetRing = new THREE.Mesh(
    track(new THREE.RingGeometry(48, 68, 56)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        fog: false,
      }),
    ),
  );
  planetRing.rotation.set(1.22, 0.25, -0.28);
  planetGroup.add(planetRing);
  farDecor.add(planetGroup);

  // Exact 1:1 Parked Starfighter Shuttles & Deck Blast Shields
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.6, d + 1.6, shadowTex, track, 0.72);

    if (c.id.startsWith('shuttle')) {
      // Composite Sleek Sci-Fi Delta-Wing Starfighter Shuttle
      const fuselage = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.48, 1.35, d * 0.92)), hullWhiteMat);
      fuselage.position.y = 1.2;
      fuselage.castShadow = true;
      fuselage.receiveShadow = true;
      g.add(fuselage);

      const wings = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.98, 0.28, d * 0.56)), hullWhiteMat);
      wings.position.set(0, 0.95, d * 0.1);
      wings.castShadow = true;
      g.add(wings);

      const wingStripe = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.92, 0.32, 0.7)), accentBlueMat);
      wingStripe.position.set(0, 0.96, d * 0.12);
      g.add(wingStripe);

      const canopy = new THREE.Mesh(
        track(new THREE.BoxGeometry(w * 0.34, 0.62, d * 0.36)),
        track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 })),
      );
      canopy.position.set(0, 1.98, -d * 0.14);
      g.add(canopy);

      // Twin glowing cyan ion thrusters
      for (const tx of [-0.65, 0.65]) {
        const thruster = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.38, 0.5, 12)), cyanGlowMat);
        thruster.rotation.x = Math.PI / 2;
        thruster.position.set(tx, 1.15, d * 0.46);
        g.add(thruster);
      }
      // Landing struts
      for (const sx of [-w * 0.26, w * 0.26]) {
        const strut = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.75, 0.24)), hullDarkMat);
        strut.position.set(sx, 0.38, 0);
        g.add(strut);
      }
    } else {
      // Deck Blast Deflector / Orbital Fuel Pod
      const shield = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), hullDarkMat);
      shield.position.y = h * 0.5;
      shield.castShadow = true;
      g.add(shield);
      const glow = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.7, 0.2, d + 0.08)), cyanGlowMat);
      glow.position.y = h * 0.7;
      g.add(glow);
    }

    root.add(g);
  }

  return (_dt, time) => {
    planetGroup.rotation.y = time * 0.02;
    fieldMat.opacity = 0.09 + Math.sin(time * 3.0) * 0.035;
  };
}

// ============================================================================
// LEVEL 11: ALIEN CRYSTALLINE RIFT (Kristal Yarık · Final)
// ============================================================================
function buildCrystalBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecor: THREE.Group,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const obsidianMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a1329, roughness: 0.34, metalness: 0.55 }),
  );
  const violetCrysMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc084fc,
      emissive: 0x7e22ce,
      emissiveIntensity: 1.45,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 1.0,
    }),
  );
  const cyanCrysMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      emissive: 0x0891b2,
      emissiveIntensity: 1.55,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 1.0,
    }),
  );

  // Abyssal dark floor beyond the obsidian causeway
  const abyss = new THREE.Mesh(
    track(new THREE.PlaneGeometry(260, 280)),
    track(new THREE.MeshBasicMaterial({ color: 0x0b0618 })),
  );
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.set(0, -4.5, -35);
  root.add(abyss);

  // Towering Luminous Amethyst & Cyan Crystal Spires lining both sides of the rift
  const spireGeo = track(new THREE.ConeGeometry(1, 1, 5));
  for (let i = 0; i < 16; i++) {
    const z = 32 - i * 10.5;
    for (const side of [-1, 1]) {
      const h = 9 + ((i * 5 + (side > 0 ? 2 : 0)) % 12);
      const isCyan = (i + (side > 0 ? 1 : 0)) % 3 === 0;
      const crystal = new THREE.Mesh(spireGeo, isCyan ? cyanCrysMat : violetCrysMat);
      crystal.position.set(side * (15.2 + (i % 3) * 1.8), h * 0.42, z);
      crystal.scale.set(2.2 + (i % 2) * 0.9, h, 2.2 + (i % 2) * 0.9);
      crystal.rotation.z = side * -0.22;
      crystal.rotation.y = i * 0.8;
      (i < 9 ? root : farDecor).add(crystal);

      const baseRock = new THREE.Mesh(track(new THREE.DodecahedronGeometry(3.2, 0)), obsidianMat);
      baseRock.position.set(side * 15.8, 0.8, z);
      (i < 9 ? root : farDecor).add(baseRock);
    }
  }

  // Dramatic Crystalline Rift Portal Arch on Far Horizon
  const riftPortal = new THREE.Mesh(track(new THREE.TorusGeometry(19, 1.1, 6, 6)), violetCrysMat);
  riftPortal.position.set(0, 15, -96);
  farDecor.add(riftPortal);
  const innerPortal = new THREE.Mesh(track(new THREE.TorusGeometry(14.5, 0.55, 6, 6)), cyanCrysMat);
  innerPortal.position.set(0, 15, -94);
  farDecor.add(innerPortal);

  // Floating Hovering Obsidian Monolith Shards animated in mid-air!
  const floatShards: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }> = [];
  const shardGeo = track(new THREE.OctahedronGeometry(1.4, 0));
  for (let i = 0; i < 12; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const m = new THREE.Mesh(shardGeo, i % 3 === 0 ? cyanCrysMat : obsidianMat);
    const baseY = 7.5 + (i % 4) * 2.5;
    m.position.set(side * (11.5 + (i % 3) * 4), baseY, 18 - i * 8);
    m.scale.set(0.85, 2.1, 0.85);
    root.add(m);
    floatShards.push({ mesh: m, baseY, phase: i * 1.3, speed: 0.9 + (i % 3) * 0.35 });
  }

  // Exact 1:1 Glowing Crystal Clusters & Etched Obsidian Monolith Cover
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.4, d + 1.4, shadowTex, track, 0.65);

    if (c.id.startsWith('crys_cluster')) {
      const rock = new THREE.Mesh(track(new THREE.DodecahedronGeometry(w * 0.44, 0)), obsidianMat);
      rock.position.y = 0.6;
      rock.scale.y = 0.6;
      g.add(rock);

      const mainCrys = new THREE.Mesh(spireGeo, violetCrysMat);
      mainCrys.scale.set(w * 0.28, h * 1.05, d * 0.28);
      mainCrys.position.set(0, h * 0.5, 0);
      mainCrys.castShadow = true;
      g.add(mainCrys);

      for (const [ox, oz, rz, sc] of [
        [-w * 0.26, 0.2, 0.28, 0.72],
        [w * 0.26, -0.2, -0.26, 0.66],
      ] as const) {
        const sub = new THREE.Mesh(spireGeo, cyanCrysMat);
        sub.scale.set(w * 0.18, h * sc, d * 0.18);
        sub.position.set(ox, h * sc * 0.45, oz);
        sub.rotation.z = rz;
        g.add(sub);
      }
    } else {
      // Etched Central Obsidian Monolith
      const slab = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), obsidianMat);
      slab.position.y = h * 0.5;
      slab.castShadow = true;
      slab.receiveShadow = true;
      g.add(slab);
      const rune = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.55, 0.32, d + 0.08)), cyanCrysMat);
      rune.position.y = h * 0.65;
      g.add(rune);
    }

    root.add(g);
  }

  return (_dt, time) => {
    riftPortal.rotation.z = time * 0.12;
    innerPortal.rotation.z = -time * 0.22;
    for (const s of floatShards) {
      s.mesh.position.y = s.baseY + Math.sin(time * s.speed + s.phase) * 0.9;
      s.mesh.rotation.y = time * 0.5 + s.phase;
    }
  };
}

// =========================================================================
// BIOME 12: MASSIVE LABYRINTH FORTRESS (Büyük Labirent: Omega — 92x116m)
// =========================================================================
function buildLabyrinthBiome(
  level: LevelConfig,
  root: THREE.Group,
  farDecorGroup: THREE.Group,
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
  track: TrackFn,
): (dt: number, time: number) => void {
  const { minX, maxX, minZ, maxZ } = level.arena;
  const centerZ = (minZ + maxZ) * 0.5;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  // Shared high-efficiency PBR armor plating texture for maze walls & bunkers
  const wallPBR = track(createArmorPanelPBR(maxAnisotropy, '#2f3f54', 0.25));
  const mazeWallMat = track(
    new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      roughnessMap: wallPBR.roughnessMap,
      normalMap: wallPBR.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.58,
      metalness: 0.34,
      envMapIntensity: 1.15,
    }),
  );
  const bunkerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.48,
      metalness: 0.44,
      envMapIntensity: 1.2,
    }),
  );
  const trimSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.58,
    }),
  );
  const cyanStripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );
  const amberBeaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.5,
      roughness: 0.18,
    }),
  );

  // Outer Fortress Perimeter Walls enclosing the 92x116m Labyrinth
  const perimH = 7.4;
  const perimT = 2.4;
  const northWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(width + 8, perimH, perimT)),
    trimSteelMat,
  );
  northWall.position.set(0, perimH * 0.5, minZ - perimT * 0.5 - 1.2);
  northWall.receiveShadow = true;
  root.add(northWall);

  const southWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(width + 8, perimH, perimT)),
    trimSteelMat,
  );
  southWall.position.set(0, perimH * 0.5, maxZ + perimT * 0.5 + 1.2);
  southWall.receiveShadow = true;
  root.add(southWall);

  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(
      track(new THREE.BoxGeometry(perimT, perimH, depth + 8)),
      trimSteelMat,
    );
    sideWall.position.set(side * (maxX + perimT * 0.5 + 1.2), perimH * 0.5, centerZ);
    sideWall.receiveShadow = true;
    root.add(sideWall);

    // Horizon guide glow strip along upper perimeter
    const guideStrip = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.28, 0.35, depth + 4)),
      cyanStripMat,
    );
    guideStrip.position.set(side * (maxX + 1.05), 5.6, centerZ);
    root.add(guideStrip);
  }

  // 4 Corner Citadel Watchtowers with Rotating Amber Beacons
  const beaconSpinners: THREE.Group[] = [];
  const towerGeo = track(new THREE.BoxGeometry(6.8, 19, 6.8));
  const towerCapGeo = track(new THREE.BoxGeometry(7.8, 1.4, 7.8));
  const beaconBarGeo = track(new THREE.BoxGeometry(3.2, 0.45, 0.65));

  for (const [tx, tz] of [
    [minX - 2.5, minZ - 2.5],
    [maxX + 2.5, minZ - 2.5],
    [minX - 2.5, maxZ + 2.5],
    [maxX + 2.5, maxZ + 2.5],
  ] as const) {
    const tower = new THREE.Mesh(towerGeo, trimSteelMat);
    tower.position.set(tx, 9.5, tz);
    farDecorGroup.add(tower);

    const cap = new THREE.Mesh(towerCapGeo, bunkerMat);
    cap.position.set(tx, 19.4, tz);
    farDecorGroup.add(cap);

    const spinner = new THREE.Group();
    spinner.position.set(tx, 20.6, tz);
    const bar = new THREE.Mesh(beaconBarGeo, amberBeaconMat);
    spinner.add(bar);
    farDecorGroup.add(spinner);
    beaconSpinners.push(spinner);
  }

  // Distant Citadel Monoliths around the Labyrinth horizon for epic scale
  const skylineGeo = track(new THREE.BoxGeometry(12, 34, 10));
  for (let i = -3; i <= 3; i++) {
    const mono = new THREE.Mesh(skylineGeo, trimSteelMat);
    mono.position.set(i * 22, 16, minZ - 26 - Math.abs(i) * 4);
    mono.scale.set(1, 0.75 + (Math.abs(i * 17) % 5) * 0.14, 1);
    farDecorGroup.add(mono);
  }

  // Central Citadel Overhead Archway Framing the Crossroads (z = -18)
  const archSpan = new THREE.Mesh(track(new THREE.BoxGeometry(36, 1.4, 2.2)), trimSteelMat);
  archSpan.position.set(0, 12.2, -18);
  root.add(archSpan);
  const archGlow = new THREE.Mesh(track(new THREE.BoxGeometry(32, 0.28, 2.4)), cyanStripMat);
  archGlow.position.set(0, 11.4, -18);
  root.add(archGlow);
  for (const px of [-17.2, 17.2]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 12.6, 2.4)), bunkerMat);
    pillar.position.set(px, 6.3, -18);
    root.add(pillar);
  }

  // Exact 1:1 PBR Labyrinth Walls & Tactical Bunkers from level.colliders
  for (const c of level.colliders) {
    const { cx, cz, w, d, h } = aabbMetrics(c);
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    addGroundShadow(g, w + 1.2, d + 1.2, shadowTex, track, 0.52);

    const isTallWall = h >= 3.2;
    const isVaultWall = c.id.includes('vault') || c.id.includes('citadel');

    const body = new THREE.Mesh(
      track(new THREE.BoxGeometry(w, h, d)),
      isTallWall ? mazeWallMat : bunkerMat,
    );
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Beveled reinforced top cap for crisp silhouette readability
    const topCap = new THREE.Mesh(
      track(new THREE.BoxGeometry(w + 0.22, 0.24, d + 0.22)),
      trimSteelMat,
    );
    topCap.position.y = h + 0.11;
    g.add(topCap);

    // Tactical navigation light strip (Amber on Loot Vault / Citadel walls, Cyan on corridors)
    const stripMat = isVaultWall ? amberBeaconMat : cyanStripMat;
    if (w >= d) {
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(Math.max(1.2, w - 1.2), 0.14, d + 0.08)),
        stripMat,
      );
      strip.position.y = isTallWall ? h - 0.55 : h * 0.72;
      g.add(strip);
    } else {
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(w + 0.08, 0.14, Math.max(1.2, d - 1.2))),
        stripMat,
      );
      strip.position.y = isTallWall ? h - 0.55 : h * 0.72;
      g.add(strip);
    }

    root.add(g);
  }

  return (_dt, time) => {
    for (let i = 0; i < beaconSpinners.length; i++) {
      beaconSpinners[i].rotation.y = time * 1.15 + i * 0.8;
    }
  };
}

