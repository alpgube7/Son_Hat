import * as THREE from 'three';
import { MISSION_CONFIG } from '../config';
import {
  createArmorMicroNormalMap,
  createHorizonGlowTexture,
  createRelayRingTexture,
} from '../textures';
import {
  type WeaponLoadout,
  getBulletEffect,
  getShieldStyle,
  getWeaponSkin,
} from '../customization';
import type { LevelConfig } from '../types';
import {
  type GearTier,
  type LootCategory,
  WEAPON_DEFS,
  type WeaponArchetypeId,
} from '../inventory';

type TrackFn = <T extends { dispose: () => void }>(item: T) => T;

interface SharedCharacterAssets {
  armorNormalMap: THREE.CanvasTexture;
  walker: {
    shadowGeo: THREE.PlaneGeometry;
    torsoGeo: THREE.BoxGeometry;
    breastPlateGeo: THREE.BoxGeometry;
    headHousingGeo: THREE.BoxGeometry;
    headTopCapGeo: THREE.BoxGeometry;
    visorBezelGeo: THREE.BoxGeometry;
    visorGlowGeo: THREE.BoxGeometry;
    earGeo: THREE.CylinderGeometry;
    shoulderGeo: THREE.SphereGeometry;
    upperArmGeo: THREE.CylinderGeometry;
    gauntletGeo: THREE.BoxGeometry;
    handGeo: THREE.BoxGeometry;
    upperLegGeo: THREE.CylinderGeometry;
    kneeGeo: THREE.BoxGeometry;
    shinGeo: THREE.BoxGeometry;
    footGeo: THREE.BoxGeometry;
    toeCapGeo: THREE.BoxGeometry;
    shadowMat: THREE.MeshBasicMaterial;
    gunmetalMat: THREE.MeshStandardMaterial;
    darkJointMat: THREE.MeshStandardMaterial;
    sandPlateMat: THREE.MeshStandardMaterial;
  };
  scout: {
    shadowGeo: THREE.PlaneGeometry;
    hullGeo: THREE.SphereGeometry;
    centerBandGeo: THREE.TorusGeometry;
    bezelGeo: THREE.CylinderGeometry;
    eyeLensGeo: THREE.SphereGeometry;
    wingGeo: THREE.ExtrudeGeometry;
    telegraphGeo: THREE.RingGeometry;
    shadowMat: THREE.MeshBasicMaterial;
    shellSandMat: THREE.MeshStandardMaterial;
    bandDarkMat: THREE.MeshStandardMaterial;
  };
}

const sharedCharacterCache = new WeakMap<THREE.Texture, SharedCharacterAssets>();

function getSharedCharacterAssets(
  shadowTex: THREE.Texture,
  track: TrackFn,
): SharedCharacterAssets {
  const existing = sharedCharacterCache.get(shadowTex);
  if (existing) return existing;

  const armorNormalMap = track(createArmorMicroNormalMap(4));
  const armorScale = new THREE.Vector2(0.42, 0.42);

  // Shared Walker geometries & static PBR materials (reused across all spawns — zero VRAM leak!)
  const wShadowGeo = track(new THREE.PlaneGeometry(1.45, 1.45)).rotateX(-Math.PI / 2);
  const wShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    }),
  );
  const wGunmetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3e4654,
      roughness: 0.44,
      metalness: 0.48,
      normalMap: armorNormalMap,
      normalScale: armorScale,
      envMapIntensity: 1.25,
    }),
  );
  const wDarkJointMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262c36,
      roughness: 0.68,
      metalness: 0.36,
      envMapIntensity: 1.1,
    }),
  );
  const wSandPlateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcfba9e,
      roughness: 0.46,
      metalness: 0.18,
      normalMap: armorNormalMap,
      normalScale: armorScale,
      envMapIntensity: 1.2,
    }),
  );

  // Shared Scout geometries & static PBR materials
  const sShadowGeo = track(new THREE.PlaneGeometry(1.35, 1.35)).rotateX(-Math.PI / 2);
  const sShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.38,
    }),
  );
  const sShellSandMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd1bda0,
      roughness: 0.34,
      metalness: 0.2,
      normalMap: armorNormalMap,
      normalScale: armorScale,
      envMapIntensity: 1.3,
    }),
  );
  const sBandDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x353e4c,
      roughness: 0.42,
      metalness: 0.56,
      normalMap: armorNormalMap,
      normalScale: armorScale,
      envMapIntensity: 1.3,
    }),
  );

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -0.09);
  wingShape.lineTo(0.58, -0.04);
  wingShape.lineTo(0.58, 0.04);
  wingShape.lineTo(0, 0.11);
  wingShape.closePath();
  const wingGeo = track(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    }),
  );
  wingGeo.center();

  const assets: SharedCharacterAssets = {
    armorNormalMap,
    walker: {
      shadowGeo: wShadowGeo,
      torsoGeo: track(new THREE.BoxGeometry(0.56, 0.46, 0.42)),
      breastPlateGeo: track(new THREE.BoxGeometry(0.46, 0.3, 0.46)),
      headHousingGeo: track(new THREE.BoxGeometry(0.76, 0.48, 0.52)),
      headTopCapGeo: track(new THREE.BoxGeometry(0.68, 0.1, 0.46)),
      visorBezelGeo: track(new THREE.BoxGeometry(0.56, 0.24, 0.08)),
      visorGlowGeo: track(new THREE.BoxGeometry(0.42, 0.11, 0.06)),
      earGeo: track(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)),
      shoulderGeo: track(new THREE.SphereGeometry(0.13, 12, 10)),
      upperArmGeo: track(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 8)),
      gauntletGeo: track(new THREE.BoxGeometry(0.18, 0.26, 0.2)),
      handGeo: track(new THREE.BoxGeometry(0.14, 0.12, 0.15)),
      upperLegGeo: track(new THREE.CylinderGeometry(0.075, 0.07, 0.28, 8)),
      kneeGeo: track(new THREE.BoxGeometry(0.16, 0.14, 0.17)),
      shinGeo: track(new THREE.BoxGeometry(0.16, 0.24, 0.18)),
      footGeo: track(new THREE.BoxGeometry(0.24, 0.14, 0.32)),
      toeCapGeo: track(new THREE.BoxGeometry(0.2, 0.1, 0.14)),
      shadowMat: wShadowMat,
      gunmetalMat: wGunmetalMat,
      darkJointMat: wDarkJointMat,
      sandPlateMat: wSandPlateMat,
    },
    scout: {
      shadowGeo: sShadowGeo,
      hullGeo: track(new THREE.SphereGeometry(0.54, 20, 14)),
      centerBandGeo: track(new THREE.TorusGeometry(0.54, 0.075, 10, 22)),
      bezelGeo: track(new THREE.CylinderGeometry(0.28, 0.31, 0.18, 18)),
      eyeLensGeo: track(new THREE.SphereGeometry(0.21, 14, 10)),
      wingGeo,
      telegraphGeo: track(new THREE.RingGeometry(0.32, 0.58, 22)),
      shadowMat: sShadowMat,
      shellSandMat: sShellSandMat,
      bandDarkMat: sBandDarkMat,
    },
  };

  sharedCharacterCache.set(shadowTex, assets);
  return assets;
}

export interface PlayerRig {
  root: THREE.Group;
  hips: THREE.Group;
  upperBody: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponGroup: THREE.Group;
  stowedWeaponGroup: THREE.Group;
  carryAnchor: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Group;
  muzzleLight: THREE.PointLight;
  dashAura: THREE.Mesh;
  applyWeaponLoadout: (loadout: WeaponLoadout) => void;
  setWeaponArchetype: (weaponId: WeaponArchetypeId) => void;
  setSquadTint: (slotIndex: number) => void;
  updateAnimation: (params: {
    dt: number;
    time: number;
    moveSpeedRatio: number;
    strafeRatio: number;
    isDashing: boolean;
    isCarrying: boolean;
    fireRecoil: number;
    aimPitch: number;
    shieldActive: boolean;
    shieldRatio: number;
    shieldHitFlash: number;
  }) => void;
}

// EXACT concept sheet match: Image 4 & Image 5
// Cobalt-blue dome helmet with dark brim & ear-comms, cream sculpted chest/shoulder/forearm armor,
// charcoal tactical undersuit, navy cargo pants with thigh pockets, chunky boots,
// and iconic twin-cell vibrant orange backpack with glowing vertical cyan energy bars!
export function createPlayerRig(
  shadowTex: THREE.Texture,
  track: <T extends { dispose: () => void }>(item: T) => T,
): PlayerRig {
  const root = new THREE.Group();

  // Contact shadow directly under boots
  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.55, 1.55)).rotateX(-Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      }),
    ),
  );
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const { armorNormalMap } = getSharedCharacterAssets(shadowTex, track);
  const playerNormalScale = new THREE.Vector2(0.35, 0.35);

  // Calibrated PBR Materials matching Image 4 & 5
  const armorCreamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe3ded1,
      roughness: 0.38,
      metalness: 0.16,
      normalMap: armorNormalMap,
      normalScale: playerNormalScale,
      envMapIntensity: 1.25,
    }),
  );
  const undersuitMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2c323d, roughness: 0.78, metalness: 0.12 }),
  );
  const pantsNavyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2c3c55, roughness: 0.84, metalness: 0.08 }),
  );
  const bootMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b404a, roughness: 0.72, metalness: 0.18 }),
  );
  const helmetBlueMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2f65c4,
      roughness: 0.16,
      metalness: 0.14,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
    }),
  );
  const skinMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9a87c, roughness: 0.68, metalness: 0.02 }),
  );
  const packOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe87c24,
      roughness: 0.4,
      metalness: 0.18,
      normalMap: armorNormalMap,
      normalScale: playerNormalScale,
      envMapIntensity: 1.25,
    }),
  );
  const cyanGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7ef6ff,
      emissive: 0x20e2ff,
      emissiveIntensity: 2.3,
      roughness: 0.18,
    }),
  );
  const gunDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x323b4a,
      roughness: 0.34,
      metalness: 0.66,
      normalMap: armorNormalMap,
      normalScale: playerNormalScale,
      envMapIntensity: 1.3,
    }),
  );
  const gunShroudMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe3ded1,
      roughness: 0.34,
      metalness: 0.22,
      normalMap: armorNormalMap,
      normalScale: playerNormalScale,
      envMapIntensity: 1.25,
    }),
  );
  const gunAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe87c24,
      roughness: 0.38,
      metalness: 0.22,
      envMapIntensity: 1.2,
    }),
  );
  const gunCoilMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7ef6ff,
      emissive: 0x20e2ff,
      emissiveIntensity: 2.5,
      roughness: 0.16,
    }),
  );

  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  // Pelvis + Tactical Utility Belt with Pouches + Hip Cyan Cell (Image 4!)
  const pelvis = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.24, 0.31)), pantsNavyMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.51, 0.11, 0.35)), bootMat);
  belt.position.y = 0.07;
  hips.add(belt);

  for (const px of [-0.22, 0.22]) {
    const pouch = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.12, 0.12)), undersuitMat);
    pouch.position.set(px, 0.04, 0.15);
    hips.add(pouch);
  }

  // Right-hip orange/cyan energy cell holster (Image 4!)
  const holster = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.18, 0.12)), packOrangeMat);
  holster.position.set(0.28, -0.04, 0.02);
  hips.add(holster);
  const holsterGlow = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.11, 0.07)), cyanGlowMat);
  holsterGlow.position.set(0.32, -0.05, 0.02);
  hips.add(holsterGlow);

  // Articulated Navy Cargo Legs with Thigh Pockets & Chunky Combat Boots (Image 4)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.145, -0.07, 0);

    const thigh = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.105, 0.3, 6, 12)), pantsNavyMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    // Side cargo pocket on outer thigh
    const pocket = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.17, 0.15)), pantsNavyMat);
    pocket.position.set(side * 0.11, -0.26, 0.01);
    leg.add(pocket);

    // Lower leg trouser cuff
    const shin = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.092, 0.28, 6, 12)), pantsNavyMat);
    shin.position.y = -0.54;
    shin.castShadow = true;
    leg.add(shin);

    // Chunky tactical boot with collar & sole
    const bootCollar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.102, 0.16, 10)), bootMat);
    bootCollar.position.y = -0.7;
    bootCollar.castShadow = true;
    leg.add(bootCollar);

    const bootFoot = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.14, 0.3)), bootMat);
    bootFoot.position.set(0, -0.79, -0.04);
    bootFoot.castShadow = true;
    leg.add(bootFoot);

    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg);
  hips.add(rightLeg);

  // Upper Body
  const upperBody = new THREE.Group();
  upperBody.position.y = 0.11;
  hips.add(upperBody);

  // Sleek dark undersuit torso core
  const torsoCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.56, 0.3)), undersuitMat);
  torsoCore.position.y = 0.28;
  torsoCore.castShadow = true;
  upperBody.add(torsoCore);

  // Sculpted Cream Chest & Back Armored Vest (beveled carapace matching Image 4!)
  const vestMain = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.38, 0.36)), armorCreamMat);
  vestMain.position.y = 0.34;
  vestMain.castShadow = true;
  upperBody.add(vestMain);

  const abPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.18, 0.35)), armorCreamMat);
  abPlate.position.y = 0.14;
  upperBody.add(abPlate);

  // Shoulder harness straps
  for (const sx of [-0.18, 0.18]) {
    const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.16, 0.38)), bootMat);
    strap.position.set(sx, 0.52, 0);
    upperBody.add(strap);
  }

  const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.19, 0.11, 12)), bootMat);
  collar.position.y = 0.58;
  upperBody.add(collar);

  // ICONIC TWIN-CELL VIBRANT ORANGE BACKPACK with glowing vertical cyan energy bars (Image 4 & 5!)
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.34, 0.24);
  upperBody.add(backpack);

  const packPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.42, 0.1)), bootMat);
  packPlate.castShadow = true;
  backpack.add(packPlate);

  for (const px of [-0.105, 0.105]) {
    const pod = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.38, 0.16)), packOrangeMat);
    pod.position.set(px, 0, 0.08);
    pod.castShadow = true;
    backpack.add(pod);

    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.22, 0.03)), cyanGlowMat);
    bar.position.set(px, 0, 0.165);
    backpack.add(bar);
  }

  // Head with Cobalt-Blue Dome Helmet, Dark Brim Peak & Ear-Comm Pods (Image 4 & 5!)
  const head = new THREE.Group();
  head.position.y = 0.64;
  upperBody.add(head);

  // Face / jaw underneath helmet
  const face = new THREE.Mesh(track(new THREE.SphereGeometry(0.175, 14, 12)), skinMat);
  face.position.set(0, 0.15, -0.03);
  head.add(face);

  // Smooth cobalt-blue helmet dome
  const helmetDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.245, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.66)),
    helmetBlueMat,
  );
  helmetDome.position.set(0, 0.22, 0.01);
  helmetDome.scale.set(1.0, 0.98, 1.06);
  helmetDome.castShadow = true;
  head.add(helmetDome);

  // Back-of-head dark helmet collar shell (clean read from behind in 3rd person)
  const helmetBack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.21, 0.19, 0.16, 16)), bootMat);
  helmetBack.position.set(0, 0.14, 0.04);
  head.add(helmetBack);

  // Front dark helmet visor peak/brim
  const brim = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.055, 0.14)), bootMat);
  brim.position.set(0, 0.24, -0.22);
  brim.rotation.x = 0.12;
  head.add(brim);

  // Side circular ear-comm pods with subtle cyan comm accent (Image 4 & 5)
  for (const ex of [-0.23, 0.23]) {
    const ear = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 14)), bootMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(ex, 0.16, 0);
    head.add(ear);

    const earRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.052, 0.012, 8, 14)), cyanGlowMat);
    earRing.rotation.y = Math.PI / 2;
    earRing.position.set(ex + (ex > 0 ? 0.032 : -0.032), 0.16, 0);
    head.add(earRing);
  }

  // Arms (cream shoulder pauldron, dark charcoal sleeve, cream gauntlet, dark glove)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 0.48, 0);

    const pauldron = new THREE.Mesh(track(new THREE.SphereGeometry(0.13, 14, 12)), armorCreamMat);
    pauldron.scale.set(1.0, 0.95, 1.1);
    pauldron.castShadow = true;
    arm.add(pauldron);

    const upperArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.068, 0.2, 6, 10)), undersuitMat);
    upperArm.position.y = -0.16;
    upperArm.castShadow = true;
    arm.add(upperArm);

    const gauntlet = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.082, 0.24, 10)), armorCreamMat);
    gauntlet.position.set(0, -0.37, -0.03);
    gauntlet.castShadow = true;
    arm.add(gauntlet);

    const glove = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 8)), bootMat);
    glove.position.set(0, -0.52, -0.04);
    arm.add(glove);

    return arm;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  upperBody.add(leftArm);
  upperBody.add(rightArm);

  // Stylized Sci-Fi Laser Rifle (dedicated customizable materials for skins!)
  const buildPulseEmitter = (): THREE.Group => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(0.125, 0.17, 0.68)), gunDarkMat);
    frame.castShadow = true;
    wg.add(frame);

    const topShroud = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.105, 0.42)), gunShroudMat);
    topShroud.position.set(0, 0.062, -0.09);
    wg.add(topShroud);

    const sideTrimL = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.06, 0.36)), gunShroudMat);
    sideTrimL.position.set(-0.072, 0.0, -0.1);
    wg.add(sideTrimL);

    const sideTrimR = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.06, 0.36)), gunShroudMat);
    sideTrimR.position.set(0.072, 0.0, -0.1);
    wg.add(sideTrimR);

    const coil = new THREE.Mesh(track(new THREE.BoxGeometry(0.148, 0.046, 0.36)), gunCoilMat);
    coil.position.set(0, 0.012, -0.16);
    wg.add(coil);

    const powerCell = new THREE.Mesh(track(new THREE.BoxGeometry(0.105, 0.075, 0.18)), gunAccentMat);
    powerCell.position.set(0, -0.082, 0.04);
    wg.add(powerCell);

    const nozzle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.068, 0.19, 12)), gunDarkMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0.01, -0.41);
    wg.add(nozzle);

    const nozzleTipRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.056, 0.012, 8, 16)), gunCoilMat);
    nozzleTipRing.position.set(0, 0.01, -0.49);
    wg.add(nozzleTipRing);
    return wg;
  };

  const weaponGroup = buildPulseEmitter();
  weaponGroup.position.set(0.02, -0.54, 0.05);
  weaponGroup.rotation.x = -Math.PI / 2;
  rightArm.add(weaponGroup);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.01, -0.55);
  weaponGroup.add(muzzlePoint);

  // Crisp glowing concentric ring + core muzzle burst (tinted by selected bullet effect!)
  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  const flashRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x62efff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const flashRingOuter = new THREE.Mesh(track(new THREE.RingGeometry(0.24, 0.34, 20)), flashRingMat);
  muzzleFlash.add(flashRingOuter);

  const flashCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfff0b2,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
    }),
  );
  const flashCore = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.18, 0)), flashCoreMat);
  muzzleFlash.add(flashCore);
  weaponGroup.add(muzzleFlash);

  // Real dynamic muzzle PointLight (pulses when firing to light player armor & asphalt)
  const muzzleLight = new THREE.PointLight(0x9ceeff, 0, 8, 2);
  muzzleLight.position.copy(muzzlePoint.position);
  weaponGroup.add(muzzleLight);

  // Stowed emitter on side of backpack while carrying Relay
  const stowedWeaponGroup = buildPulseEmitter();
  stowedWeaponGroup.position.set(0.26, 0.02, 0.06);
  stowedWeaponGroup.rotation.set(0.42, 0, -0.35);
  stowedWeaponGroup.visible = false;
  backpack.add(stowedWeaponGroup);

  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 0.24, -0.58);
  upperBody.add(carryAnchor);

  const dashAuraMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x42e4ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dashAura = new THREE.Mesh(
    track(new THREE.RingGeometry(0.45, 0.82, 24)).rotateX(-Math.PI / 2),
    dashAuraMat,
  );
  dashAura.position.y = 0.28;
  root.add(dashAura);

  // Composite 3D Energy Shield Dome (Geodesic Shell + Hex Lattice + Equatorial Ring + Ground Projection Ring)
  const shieldGroup = new THREE.Group();
  shieldGroup.position.y = 1.05;
  shieldGroup.visible = false;
  root.add(shieldGroup);

  const shieldDomeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shieldDomeMesh = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1.16, 2)), shieldDomeMat);
  shieldDomeMesh.renderOrder = 12;
  shieldGroup.add(shieldDomeMesh);

  const shieldWireMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shieldWireMesh = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1.19, 1)), shieldWireMat);
  shieldWireMesh.renderOrder = 13;
  shieldGroup.add(shieldWireMesh);

  const shieldRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shieldEquatorialRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.2, 0.026, 8, 36)),
    shieldRingMat,
  );
  shieldEquatorialRing.rotation.x = Math.PI / 2;
  shieldGroup.add(shieldEquatorialRing);

  const shieldBaseRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.92, 1.18, 32)).rotateX(-Math.PI / 2),
    shieldRingMat,
  );
  shieldBaseRing.position.y = -0.99;
  shieldGroup.add(shieldBaseRing);

  const applyWeaponLoadout: PlayerRig['applyWeaponLoadout'] = (loadout) => {
    const skin = getWeaponSkin(loadout.skinId);
    const effect = getBulletEffect(loadout.effectId);
    const shieldStyle = getShieldStyle(loadout.shieldStyleId);

    gunDarkMat.color.setHex(skin.frameHex);
    gunDarkMat.metalness = skin.metalness;
    gunDarkMat.roughness = skin.roughness;

    gunShroudMat.color.setHex(skin.shroudHex);
    gunShroudMat.metalness = Math.max(0.18, skin.metalness * 0.85);
    gunShroudMat.roughness = Math.max(0.16, skin.roughness * 0.92);

    gunAccentMat.color.setHex(skin.accentHex);

    gunCoilMat.color.setHex(skin.coilHex);
    gunCoilMat.emissive.setHex(skin.coilEmissiveHex);

    flashRingMat.color.setHex(effect.flashRingHex);
    flashCoreMat.color.setHex(effect.flashCoreHex);
    muzzleLight.color.setHex(effect.outerGlowHex);

    shieldDomeMat.color.setHex(shieldStyle.domeHex);
    shieldWireMat.color.setHex(shieldStyle.wireHex);
    shieldRingMat.color.setHex(shieldStyle.ringHex);
  };

  const setWeaponArchetype: PlayerRig['setWeaponArchetype'] = (weaponId) => {
    const def = WEAPON_DEFS[weaponId] ?? WEAPON_DEFS.ar_pulse;
    weaponGroup.scale.set(def.barrelScale[0], def.barrelScale[1], def.barrelScale[2]);
  };

  // Optional squad color ring under feet for 4-player co-op teammates
  const squadRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const squadRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.56, 0.72, 24)).rotateX(-Math.PI / 2),
    squadRingMat,
  );
  squadRing.position.y = 0.04;
  squadRing.visible = false;
  root.add(squadRing);

  const setSquadTint: PlayerRig['setSquadTint'] = (slotIndex) => {
    const palette = [
      { helmet: 0x2f65c4, pack: 0xe87c24, ring: 0x38bdf8 }, // Slot 0: Cobalt Blue
      { helmet: 0x10b981, pack: 0x059669, ring: 0x34d399 }, // Slot 1: Emerald
      { helmet: 0xf59e0b, pack: 0xd97706, ring: 0xfbbf24 }, // Slot 2: Amber Gold
      { helmet: 0x8b5cf6, pack: 0x7c3aed, ring: 0xa78bfa }, // Slot 3: Violet
    ];
    const c = palette[Math.abs(slotIndex) % palette.length];
    helmetBlueMat.color.setHex(c.helmet);
    packOrangeMat.color.setHex(c.pack);
    squadRingMat.color.setHex(c.ring);
    squadRingMat.opacity = 0.78;
    squadRing.visible = true;
  };

  let walkPhase = 0;

  const updateAnimation: PlayerRig['updateAnimation'] = ({
    dt,
    time,
    moveSpeedRatio,
    strafeRatio,
    isDashing,
    isCarrying,
    fireRecoil,
    aimPitch,
    shieldActive,
    shieldRatio,
    shieldHitFlash,
  }) => {
    const activeWalk = moveSpeedRatio > 0.05;
    if (activeWalk) {
      walkPhase += dt * (isCarrying ? 7.5 : 10.5) * Math.min(1.25, moveSpeedRatio);
    }

    const stride = activeWalk ? Math.sin(walkPhase) * (isCarrying ? 0.45 : 0.68) * moveSpeedRatio : 0;
    leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, stride, 14, dt);
    rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -stride, 14, dt);

    const targetHipY = isDashing
      ? 0.78
      : 0.92 + (activeWalk ? Math.abs(Math.cos(walkPhase)) * 0.055 : Math.sin(time * 2.4) * 0.015);
    hips.position.y = THREE.MathUtils.damp(hips.position.y, targetHipY, 16, dt);
    upperBody.rotation.z = THREE.MathUtils.damp(upperBody.rotation.z, -strafeRatio * 0.14, 12, dt);
    upperBody.rotation.x = THREE.MathUtils.damp(
      upperBody.rotation.x,
      isDashing ? 0.34 : isCarrying ? 0.08 : activeWalk ? 0.09 : 0,
      14,
      dt,
    );

    head.rotation.x = THREE.MathUtils.clamp(aimPitch * 0.45, -0.28, 0.28);

    weaponGroup.visible = !isCarrying;
    stowedWeaponGroup.visible = isCarrying;

    if (isCarrying) {
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 1.08, 12, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.26, 12, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 1.08, 12, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.26, 12, dt);
    } else {
      const recoilKick = fireRecoil * 0.22;
      rightArm.rotation.x = THREE.MathUtils.damp(
        rightArm.rotation.x,
        1.48 + aimPitch * 0.75 + recoilKick,
        18,
        dt,
      );
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.06, 14, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(
        leftArm.rotation.x,
        1.12 + aimPitch * 0.55 - stride * 0.15,
        14,
        dt,
      );
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.34, 14, dt);
    }

    const firing = !isCarrying && fireRecoil > 0.45;
    muzzleFlash.visible = firing;
    muzzleLight.intensity = firing ? 4.2 * fireRecoil : 0;
    if (firing) {
      muzzleFlash.rotation.z = time * 26;
      muzzleFlash.scale.setScalar(0.75 + fireRecoil * 0.65);
    }

    dashAuraMat.opacity = THREE.MathUtils.damp(dashAuraMat.opacity, isDashing ? 0.75 : 0, 16, dt);
    dashAura.scale.setScalar(isDashing ? 1.38 : 0.95);

    // 3D Energy Shield Dome smooth animation (visible when Active Barrier toggled ON or flashing on impact)
    const targetDomeOp = shieldActive
      ? 0.14 + Math.sin(time * 4.2) * 0.025 + shieldHitFlash * 0.24
      : shieldHitFlash > 0.02
        ? shieldHitFlash * 0.22
        : 0;
    const targetWireOp = shieldActive
      ? 0.34 + shieldRatio * 0.16 + shieldHitFlash * 0.45
      : shieldHitFlash > 0.02
        ? shieldHitFlash * 0.55
        : 0;
    const targetRingOp = shieldActive
      ? 0.55 + Math.sin(time * 5.0) * 0.12 + shieldHitFlash * 0.35
      : shieldHitFlash > 0.02
        ? shieldHitFlash * 0.48
        : 0;

    shieldDomeMat.opacity = THREE.MathUtils.damp(shieldDomeMat.opacity, targetDomeOp, 14, dt);
    shieldWireMat.opacity = THREE.MathUtils.damp(shieldWireMat.opacity, targetWireOp, 14, dt);
    shieldRingMat.opacity = THREE.MathUtils.damp(shieldRingMat.opacity, targetRingOp, 14, dt);

    const shieldVisible =
      shieldDomeMat.opacity > 0.008 || shieldWireMat.opacity > 0.008 || shieldRingMat.opacity > 0.008;
    shieldGroup.visible = shieldVisible;
    if (shieldVisible) {
      const targetScale = shieldActive ? 1.0 + shieldHitFlash * 0.08 : 0.96 + shieldHitFlash * 0.09;
      const s = THREE.MathUtils.damp(shieldGroup.scale.x, targetScale, 14, dt);
      shieldGroup.scale.setScalar(s);
      shieldWireMesh.rotation.y = time * 0.65;
      shieldWireMesh.rotation.x = Math.sin(time * 0.9) * 0.12;
      shieldEquatorialRing.rotation.z = -time * 1.8;
    }
  };

  return {
    root,
    hips,
    upperBody,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponGroup,
    stowedWeaponGroup,
    carryAnchor,
    muzzlePoint,
    muzzleFlash,
    muzzleLight,
    dashAura,
    applyWeaponLoadout,
    setWeaponArchetype,
    setSquadTint,
    updateAnimation,
  };
}

export interface RelayVisual {
  unitGroup: THREE.Group;
  ringGroup: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  coreLight: THREE.PointLight;
  chargeArcMesh: THREE.Mesh;
  ringPlaneMat: THREE.MeshBasicMaterial;
  curtainMat: THREE.MeshBasicMaterial;
  updateVisual: (params: {
    time: number;
    chargeRatio: number;
    inRing: boolean;
    deployed: boolean;
    hpRatio: number;
  }) => void;
}

// EXACT concept sheet match: Image 2 top-left & Image 5
// Dark slate-blue armored collar with cyan slits, 3 angled dark-blue legs with cream feet,
// 4 curved cream protective cage ribs around glowing cyan core cylinder, side carry handle,
// and crisp segmented glowing cyan ground energy ring!
export function createRelayVisual(
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): RelayVisual {
  const unitGroup = new THREE.Group();

  const slateBlueMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x35475c,
      roughness: 0.4,
      metalness: 0.48,
      envMapIntensity: 1.25,
    }),
  );
  const creamMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdfd3bc,
      roughness: 0.44,
      metalness: 0.18,
      envMapIntensity: 1.2,
    }),
  );
  const coreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x76f8ff,
      emissive: 0x1ee6ff,
      emissiveIntensity: 2.4,
      roughness: 0.14,
      metalness: 0.08,
    }),
  );

  // 3 sturdy angled dark-blue tripod legs with glowing cyan slits & cream-tan feet (Image 2 top-left!)
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const legHolder = new THREE.Group();
    legHolder.rotation.y = angle;
    unitGroup.add(legHolder);

    const strut = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.56, 0.2)), slateBlueMat);
    strut.position.set(0.34, 0.28, 0);
    strut.rotation.z = 0.48;
    strut.castShadow = true;
    legHolder.add(strut);

    const legSlit = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.18, 0.07)), coreMat);
    legSlit.position.set(0.41, 0.3, 0);
    legSlit.rotation.z = 0.48;
    legHolder.add(legSlit);

    const foot = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.13, 0.24)), creamMat);
    foot.position.set(0.48, 0.065, 0);
    foot.castShadow = true;
    legHolder.add(foot);
  }

  // Lower dark slate-blue octagonal armored collar with glowing cyan status slits
  const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.44, 0.46, 0.24, 8)), slateBlueMat);
  collar.position.y = 0.56;
  collar.castShadow = true;
  unitGroup.add(collar);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const slit = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.055, 0.05)), coreMat);
    slit.position.set(Math.sin(a) * 0.44, 0.56, Math.cos(a) * 0.44);
    slit.rotation.y = a;
    unitGroup.add(slit);
  }

  // Right-side ergonomic carry handle (Image 2 top-left!)
  const handleBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 8)), creamMat);
  handleBar.position.set(0.56, 0.68, 0);
  unitGroup.add(handleBar);
  for (const hy of [0.55, 0.81]) {
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.06, 0.06)), slateBlueMat);
    arm.position.set(0.48, hy, 0);
    unitGroup.add(arm);
  }

  // Glowing central cyan plasma core cylinder
  const core = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 0.62, 16)), coreMat);
  core.position.y = 0.96;
  unitGroup.add(core);

  // 4 Curved Cream-Tan Protective Cage Ribs arching around the glowing core (Image 2 top-left!)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const ribGroup = new THREE.Group();
    ribGroup.rotation.y = a;
    unitGroup.add(ribGroup);

    const lowerRib = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.48, 0.11)), creamMat);
    lowerRib.position.set(0.36, 0.88, 0);
    lowerRib.castShadow = true;
    ribGroup.add(lowerRib);

    const upperArc = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.28, 0.11)), creamMat);
    upperArc.position.set(0.28, 1.22, 0);
    upperArc.rotation.z = 0.65;
    ribGroup.add(upperArc);
  }

  // Upper dark-blue + cream dome lid
  const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.34, 0.18, 8)), slateBlueMat);
  cap.position.y = 1.32;
  cap.castShadow = true;
  unitGroup.add(cap);

  const capTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 0.07, 8)), creamMat);
  capTop.position.y = 1.43;
  unitGroup.add(capTop);

  // Real dynamic cyan PointLight casting cool glow onto boots & asphalt around the Relay!
  const coreLight = new THREE.PointLight(0x2ce8ff, 3.2, 11.5, 1.8);
  coreLight.position.set(0, 1.0, 0);
  unitGroup.add(coreLight);

  // Ground Blue Energy Ring (segmented glowing cyan concentric rings matching Image 5!)
  const ringGroup = new THREE.Group();
  const r = MISSION_CONFIG.relay.ringRadius;
  const ringTex = track(createRelayRingTexture(maxAnisotropy));

  const ringPlaneMat = track(
    new THREE.MeshBasicMaterial({
      map: ringTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const ringPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(r * 2.12, r * 2.12)).rotateX(-Math.PI / 2),
    ringPlaneMat,
  );
  ringPlane.position.y = 0.045;
  ringGroup.add(ringPlane);

  // Delicate translucent vertical energy rim curtain
  const curtainMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x3ce6ff,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const curtain = new THREE.Mesh(
    track(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.62, 40, 1, true)),
    curtainMat,
  );
  curtain.position.y = 0.32;
  ringGroup.add(curtain);

  // Radial charge fill disc inside ring
  const chargeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x32dcff,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const chargeArcMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(r * 0.91, 40)).rotateX(-Math.PI / 2),
    chargeMat,
  );
  chargeArcMesh.position.y = 0.032;
  chargeArcMesh.scale.setScalar(0.02);
  ringGroup.add(chargeArcMesh);

  const updateVisual: RelayVisual['updateVisual'] = ({
    time,
    chargeRatio,
    inRing,
    deployed,
    hpRatio,
  }) => {
    ringPlane.rotation.y = time * (inRing ? 0.36 : 0.14);

    if (hpRatio < 0.35) {
      coreMat.color.setHex(0xffa459);
      coreMat.emissive.setHex(0xff5b24);
      coreLight.color.setHex(0xff6b35);
    } else if (chargeRatio >= 1) {
      coreMat.color.setHex(0x7af5c8);
      coreMat.emissive.setHex(0x16d99a);
      coreLight.color.setHex(0x2af0aa);
    } else {
      coreMat.color.setHex(0x76f8ff);
      coreMat.emissive.setHex(0x1ee6ff);
      coreLight.color.setHex(0x2ce8ff);
    }

    coreLight.intensity = deployed ? (inRing ? 3.8 : 2.6) : 1.8;
    ringGroup.visible = deployed;
    if (deployed) {
      chargeArcMesh.scale.setScalar(THREE.MathUtils.clamp(chargeRatio, 0.03, 1));
      ringPlaneMat.opacity = inRing ? 0.98 : 0.72;
      curtainMat.opacity = inRing ? 0.24 + Math.sin(time * 5) * 0.05 : 0.12;
      if (chargeRatio >= 1) {
        ringPlaneMat.color.setHex(0x7affd4);
        curtainMat.color.setHex(0x34f0b0);
        chargeMat.color.setHex(0x34f0b0);
      } else {
        ringPlaneMat.color.setHex(0xffffff);
        curtainMat.color.setHex(0x3ce6ff);
        chargeMat.color.setHex(0x32dcff);
      }
    }
  };

  return {
    unitGroup,
    ringGroup,
    coreMat,
    coreLight,
    chargeArcMesh,
    ringPlaneMat,
    curtainMat,
    updateVisual,
  };
}

export interface EnemyVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  telegraphMesh?: THREE.Mesh;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  updateAnim: (dt: number, time: number, speed: number, flinch: number, telegraphRatio: number) => void;
  dispose?: () => void;
}

// EXACT concept sheet match: Image 3 left & Image 5
// Uses shared GPU geometry & static PBR material pool (zero VRAM growth across waves!)
export function createWalkerEnemyVisual(
  shadowTex: THREE.Texture,
  track: <T extends { dispose: () => void }>(item: T) => T,
): EnemyVisual {
  const { walker: shared } = getSharedCharacterAssets(shadowTex, track);
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(shared.shadowGeo, shared.shadowMat);
  shadow.position.y = 0.022;
  root.add(shadow);

  // Per-instance emissive visor material (disposed when enemy dies)
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xff6f48,
    emissive: 0xff4222,
    emissiveIntensity: 2.3,
    roughness: 0.18,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.68;
  root.add(bodyGroup);

  // Compact dark torso with sand-tan breastplate (Image 3 left!)
  const torso = new THREE.Mesh(shared.torsoGeo, shared.gunmetalMat);
  torso.position.y = 0.24;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const breastPlate = new THREE.Mesh(shared.breastPlateGeo, shared.sandPlateMat);
  breastPlate.position.y = 0.26;
  breastPlate.castShadow = true;
  bodyGroup.add(breastPlate);

  // Iconic wide rectangular monitor-style head with sand top cap & glowing coral visor screen!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, -0.04);
  bodyGroup.add(headGroup);

  const headHousing = new THREE.Mesh(shared.headHousingGeo, shared.gunmetalMat);
  headHousing.castShadow = true;
  headGroup.add(headHousing);

  const headTopCap = new THREE.Mesh(shared.headTopCapGeo, shared.sandPlateMat);
  headTopCap.position.y = 0.25;
  headGroup.add(headTopCap);

  // Recessed dark screen bezel + glowing wide coral visor bar (front is -Z)
  const visorBezel = new THREE.Mesh(shared.visorBezelGeo, shared.darkJointMat);
  visorBezel.position.set(0, 0, -0.24);
  headGroup.add(visorBezel);

  const visorGlow = new THREE.Mesh(shared.visorGlowGeo, coreMat);
  visorGlow.position.set(0, 0, -0.265);
  headGroup.add(visorGlow);

  // Circular ear-pods on sides of monitor head
  for (const sx of [-0.4, 0.4]) {
    const ear = new THREE.Mesh(shared.earGeo, shared.sandPlateMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(sx, 0, 0);
    headGroup.add(ear);
  }

  // Arms with sand shoulder caps & bulky sand forearm gauntlets
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(shared.shoulderGeo, shared.sandPlateMat);
    sh.position.set(sx * 0.38, 0.36, 0);
    sh.castShadow = true;
    bodyGroup.add(sh);

    const upper = new THREE.Mesh(shared.upperArmGeo, shared.darkJointMat);
    upper.position.set(sx * 0.44, 0.22, -0.02);
    bodyGroup.add(upper);

    const gauntlet = new THREE.Mesh(shared.gauntletGeo, shared.sandPlateMat);
    gauntlet.position.set(sx * 0.47, 0.04, -0.08);
    gauntlet.castShadow = true;
    bodyGroup.add(gauntlet);

    const hand = new THREE.Mesh(shared.handGeo, shared.gunmetalMat);
    hand.position.set(sx * 0.47, -0.14, -0.1);
    bodyGroup.add(hand);
  }

  // Articulated legs with sand knee joints & chunky feet with sand toe caps
  const buildLeg = (sx: -1 | 1): THREE.Group => {
    const lg = new THREE.Group();
    lg.position.set(sx * 0.2, 0.02, 0);

    const upper = new THREE.Mesh(shared.upperLegGeo, shared.darkJointMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    lg.add(upper);

    const knee = new THREE.Mesh(shared.kneeGeo, shared.sandPlateMat);
    knee.position.set(0, -0.3, -0.02);
    lg.add(knee);

    const shin = new THREE.Mesh(shared.shinGeo, shared.gunmetalMat);
    shin.position.y = -0.46;
    shin.castShadow = true;
    lg.add(shin);

    const foot = new THREE.Mesh(shared.footGeo, shared.gunmetalMat);
    foot.position.set(0, -0.6, -0.04);
    foot.castShadow = true;
    lg.add(foot);

    const toeCap = new THREE.Mesh(shared.toeCapGeo, shared.sandPlateMat);
    toeCap.position.set(0, -0.57, -0.14);
    lg.add(toeCap);

    return lg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg);
  bodyGroup.add(rightLeg);

  let phase = Math.random() * Math.PI * 2;

  const updateAnim: EnemyVisual['updateAnim'] = (dt, _time, speed, flinch) => {
    if (speed > 0.2) {
      phase += dt * 10.5;
      leftLeg.rotation.x = Math.sin(phase) * 0.58;
      rightLeg.rotation.x = -Math.sin(phase) * 0.58;
      bodyGroup.position.y = 0.68 + Math.abs(Math.cos(phase)) * 0.06;
    } else {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, dt);
    }

    bodyGroup.rotation.x = flinch * 0.34;
    coreMat.emissiveIntensity = flinch > 0.1 ? 4.0 : 2.2;
  };

  const dispose = () => {
    coreMat.dispose();
  };

  return { root, bodyGroup, coreMat, leftLeg, rightLeg, updateAnim, dispose };
}

// EXACT concept sheet match: Image 3 middle & Image 5
// Uses shared GPU geometry & static PBR material pool (zero ExtrudeGeometry leaks!)
export function createScoutSphereVisual(
  shadowTex: THREE.Texture,
  track: <T extends { dispose: () => void }>(item: T) => T,
): EnemyVisual {
  const { scout: shared } = getSharedCharacterAssets(shadowTex, track);
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(shared.shadowGeo, shared.shadowMat);
  shadow.position.y = 0.024;
  root.add(shadow);

  // Per-instance dynamic materials (disposed when scout is destroyed)
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xff6840,
    emissive: 0xff3b1c,
    emissiveIntensity: 2.5,
    roughness: 0.14,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = MISSION_CONFIG.enemies.scout.hoverHeight;
  root.add(bodyGroup);

  // Sculpted sand-cream ovoid hull (slightly taller than wide, matching Image 3 middle!)
  const hull = new THREE.Mesh(shared.hullGeo, shared.shellSandMat);
  hull.scale.set(0.95, 1.08, 1.04);
  hull.castShadow = true;
  bodyGroup.add(hull);

  // Dark gunmetal vertical central seam ridge & top/bottom caps
  const centerBand = new THREE.Mesh(shared.centerBandGeo, shared.bandDarkMat);
  centerBand.rotation.y = Math.PI / 2;
  centerBand.scale.set(1.03, 1.06, 1.0);
  bodyGroup.add(centerBand);

  // Recessed large dark optical lens housing + blazing coral-orange spherical camera eye (front is -Z)
  const bezel = new THREE.Mesh(shared.bezelGeo, shared.bandDarkMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = -0.49;
  bodyGroup.add(bezel);

  const eyeLens = new THREE.Mesh(shared.eyeLensGeo, coreMat);
  eyeLens.position.z = -0.54;
  bodyGroup.add(eyeLens);

  // Twin tapered horizontal stabilizer wing fins sticking out left & right (Image 3 middle!)
  const leftWing = new THREE.Mesh(shared.wingGeo, shared.shellSandMat);
  leftWing.position.set(-0.76, -0.02, 0.04);
  leftWing.rotation.y = Math.PI;
  leftWing.rotation.z = 0.08;
  leftWing.castShadow = true;
  bodyGroup.add(leftWing);

  const rightWing = new THREE.Mesh(shared.wingGeo, shared.shellSandMat);
  rightWing.position.set(0.76, -0.02, 0.04);
  rightWing.rotation.z = -0.08;
  rightWing.castShadow = true;
  bodyGroup.add(rightWing);

  // Telegraph warning charge halo ring
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: 0xff7a45,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const telegraphMesh = new THREE.Mesh(shared.telegraphGeo, telegraphMat);
  telegraphMesh.position.z = -0.66;
  bodyGroup.add(telegraphMesh);

  const bobOffset = Math.random() * Math.PI * 2;

  const updateAnim: EnemyVisual['updateAnim'] = (_dt, time, _speed, flinch, telegraphRatio) => {
    bodyGroup.position.y =
      MISSION_CONFIG.enemies.scout.hoverHeight + Math.sin(time * 3.1 + bobOffset) * 0.22;
    bodyGroup.rotation.z = Math.sin(time * 1.9 + bobOffset) * 0.07 + flinch * 0.35;
    bodyGroup.rotation.x = flinch * 0.28;

    if (telegraphRatio > 0) {
      telegraphMesh.visible = true;
      telegraphMat.opacity = 0.4 + telegraphRatio * 0.6;
      telegraphMesh.scale.setScalar(1.38 - telegraphRatio * 0.56);
      telegraphMesh.rotation.z = time * 8;
      coreMat.emissiveIntensity = 2.4 + telegraphRatio * 2.8;
    } else {
      telegraphMesh.visible = false;
      coreMat.emissiveIntensity = flinch > 0.1 ? 4.2 : 2.3;
    }
  };

  const dispose = () => {
    coreMat.dispose();
    telegraphMat.dispose();
  };

  return { root, bodyGroup, coreMat, telegraphMesh, updateAnim, dispose };
}

export interface BossRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  coreLight: THREE.PointLight;
  hazardGroup: THREE.Group;
  hazardFillDisc: THREE.Mesh;
  hazardOuterRingMat: THREE.MeshBasicMaterial;
  shockwaveRing: THREE.Mesh;
  shockwaveMat: THREE.MeshBasicMaterial;
  applyTheme: (theme: LevelConfig['bossTheme'], shockwaveRadiusMult?: number) => void;
  updateAnim: (params: {
    dt: number;
    time: number;
    walking: boolean;
    coreOpen: boolean;
    telegraphProgress: number;
    shockwaveProgress: number;
    flinch: number;
  }) => void;
}

// EXACT concept sheet match: Image 3 right & Image 5
// Heavy gunmetal-slate armored body paired with massive curved domed sand-tan shoulder pauldrons,
// circular chest reactor with 4 radial armored petals that open when vulnerable, sand knee/forearm/toe armor,
// and fierce coral-orange horizontal head visor!
export function createBossGuardianRig(
  shadowTex: THREE.Texture,
  track: <T extends { dispose: () => void }>(item: T) => T,
): BossRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(7.2, 7.2)).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.68 })),
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  const { armorNormalMap } = getSharedCharacterAssets(shadowTex, track);
  const bossNormalScale = new THREE.Vector2(0.55, 0.55);

  const gunmetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4352,
      roughness: 0.42,
      metalness: 0.54,
      normalMap: armorNormalMap,
      normalScale: bossNormalScale,
      envMapIntensity: 1.35,
    }),
  );
  const darkJointMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x242a35,
      roughness: 0.66,
      metalness: 0.4,
      normalMap: armorNormalMap,
      normalScale: bossNormalScale,
      envMapIntensity: 1.2,
    }),
  );
  const sandArmorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd0bc9e,
      roughness: 0.44,
      metalness: 0.2,
      normalMap: armorNormalMap,
      normalScale: bossNormalScale,
      envMapIntensity: 1.3,
    }),
  );
  const coreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff6e42,
      emissive: 0xff3d1e,
      emissiveIntensity: 2.8,
      roughness: 0.15,
      metalness: 0.08,
    }),
  );

  // Heavy splayed armored legs with sand knee guards & sand toe plates (Image 3 right!)
  const buildBossLeg = (sx: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(sx * 1.18, 3.2, 0);

    const thigh = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 1.45, 1.05)), gunmetalMat);
    thigh.position.y = -0.72;
    thigh.castShadow = true;
    leg.add(thigh);

    // Prominent sand knee armor plate
    const knee = new THREE.Mesh(track(new THREE.BoxGeometry(0.98, 0.78, 1.15)), sandArmorMat);
    knee.position.set(0, -1.48, 0.15);
    knee.castShadow = true;
    leg.add(knee);

    // Thick flared gunmetal shin greave
    const shin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.78, 1.52, 8)), gunmetalMat);
    shin.position.set(0, -2.35, 0);
    shin.castShadow = true;
    leg.add(shin);

    // Massive grounded mech boot + sand armored toe cap
    const foot = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 0.5, 1.82)), gunmetalMat);
    foot.position.set(0, -2.95, 0.18);
    foot.castShadow = true;
    leg.add(foot);

    const toe = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.44, 0.72)), sandArmorMat);
    toe.position.set(0, -2.96, 0.88);
    toe.castShadow = true;
    leg.add(toe);

    return leg;
  };

  const leftLeg = buildBossLeg(-1);
  const rightLeg = buildBossLeg(1);
  root.add(leftLeg);
  root.add(rightLeg);

  // Pelvis with sand codpiece guard
  const pelvis = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.85, 1.5)), darkJointMat);
  pelvis.position.y = 3.35;
  root.add(pelvis);

  const codpiece = new THREE.Mesh(track(new THREE.BoxGeometry(0.88, 0.95, 1.62)), sandArmorMat);
  codpiece.position.set(0, 3.3, 0.08);
  root.add(codpiece);

  // Hulking Upper Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 3.8;
  root.add(torsoGroup);

  const chestCoreBlock = new THREE.Mesh(track(new THREE.CylinderGeometry(1.72, 1.48, 2.35, 10)), gunmetalMat);
  chestCoreBlock.position.y = 1.25;
  chestCoreBlock.castShadow = true;
  torsoGroup.add(chestCoreBlock);

  // Sand-tan armored upper collar ring framing the chest & head (Image 3 right!)
  const sandCollar = new THREE.Mesh(track(new THREE.TorusGeometry(1.52, 0.36, 10, 20)), sandArmorMat);
  sandCollar.rotation.x = Math.PI / 2;
  sandCollar.position.y = 2.15;
  torsoGroup.add(sandCollar);

  // Massive curved domed sand-tan shoulder pauldrons (defining silhouette of Image 3 right!)
  for (const sx of [-1, 1]) {
    const innerShoulder = new THREE.Mesh(track(new THREE.SphereGeometry(1.05, 14, 12)), gunmetalMat);
    innerShoulder.position.set(sx * 2.15, 2.02, 0);
    innerShoulder.castShadow = true;
    torsoGroup.add(innerShoulder);

    const sandPauldron = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.22, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      sandArmorMat,
    );
    sandPauldron.position.set(sx * 2.32, 2.08, 0);
    sandPauldron.rotation.z = -sx * 0.42;
    sandPauldron.castShadow = true;
    torsoGroup.add(sandPauldron);
  }

  // Compact rounded gunmetal head with fierce glowing coral horizontal visor slit (Image 3 right!)
  const head = new THREE.Mesh(track(new THREE.CylinderGeometry(0.58, 0.66, 0.85, 12)), gunmetalMat);
  head.position.set(0, 2.86, 0.12);
  head.castShadow = true;
  torsoGroup.add(head);

  const headDome = new THREE.Mesh(track(new THREE.SphereGeometry(0.58, 14, 10)), gunmetalMat);
  headDome.position.set(0, 3.24, 0.12);
  torsoGroup.add(headDome);

  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.18, 0.16)), coreMat);
  visor.position.set(0, 2.94, 0.68);
  torsoGroup.add(visor);

  // ICONIC CIRCULAR CHEST REACTOR ASSEMBLY with 4 Radial Opening Armor Petals (Image 3 right!)
  const reactorRing = new THREE.Mesh(track(new THREE.TorusGeometry(1.05, 0.34, 12, 24)), gunmetalMat);
  reactorRing.position.set(0, 1.38, 1.15);
  torsoGroup.add(reactorRing);

  const coreMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.72, 20, 16)), coreMat);
  coreMesh.position.set(0, 1.38, 1.05);
  torsoGroup.add(coreMesh);

  // 4 radial armored shutter petals that slide outward when VULNERABLE!
  const petalDirs: Array<[number, number]> = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  const petals: Array<{ mesh: THREE.Mesh; dx: number; dy: number }> = [];
  for (const [dx, dy] of petalDirs) {
    const pMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.68, 0.28)), gunmetalMat);
    pMesh.position.set(dx * 0.36, 1.38 + dy * 0.36, 1.44);
    torsoGroup.add(pMesh);
    petals.push({ mesh: pMesh, dx, dy });
  }

  // Real coral-amber PointLight radiating from Boss chest core
  const coreLight = new THREE.PointLight(0xff542c, 3.6, 18, 1.8);
  coreLight.position.set(0, 1.4, 2.0);
  torsoGroup.add(coreLight);

  // Subtle backlit crimson halo glow behind Boss for dramatic canyon depth
  const bossAuraTex = track(
    createHorizonGlowTexture('rgba(255, 110, 68, 0.42)', 'rgba(255, 78, 52, 0.12)'),
  );
  const bossAura = new THREE.Mesh(
    track(new THREE.PlaneGeometry(11, 11)),
    track(
      new THREE.MeshBasicMaterial({
        map: bossAuraTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  bossAura.position.set(0, 4.4, -1.6);
  root.add(bossAura);

  // Massive heavy arms with sand forearm armor plates & chunky fists
  const buildBossArm = (sx: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(sx * 2.55, 1.62, 0);

    const upper = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 1.38, 0.88)), darkJointMat);
    upper.position.y = -0.75;
    upper.castShadow = true;
    arm.add(upper);

    const forearm = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 1.48, 1.12)), gunmetalMat);
    forearm.position.set(0, -2.05, 0.16);
    forearm.castShadow = true;
    arm.add(forearm);

    const forearmSand = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 1.25, 0.92)), sandArmorMat);
    forearmSand.position.set(sx * 0.42, -2.05, 0.18);
    arm.add(forearmSand);

    const fist = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.85, 0.96)), darkJointMat);
    fist.position.set(0, -3.05, 0.24);
    fist.castShadow = true;
    arm.add(fist);

    return arm;
  };
  const leftArm = buildBossArm(-1);
  const rightArm = buildBossArm(1);
  torsoGroup.add(leftArm);
  torsoGroup.add(rightArm);

  // Ground Telegraph Hazard Zone (unmistakable geometric warning ring + crosshairs + fill disc)
  const hazardGroup = new THREE.Group();
  hazardGroup.visible = false;
  const hRadius = MISSION_CONFIG.enemies.boss.shockwaveRadius;

  const hazardOuterRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff5a36,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const hazardOuterRing = new THREE.Mesh(
    track(new THREE.RingGeometry(hRadius - 0.38, hRadius, 48)).rotateX(-Math.PI / 2),
    hazardOuterRingMat,
  );
  hazardOuterRing.position.y = 0.06;
  hazardGroup.add(hazardOuterRing);

  const crossBarGeo = track(new THREE.PlaneGeometry(hRadius * 1.9, 0.24)).rotateX(-Math.PI / 2);
  const crossBarMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff9d5c,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const cb1 = new THREE.Mesh(crossBarGeo, crossBarMat);
  cb1.position.y = 0.055;
  hazardGroup.add(cb1);
  const cb2 = new THREE.Mesh(crossBarGeo, crossBarMat);
  cb2.rotation.y = Math.PI / 2;
  cb2.position.y = 0.055;
  hazardGroup.add(cb2);

  const hazardFillDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(hRadius - 0.2, 48)).rotateX(-Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xff4c38,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  hazardFillDisc.position.y = 0.045;
  hazardFillDisc.scale.setScalar(0.01);
  hazardGroup.add(hazardFillDisc);

  const shockwaveMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffa066,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shockwaveRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.6, 1.4, 40)).rotateX(-Math.PI / 2),
    shockwaveMat,
  );
  shockwaveRing.position.y = 0.14;
  shockwaveRing.visible = false;

  let stepPhase = 0;
  let themeCoreHex = 0xff6e42;
  let themeCoreEmissiveHex = 0xff3d1e;
  let activeShockwaveScale = 1.0;

  const applyTheme: BossRig['applyTheme'] = (theme, shockwaveRadiusMult = 1.0) => {
    gunmetalMat.color.setHex(theme.armorHex);
    sandArmorMat.color.setHex(theme.accentHex);
    themeCoreHex = theme.coreHex;
    themeCoreEmissiveHex = theme.coreEmissiveHex;
    coreMat.color.setHex(themeCoreHex);
    coreMat.emissive.setHex(themeCoreEmissiveHex);
    coreLight.color.setHex(themeCoreEmissiveHex);
    activeShockwaveScale = shockwaveRadiusMult;
    hazardGroup.scale.set(shockwaveRadiusMult, 1, shockwaveRadiusMult);
  };

  const updateAnim: BossRig['updateAnim'] = ({
    dt,
    time,
    walking,
    coreOpen,
    telegraphProgress,
    shockwaveProgress,
    flinch,
  }) => {
    if (walking) {
      stepPhase += dt * 3.6;
      leftLeg.rotation.x = Math.sin(stepPhase) * 0.34;
      rightLeg.rotation.x = -Math.sin(stepPhase) * 0.34;
      torsoGroup.position.y = 3.8 + Math.abs(Math.cos(stepPhase)) * 0.16;
    } else {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 8, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 8, dt);
      torsoGroup.position.y = 3.8 + Math.sin(time * 2.0) * 0.06;
    }

    const targetArmX =
      telegraphProgress > 0
        ? -0.85 - telegraphProgress * 0.55
        : coreOpen
          ? 0.25
          : Math.sin(stepPhase) * 0.18;
    const targetArmZ = coreOpen ? 0.45 : telegraphProgress > 0 ? 0.2 : 0.08;
    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetArmX, 8, dt);
    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetArmX, 8, dt);
    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -targetArmZ, 8, dt);
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetArmZ, 8, dt);

    // 4 radial armor petals open outward to expose the glowing circular core!
    const targetPetalDist = coreOpen ? 0.94 : 0.36;
    for (const p of petals) {
      p.mesh.position.x = THREE.MathUtils.damp(p.mesh.position.x, p.dx * targetPetalDist, 10, dt);
      p.mesh.position.y = THREE.MathUtils.damp(
        p.mesh.position.y,
        1.38 + p.dy * targetPetalDist,
        10,
        dt,
      );
    }

    if (coreOpen) {
      coreMat.color.setHex(0xffe07d);
      coreMat.emissive.setHex(0xff8c1e);
      coreMat.emissiveIntensity = 3.6 + Math.sin(time * 12) * 0.7 + flinch * 2.0;
      coreMesh.scale.setScalar(1.16 + Math.sin(time * 10) * 0.07);
      coreLight.intensity = 6.2;
    } else {
      coreMat.color.setHex(themeCoreHex);
      coreMat.emissive.setHex(themeCoreEmissiveHex);
      coreMat.emissiveIntensity = telegraphProgress > 0 ? 3.2 + telegraphProgress * 2.2 : 2.3;
      coreMesh.scale.setScalar(1.0);
      coreLight.intensity = telegraphProgress > 0 ? 5.0 : 3.2;
    }

    torsoGroup.rotation.x = -flinch * 0.12;

    if (telegraphProgress > 0) {
      hazardGroup.visible = true;
      hazardFillDisc.scale.setScalar(Math.max(0.02, telegraphProgress));
      hazardOuterRingMat.opacity = 0.68 + Math.sin(time * 14) * 0.24;
    } else {
      hazardGroup.visible = false;
    }

    if (shockwaveProgress > 0 && shockwaveProgress < 1) {
      shockwaveRing.visible = true;
      shockwaveRing.scale.setScalar(1 + shockwaveProgress * ((hRadius * activeShockwaveScale) / 1.15));
      shockwaveMat.opacity = (1 - shockwaveProgress) * 0.92;
    } else {
      shockwaveRing.visible = false;
    }
  };

  return {
    root,
    torsoGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    coreMesh,
    coreMat,
    coreLight,
    hazardGroup,
    hazardFillDisc,
    hazardOuterRingMat,
    shockwaveRing,
    shockwaveMat,
    applyTheme,
    updateAnim,
  };
}

// EXACT concept sheet match: Image 2 bottom-right
// Health Med-Case: cream rugged tactical briefcase + mint-green corner bumpers + glowing emerald `+` cross
// Relay Repair Case: dark slate-blue tactical briefcase + sky-cyan corner bumpers + glowing cyan hexagon nut
export function createPickupVisual(
  kind: 'health' | 'relay_repair',
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();

  const isHealth = kind === 'health';
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: isHealth ? 0xe5dfd2 : 0x334864,
      roughness: 0.42,
      metalness: isHealth ? 0.12 : 0.32,
    }),
  );
  const bumperMat = track(
    new THREE.MeshStandardMaterial({
      color: isHealth ? 0x5aa887 : 0x4cc9f0,
      roughness: 0.4,
      metalness: 0.22,
    }),
  );
  const glowMat = track(
    new THREE.MeshStandardMaterial({
      color: isHealth ? 0x9effdb : 0x8ef6ff,
      emissive: isHealth ? 0x26e8a4 : 0x1ee2ff,
      emissiveIntensity: 2.3,
      roughness: 0.16,
    }),
  );

  // Main beveled tactical case body
  const caseBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.46, 0.42)), bodyMat);
  caseBody.position.y = 0.36;
  caseBody.castShadow = true;
  g.add(caseBody);

  // 8 corner protective bumpers (Image 2 bottom-right!)
  const bumperGeo = track(new THREE.BoxGeometry(0.16, 0.14, 0.16));
  for (const bx of [-0.28, 0.28]) {
    for (const by of [0.18, 0.54]) {
      for (const bz of [-0.16, 0.16]) {
        const b = new THREE.Mesh(bumperGeo, bumperMat);
        b.position.set(bx, by, bz);
        g.add(b);
      }
    }
  }

  // Top carry handle
  const handleTop = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.065, 0.08)),
    isHealth ? bodyMat : glowMat,
  );
  handleTop.position.y = 0.68;
  g.add(handleTop);
  for (const hx of [-0.13, 0.13]) {
    const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.065, 0.12, 0.08)), bumperMat);
    post.position.set(hx, 0.62, 0);
    g.add(post);
  }

  // Front & back glowing icons (`+` cross for Health, hexagon ring for Relay Repair!)
  for (const fz of [-0.22, 0.22]) {
    if (isHealth) {
      const hBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.075, 0.03)), glowMat);
      hBar.position.set(0, 0.36, fz);
      g.add(hBar);
      const vBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.24, 0.03)), glowMat);
      vBar.position.set(0, 0.36, fz);
      g.add(vBar);
    } else {
      const hexRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.036, 6, 6)), glowMat);
      hexRing.position.set(0, 0.36, fz);
      g.add(hexRing);
    }
  }

  return g;
}

export interface FieldStationVisual {
  group: THREE.Group;
  orbGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
}

// Glowing 3D Tactical Field Station spawned every 3 stages:
// 'heal': Emerald Health & Relay Restoration Pad with floating `+` med-core
// 'power': Golden Weapon Overdrive Pad with rotating octahedron power core
export function createFieldStationVisual(
  kind: 'heal' | 'power',
  track: <T extends { dispose: () => void }>(item: T) => T,
): FieldStationVisual {
  const group = new THREE.Group();
  const isHeal = kind === 'heal';
  const mainHex = isHeal ? 0x34d399 : 0xfbbf24;
  const emissiveHex = isHeal ? 0x10b981 : 0xf59e0b;

  const baseMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2a3548, roughness: 0.45, metalness: 0.6 }),
  );
  const glowMat = track(
    new THREE.MeshStandardMaterial({
      color: mainHex,
      emissive: emissiveHex,
      emissiveIntensity: 2.4,
      roughness: 0.16,
    }),
  );

  // Heavy octagonal base pad
  const pad = new THREE.Mesh(track(new THREE.CylinderGeometry(1.35, 1.55, 0.16, 8)), baseMat);
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  group.add(pad);

  // Glowing ground ring around station
  const ringMesh = new THREE.Mesh(
    track(new THREE.RingGeometry(1.5, 1.88, 32)).rotateX(-Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        color: mainHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  ringMesh.position.y = 0.06;
  group.add(ringMesh);

  // Tall translucent vertical beacon pillar so player immediately spots the station across the arena
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: mainHex,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const beacon = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.65, 1.25, 6.8, 16, 1, true)),
    beaconMat,
  );
  beacon.position.y = 3.45;
  group.add(beacon);

  // Floating animated emblem core
  const orbGroup = new THREE.Group();
  orbGroup.position.y = 1.45;
  group.add(orbGroup);

  if (isHeal) {
    // 3D glowing emerald med-cross
    const hBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.82, 0.26, 0.26)), glowMat);
    const vBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.82, 0.26)), glowMat);
    orbGroup.add(hBar, vBar);
  } else {
    // 3D glowing golden power crystal + energy halo ring
    const crystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.45, 0)), glowMat);
    crystal.scale.set(0.95, 1.35, 0.95);
    const halo = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.08, 8, 20)), glowMat);
    halo.rotation.x = Math.PI / 3;
    orbGroup.add(crystal, halo);
  }

  return { group, orbGroup, ringMesh, beaconMat };
}

export interface GroundLootVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  dispose: () => void;
}

export function createGroundLootVisual(
  category: LootCategory,
  tier: GearTier,
  isAirdrop = false,
): GroundLootVisual {
  const disposables: Array<{ dispose: () => void }> = [];
  const t = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = isAirdrop ? 0.55 : 0.38;
  group.add(bodyGroup);

  const tierHex = isAirdrop
    ? 0xf59e0b
    : tier === 3
      ? 0xf59e0b
      : tier === 2
        ? 0x38bdf8
        : category === 'consumable'
          ? 0x34d399
          : 0x94a3b8;

  const ringMat = t(
    new THREE.MeshBasicMaterial({
      color: tierHex,
      transparent: true,
      opacity: isAirdrop ? 0.92 : 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const ringMesh = new THREE.Mesh(
    t(new THREE.RingGeometry(isAirdrop ? 0.85 : 0.42, isAirdrop ? 1.12 : 0.56, 20)).rotateX(-Math.PI / 2),
    ringMat,
  );
  ringMesh.position.y = 0.04;
  group.add(ringMesh);

  const darkMat = t(
    new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.44, metalness: 0.55 }),
  );
  const accentMat = t(
    new THREE.MeshStandardMaterial({
      color: tierHex,
      emissive: tierHex,
      emissiveIntensity: isAirdrop ? 1.9 : 1.15,
      roughness: 0.25,
      metalness: 0.25,
    }),
  );

  if (isAirdrop) {
    // PUBG-style armored airdrop supply crate + vertical golden beacon
    const crate = new THREE.Mesh(t(new THREE.BoxGeometry(1.15, 0.9, 1.15)), darkMat);
    crate.castShadow = true;
    bodyGroup.add(crate);
    const band = new THREE.Mesh(t(new THREE.BoxGeometry(1.22, 0.24, 1.22)), accentMat);
    bodyGroup.add(band);
    const beacon = new THREE.Mesh(
      t(new THREE.CylinderGeometry(0.16, 0.48, 7.5, 12, 1, true)),
      t(
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    beacon.position.y = 3.8;
    group.add(beacon);
  } else if (category === 'weapon') {
    const rifle = new THREE.Mesh(t(new THREE.BoxGeometry(0.18, 0.22, 0.92)), darkMat);
    rifle.rotation.z = 0.25;
    bodyGroup.add(rifle);
    const strip = new THREE.Mesh(t(new THREE.BoxGeometry(0.21, 0.08, 0.48)), accentMat);
    strip.position.y = 0.05;
    bodyGroup.add(strip);
  } else if (category === 'helmet') {
    const dome = new THREE.Mesh(t(new THREE.SphereGeometry(0.28, 12, 10)), accentMat);
    dome.scale.set(1, 0.85, 1.05);
    bodyGroup.add(dome);
    const brim = new THREE.Mesh(t(new THREE.CylinderGeometry(0.29, 0.31, 0.1, 12)), darkMat);
    brim.position.y = -0.1;
    bodyGroup.add(brim);
  } else if (category === 'vest' || category === 'backpack' || category === 'shield_core') {
    const caseMesh = new THREE.Mesh(t(new THREE.BoxGeometry(0.54, 0.46, 0.3)), darkMat);
    bodyGroup.add(caseMesh);
    const core = new THREE.Mesh(t(new THREE.BoxGeometry(0.32, 0.24, 0.34)), accentMat);
    bodyGroup.add(core);
  } else if (category === 'ammo') {
    const box = new THREE.Mesh(t(new THREE.BoxGeometry(0.46, 0.26, 0.34)), darkMat);
    bodyGroup.add(box);
    const lid = new THREE.Mesh(t(new THREE.BoxGeometry(0.48, 0.08, 0.14)), accentMat);
    lid.position.y = 0.14;
    bodyGroup.add(lid);
  } else {
    // Consumables: medkit / energy canister / shield cell
    const pack = new THREE.Mesh(t(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 12)), accentMat);
    bodyGroup.add(pack);
    const cap = new THREE.Mesh(t(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12)), darkMat);
    cap.position.y = 0.18;
    bodyGroup.add(cap);
  }

  return {
    group,
    bodyGroup,
    ringMesh,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}


