import * as THREE from 'three';
import { MISSION_CONFIG } from '../config';
import {
  createArmorPanelPBR,
  createAsphaltPBR,
  createBuildingConcretePBR,
  createContactShadowTexture,
  createHorizonGlowTexture,
  createShutterTexture,
  createSidewalkPBR,
  createSkyGradientTexture,
  createSocketLabelTexture,
  createWindowGlassTexture,
} from '../textures';

export interface SocketVisual {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshBasicMaterial;
}

export interface EnvironmentBuild {
  root: THREE.Group;
  farDecorGroup: THREE.Group;
  socketA: SocketVisual;
  socketB: SocketVisual;
  disposables: Array<{ dispose: () => void }>;
  update?: (dt: number, time: number) => void;
}

export function buildCityEnvironment(maxAnisotropy: number): EnvironmentBuild {
  const root = new THREE.Group();
  const farDecorGroup = new THREE.Group();
  root.add(farDecorGroup);
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const contactShadowTex = track(createContactShadowTexture());

  // 1. Sunset Sky Dome + Warm Backlit Horizon Sun Disc & Haze (matching Image 1 & 5)
  const skyTex = track(createSkyGradientTexture());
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
  // Rotate sky so sun glow aligns cleanly down the -Z boulevard slightly to the right
  skyDome.rotation.y = Math.PI / 2;
  skyDome.position.set(0, -8, -25);
  root.add(skyDome);

  // Glowing golden sunset sun disc peeking right of the far skyline (Image 5)
  const sunGlowTex = track(
    createHorizonGlowTexture('rgba(255, 250, 224, 0.92)', 'rgba(255, 198, 134, 0.35)'),
  );
  const sunGlowPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(58, 38)),
    track(
      new THREE.MeshBasicMaterial({
        map: sunGlowTex,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  sunGlowPlane.position.set(16, 17, -125);
  root.add(sunGlowPlane);

  // 2. Wide 3D PBR Asphalt Boulevard
  const asphaltPBR = track(createAsphaltPBR(maxAnisotropy));
  const road = new THREE.Mesh(
    track(new THREE.PlaneGeometry(MISSION_CONFIG.arena.streetWidth, MISSION_CONFIG.arena.streetLength)),
    track(
      new THREE.MeshStandardMaterial({
        map: asphaltPBR.map,
        roughnessMap: asphaltPBR.roughnessMap,
        normalMap: asphaltPBR.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.84,
        metalness: 0.08,
        envMapIntensity: 1.15,
      }),
    ),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -25);
  road.receiveShadow = true;
  root.add(road);

  // Crosswalk stripes
  const crosswalkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe4eaf4,
      roughness: 0.72,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const stripeGeo = track(new THREE.PlaneGeometry(0.95, 3.4));
  for (const cz of [24.5, 4.5, -18.5]) {
    for (let sx = -9.0; sx <= 9.0; sx += 2.0) {
      if (Math.abs(sx) < 0.74) continue;
      const stripe = new THREE.Mesh(stripeGeo, crosswalkMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(sx, 0.016, cz);
      stripe.receiveShadow = true;
      root.add(stripe);
    }
  }

  // 3. Raised Curbs, Sidewalks & Glowing Cyan Sidewalk Bollards (Image 1)
  const sidewalkPBR = track(createSidewalkPBR(maxAnisotropy));
  const sidewalkMat = track(
    new THREE.MeshStandardMaterial({
      map: sidewalkPBR.map,
      roughnessMap: sidewalkPBR.roughnessMap,
      normalMap: sidewalkPBR.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.84,
      metalness: 0.05,
      envMapIntensity: 1.05,
    }),
  );
  const curbMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb6c0cf, roughness: 0.72, metalness: 0.08 }),
  );
  const cyanStripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5ef0ff,
      emissive: 0x18d8ff,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  const swGeo = track(new THREE.BoxGeometry(6.8, 0.3, MISSION_CONFIG.arena.streetLength));
  const curbGeo = track(new THREE.BoxGeometry(0.42, 0.36, MISSION_CONFIG.arena.streetLength));
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(swGeo, sidewalkMat);
    sw.position.set(side * 14.4, 0.15, -25);
    sw.receiveShadow = true;
    root.add(sw);

    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(side * 11.15, 0.18, -25);
    curb.receiveShadow = true;
    curb.castShadow = true;
    root.add(curb);
  }

  // Stylized concrete curb bollards with glowing horizontal cyan LED slit (Image 1 foreground-left!)
  const bollardShape = new THREE.Shape();
  bollardShape.moveTo(-0.55, 0);
  bollardShape.lineTo(0.55, 0);
  bollardShape.lineTo(0.38, 1.05);
  bollardShape.lineTo(-0.38, 1.05);
  bollardShape.closePath();
  const bollardGeo = track(
    new THREE.ExtrudeGeometry(bollardShape, {
      depth: 1.4,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  bollardGeo.center();
  for (const bz of [23.2, -1.5, -24.5]) {
    const bol = new THREE.Mesh(bollardGeo, curbMat);
    bol.position.set(-11.4, 0.72, bz);
    bol.castShadow = true;
    bol.receiveShadow = true;
    root.add(bol);

    const slit = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.14, 0.72)), cyanStripMat);
    slit.position.set(-10.88, 0.92, bz);
    root.add(slit);
  }

  // Ground apron
  const apron = new THREE.Mesh(
    track(new THREE.PlaneGeometry(210, 270)),
    track(new THREE.MeshStandardMaterial({ color: 0x5c677a, roughness: 0.95, metalness: 0 })),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.05, -35);
  root.add(apron);

  // 4. City Buildings with Blue (Left) & Warm Orange (Right) Curved Awnings, Corrugated Shutters, & Cyan Column Strips (Images 1 & 5)
  const bldgPBRs = [
    track(createBuildingConcretePBR(maxAnisotropy, '#95A2B4')),
    track(createBuildingConcretePBR(maxAnisotropy, '#8593A8')),
    track(createBuildingConcretePBR(maxAnisotropy, '#A3AEBF')),
  ];
  const bldgMats = bldgPBRs.map((pbr) =>
    track(
      new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: pbr.roughnessMap,
        roughness: 0.82,
        metalness: 0.06,
        envMapIntensity: 1.0,
      }),
    ),
  );
  const corniceMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6c7a90, roughness: 0.66, metalness: 0.14 }),
  );
  const pillarMat = track(
    new THREE.MeshStandardMaterial({ color: 0x8491a6, roughness: 0.72, metalness: 0.1 }),
  );
  const shutterTex = track(createShutterTexture(maxAnisotropy));
  const shutterMat = track(
    new THREE.MeshStandardMaterial({
      map: shutterTex.map,
      normalMap: shutterTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.52,
      metalness: 0.48,
      envMapIntensity: 1.25,
    }),
  );

  // Signature blue awnings on left side & warm sunset-orange awnings on right side (Image 1!)
  const blueAwningMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b72b5, roughness: 0.52, metalness: 0.14 }),
  );
  const orangeAwningMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd98a42, roughness: 0.52, metalness: 0.14 }),
  );
  const underLightCoolMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdff8ff,
      emissive: 0x8ce8ff,
      emissiveIntensity: 2.0,
    }),
  );
  const underLightWarmMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: 0xffbf72,
      emissiveIntensity: 2.0,
    }),
  );

  // Curved awning profile via ExtrudeGeometry
  const awningShape = new THREE.Shape();
  awningShape.moveTo(0, 0);
  awningShape.lineTo(1.25, 0);
  awningShape.quadraticCurveTo(1.2, 0.95, 0, 1.15);
  awningShape.closePath();

  const windowTransforms: Array<{
    pos: THREE.Vector3;
    rotY: number;
    sx: number;
    sy: number;
    warm: boolean;
  }> = [];

  const createBuildingBlock = (
    side: -1 | 1,
    zCenter: number,
    widthX: number,
    depthZ: number,
    heightY: number,
    matIdx: number,
    detailed: boolean,
  ) => {
    const parent = detailed ? root : farDecorGroup;
    const faceX = side * 16.0;
    const xPos = side * (16.0 + widthX * 0.5);

    const body = new THREE.Mesh(
      track(new THREE.BoxGeometry(widthX, heightY, depthZ)),
      bldgMats[matIdx % bldgMats.length],
    );
    body.position.set(xPos, heightY * 0.5, zCenter);
    body.castShadow = detailed;
    body.receiveShadow = true;
    parent.add(body);

    if (heightY > 18) {
      const pent = new THREE.Mesh(
        track(new THREE.BoxGeometry(widthX * 0.65, 2.5, depthZ * 0.58)),
        corniceMat,
      );
      pent.position.set(xPos + side * 0.6, heightY + 1.25, zCenter);
      parent.add(pent);
    }

    const cap = new THREE.Mesh(
      track(new THREE.BoxGeometry(widthX + 0.72, 0.65, depthZ + 0.72)),
      corniceMat,
    );
    cap.position.set(xPos, heightY + 0.32, zCenter);
    parent.add(cap);

    if (detailed) {
      // Heavy bevel overhang slab above ground-floor shops (Image 5)
      const canopy = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.55, 0.56, depthZ + 0.28)),
        corniceMat,
      );
      canopy.position.set(faceX - side * 0.6, 4.75, zCenter);
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      parent.add(canopy);

      // Corrugated rolled metal storefront shutter doors
      const shutter = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 3.6, depthZ - 2.0)),
        shutterMat,
      );
      shutter.position.set(faceX + side * 0.04, 2.0, zCenter);
      parent.add(shutter);

      // Curved colored awnings (blue left, warm orange right) + under-awning light strips
      const bayCount = 2;
      const bayLen = (depthZ - 2.6) / bayCount;
      const awGeo = track(
        new THREE.ExtrudeGeometry(awningShape, {
          depth: bayLen - 0.8,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.04,
          bevelSegments: 2,
        }),
      );
      awGeo.center();
      const awMat = side === -1 ? blueAwningMat : orangeAwningMat;
      const uLightMat = side === -1 ? underLightCoolMat : underLightWarmMat;

      for (let bi = 0; bi < bayCount; bi++) {
        const bz = zCenter - (depthZ - 2.6) * 0.5 + (bi + 0.5) * bayLen;
        const aw = new THREE.Mesh(awGeo, awMat);
        aw.position.set(faceX - side * 0.68, 3.85, bz);
        if (side === 1) aw.rotation.y = Math.PI;
        aw.castShadow = true;
        parent.add(aw);

        const lightBar = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.28, 0.07, bayLen * 0.45)),
          uLightMat,
        );
        lightBar.position.set(faceX - side * 0.65, 3.24, bz);
        parent.add(lightBar);
      }

      // Ground-floor architectural pilasters + vertical glowing cyan column light strips (Image 5)
      const colCount = 3;
      const colGeo = track(new THREE.BoxGeometry(0.76, 4.5, 0.76));
      for (let ci = 0; ci < colCount; ci++) {
        const cz = zCenter - depthZ * 0.45 + (ci / (colCount - 1)) * depthZ * 0.9;
        const col = new THREE.Mesh(colGeo, pillarMat);
        col.position.set(faceX - side * 0.34, 2.25, cz);
        col.castShadow = true;
        col.receiveShadow = true;
        parent.add(col);

        if (ci === 0 || ci === colCount - 1) {
          const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 1.55, 0.16)), cyanStripMat);
          strip.position.set(faceX - side * 0.74, 2.55, cz);
          parent.add(strip);
        }
      }

      // Floor ledges
      for (let fy = 8.1; fy < heightY - 1.4; fy += 3.5) {
        const ledge = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.46, 0.28, depthZ + 0.18)),
          corniceMat,
        );
        ledge.position.set(faceX - side * 0.16, fy, zCenter);
        parent.add(ledge);
      }

      // Reflective upper story windows
      const cols = Math.max(3, Math.floor((depthZ - 2.0) / 2.4));
      const rows = Math.max(2, Math.floor((heightY - 5.8) / 3.5));
      const startZ = zCenter - ((cols - 1) * 2.35) / 2;
      for (let r = 0; r < rows; r++) {
        const wy = 6.35 + r * 3.5;
        for (let c = 0; c < cols; c++) {
          const wz = startZ + c * 2.35;
          windowTransforms.push({
            pos: new THREE.Vector3(faceX - side * 0.05, wy, wz),
            rotY: side === -1 ? Math.PI / 2 : -Math.PI / 2,
            sx: 1.55,
            sy: 2.05,
            warm: side === 1 || (r + c) % 4 === 0,
          });
        }
      }
    }
  };

  const blockSpecs: Array<{ z: number; d: number; hL: number; hR: number; detailed: boolean }> = [
    { z: 32, d: 13.5, hL: 18, hR: 19, detailed: true },
    { z: 16, d: 14.5, hL: 23, hR: 22, detailed: true },
    { z: -1, d: 13.5, hL: 28, hR: 25, detailed: true },
    { z: -18, d: 14.5, hL: 24, hR: 29, detailed: true },
    { z: -36, d: 14.5, hL: 27, hR: 24, detailed: true },
    { z: -56, d: 15.5, hL: 31, hR: 26, detailed: false },
    { z: -76, d: 16.5, hL: 26, hR: 34, detailed: false },
    { z: -98, d: 18, hL: 36, hR: 28, detailed: false },
    { z: -120, d: 20, hL: 30, hR: 38, detailed: false },
  ];

  blockSpecs.forEach((b, idx) => {
    createBuildingBlock(-1, b.z, 11 + (idx % 3) * 2, b.d, b.hL, idx, b.detailed);
    createBuildingBlock(1, b.z + 1.4, 11 + ((idx + 1) % 3) * 2, b.d, b.hR, idx + 1, b.detailed);
  });

  // Distant Futuristic Skybridge Arch & Sci-Fi Skyline Spires behind Boss (Image 5 silhouette!)
  const skylineMat = track(
    new THREE.MeshStandardMaterial({ color: 0x8f9db6, roughness: 0.78, metalness: 0.12 }),
  );
  const archSpan = new THREE.Mesh(track(new THREE.BoxGeometry(58, 3.2, 5.5)), skylineMat);
  archSpan.position.set(0, 32, -118);
  farDecorGroup.add(archSpan);
  const lowerSpan = new THREE.Mesh(track(new THREE.BoxGeometry(46, 2.2, 4.5)), skylineMat);
  lowerSpan.position.set(0, 17, -124);
  farDecorGroup.add(lowerSpan);

  [
    { x: -32, z: -126, w: 12, d: 12, h: 48 },
    { x: -16, z: -122, w: 5.5, d: 6, h: 40 },
    { x: 16, z: -122, w: 5.5, d: 6, h: 42 },
    { x: 26, z: -132, w: 8, d: 8, h: 56 },
    { x: 35, z: -128, w: 12, d: 12, h: 44 },
    { x: -24, z: -134, w: 6, d: 6, h: 52 },
  ].forEach((s) => {
    const tower = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h, s.d)), skylineMat);
    tower.position.set(s.x, s.h * 0.5, s.z);
    farDecorGroup.add(tower);
    // Tall thin spire antenna
    const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.5, 11, 6)), skylineMat);
    spire.position.set(s.x, s.h + 5.5, s.z);
    farDecorGroup.add(spire);
  });

  // Instanced textured windows
  if (windowTransforms.length > 0) {
    const winTex = track(createWindowGlassTexture(maxAnisotropy));
    const winInst = new THREE.InstancedMesh(
      track(new THREE.PlaneGeometry(1, 1)),
      track(new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.18, metalness: 0.66 })),
      windowTransforms.length,
    );
    const dummy = new THREE.Object3D();
    const coolTint = new THREE.Color('#C4DAF5');
    const warmTint = new THREE.Color('#FFD9B2');
    windowTransforms.forEach((w, i) => {
      dummy.position.copy(w.pos);
      dummy.rotation.set(0, w.rotY, 0);
      dummy.scale.set(w.sx, w.sy, 1);
      dummy.updateMatrix();
      winInst.setMatrixAt(i, dummy.matrix);
      winInst.setColorAt(i, w.warm ? warmTint : coolTint);
    });
    winInst.instanceMatrix.needsUpdate = true;
    if (winInst.instanceColor) winInst.instanceColor.needsUpdate = true;
    winInst.computeBoundingSphere();
    root.add(winInst);
  }

  // 5. Sleek Square-Head Street Lamps with Tapered Bases (Image 1!)
  const lampZCoords = [22, 6, -10, -26, -42, -58];
  const lampCount = lampZCoords.length * 2;
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x454f5e, roughness: 0.44, metalness: 0.62 }));
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffbe64,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
  );
  const baseGeo = track(new THREE.CylinderGeometry(0.18, 0.32, 1.35, 8));
  const poleGeo = track(new THREE.CylinderGeometry(0.1, 0.13, 7.2, 8));
  const armGeo = track(new THREE.BoxGeometry(1.9, 0.18, 0.32));
  const lensGeo = track(new THREE.BoxGeometry(1.35, 0.08, 0.24));

  const baseInst = new THREE.InstancedMesh(baseGeo, poleMat, lampCount);
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampCount);
  const lensInst = new THREE.InstancedMesh(lensGeo, lampGlowMat, lampCount);

  const dummy = new THREE.Object3D();
  let lIdx = 0;
  for (const z of lampZCoords) {
    for (const side of [-1, 1]) {
      dummy.position.set(side * 11.7, 0.95, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      baseInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(side * 11.7, 4.5, z);
      dummy.updateMatrix();
      poleInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(side * 10.9, 8.05, z);
      dummy.updateMatrix();
      armInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(side * 10.72, 7.93, z);
      dummy.updateMatrix();
      lensInst.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  [baseInst, poleInst, armInst, lensInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  });

  // 6. Right-Side Sand Tracked Cargo Crawler (EXACT match to Image 2 top-right & Image 5!)
  const crawler = buildConceptSandCrawler(maxAnisotropy, contactShadowTex, track);
  crawler.position.set(7.0, 0, 14.5);
  crawler.rotation.y = 0.09;
  root.add(crawler);

  // 7. Left-Side Red Off-Road Courier Pod (EXACT match to Image 2 bottom-left & Image 5!)
  const courier = buildConceptRedCourier(maxAnisotropy, contactShadowTex, track);
  courier.position.set(-7.3, 0, 16.2);
  courier.rotation.y = -0.26;
  root.add(courier);

  // 8. Concrete Tactical Barriers with Orange Diagonal Stripes (Image 1!)
  const barrierPBR = track(createBuildingConcretePBR(maxAnisotropy, '#959FAD'));
  const barrierMat = track(
    new THREE.MeshStandardMaterial({
      map: barrierPBR.map,
      roughnessMap: barrierPBR.roughnessMap,
      normalMap: barrierPBR.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.84,
      metalness: 0.05,
    }),
  );
  const orangeStripeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.45, metalness: 0.15 }),
  );

  const buildConcreteBarrier = (x: number, z: number, width: number, height: number) => {
    const g = new THREE.Group();
    const profile = new THREE.Shape();
    profile.moveTo(-0.78, 0);
    profile.lineTo(0.78, 0);
    profile.lineTo(0.58, height * 0.34);
    profile.lineTo(0.4, height);
    profile.lineTo(-0.4, height);
    profile.lineTo(-0.58, height * 0.34);
    profile.closePath();

    const bGeo = track(
      new THREE.ExtrudeGeometry(profile, {
        depth: width,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.06,
        bevelSegments: 2,
      }),
    );
    bGeo.center();
    bGeo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(bGeo, barrierMat);
    mesh.position.y = height * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    // Bold diagonal orange hazard bands on front & back faces (Image 1)
    for (const sx of [-width * 0.34, width * 0.34]) {
      for (const fz of [-0.56, 0.56]) {
        const stripe = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.32, height * 0.62, 0.06)),
          orangeStripeMat,
        );
        stripe.position.set(sx, height * 0.52, fz);
        stripe.rotation.z = sx < 0 ? 0.32 : -0.32;
        g.add(stripe);
      }
    }

    const sh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(width + 1.6, 2.8)).rotateX(-Math.PI / 2),
      track(new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.52 })),
    );
    sh.position.y = 0.022;
    g.add(sh);

    g.position.set(x, 0, z);
    root.add(g);
  };

  buildConcreteBarrier(5.4, 2.05, 3.8, 1.9);
  buildConcreteBarrier(6.7, -6.1, 3.6, 1.85);
  buildConcreteBarrier(-5.6, -14.4, 3.8, 1.9);
  buildConcreteBarrier(6.0, -18.2, 3.4, 1.72);

  // 9. Angled Concrete Slabs & Rubble Framing Playable Bounds & Far Boss Canyon (Image 1 & 5)
  const debrisMat = track(
    new THREE.MeshStandardMaterial({
      map: barrierPBR.map,
      roughnessMap: barrierPBR.roughnessMap,
      normalMap: barrierPBR.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: 0x8b97a8,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  const slabGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const rubbleGeo = track(new THREE.DodecahedronGeometry(1.0, 1));
  const rubblePlacements = [
    // Rear perimeter barricade
    { x: -8.6, z: 31.8, sx: 2.4, sy: 1.4, sz: 1.5, rx: 0.1, ry: 0.35, rz: 0.14, slab: true },
    { x: -3.2, z: 32.3, sx: 2.8, sy: 1.25, sz: 1.4, rx: -0.12, ry: -0.22, rz: -0.08, slab: false },
    { x: 2.8, z: 32.0, sx: 2.5, sy: 1.4, sz: 1.5, rx: 0.08, ry: 0.45, rz: 0.12, slab: true },
    { x: 8.3, z: 31.6, sx: 2.4, sy: 1.55, sz: 1.6, rx: -0.1, ry: -0.28, rz: -0.15, slab: false },
    // Far Boss canyon angled concrete slabs (Image 1 & 5)
    { x: -10.1, z: -34, sx: 2.8, sy: 2.4, sz: 1.15, rx: 0.25, ry: 0.55, rz: -0.38, slab: true },
    { x: -9.1, z: -39, sx: 3.3, sy: 2.7, sz: 1.25, rx: -0.18, ry: 0.42, rz: -0.45, slab: true },
    { x: -8.5, z: -43, sx: 2.6, sy: 2.2, sz: 2.2, rx: 0.2, ry: -0.4, rz: 0.15, slab: false },
    { x: 10.0, z: -35, sx: 2.8, sy: 2.5, sz: 1.15, rx: 0.22, ry: -0.52, rz: 0.36, slab: true },
    { x: 9.0, z: -40, sx: 3.3, sy: 2.8, sz: 1.25, rx: -0.16, ry: -0.38, rz: 0.44, slab: true },
    { x: 8.7, z: -44, sx: 2.6, sy: 2.2, sz: 2.1, rx: 0.14, ry: 0.32, rz: -0.12, slab: false },
    // Sparse curb rubble chunks (Image 5)
    { x: -9.8, z: 22.8, sx: 1.1, sy: 0.55, sz: 1.0, rx: 0.12, ry: 0.6, rz: 0.15, slab: false },
    { x: -10.2, z: 7.5, sx: 1.15, sy: 0.55, sz: 1.1, rx: 0.12, ry: 0.8, rz: 0.1, slab: false },
    { x: 10.1, z: -2.0, sx: 1.25, sy: 0.65, sz: 1.05, rx: -0.1, ry: -0.5, rz: 0.14, slab: false },
    { x: -10.1, z: -23.0, sx: 1.45, sy: 0.78, sz: 1.15, rx: 0.15, ry: 0.25, rz: -0.12, slab: true },
  ];

  rubblePlacements.forEach((r) => {
    const m = new THREE.Mesh(r.slab ? slabGeo : rubbleGeo, debrisMat);
    m.position.set(r.x, r.sy * 0.42, r.z);
    m.scale.set(r.sx, r.sy, r.sz);
    m.rotation.set(r.rx, r.ry, r.rz);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  });

  // 10. Grounded Relay Sockets A & B
  const socketA = buildSocketPad(
    'A',
    MISSION_CONFIG.sockets.A.x,
    MISSION_CONFIG.sockets.A.z,
    '#34E6FF',
    track,
  );
  const socketB = buildSocketPad(
    'B',
    MISSION_CONFIG.sockets.B.x,
    MISSION_CONFIG.sockets.B.z,
    '#38BDF8',
    track,
  );
  root.add(socketA.group);
  root.add(socketB.group);

  return {
    root,
    farDecorGroup,
    socketA,
    socketB,
    disposables,
  };
}

// EXACT concept sheet match: Sand Tracked Armored Cargo Crawler (Image 2 top-right & Image 5)
// Sloped armored sand hull, 3 heavy dark slate-blue structural ribs, cyan-mint front & side LEDs, no tank turret!
function buildConceptSandCrawler(
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();

  const sandPBR = track(createArmorPanelPBR(maxAnisotropy, '#D7BE94', 0.22));
  const sandMat = track(
    new THREE.MeshStandardMaterial({
      map: sandPBR.map,
      normalMap: sandPBR.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: sandPBR.roughnessMap,
      roughness: 0.46,
      metalness: 0.18,
      envMapIntensity: 1.25,
    }),
  );
  const slateBlueMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4a5d, roughness: 0.5, metalness: 0.42 }),
  );
  const treadMat = track(
    new THREE.MeshStandardMaterial({ color: 0x353b45, roughness: 0.86, metalness: 0.2 }),
  );
  const wheelTanMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb6a17c, roughness: 0.55, metalness: 0.25 }),
  );
  const wheelHubMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c6472, roughness: 0.42, metalness: 0.55 }),
  );
  const orangeCornerMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd97d2e, roughness: 0.48, metalness: 0.18 }),
  );
  const cyanLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x62ffe4,
      emissive: 0x26e8c8,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  // Soft grounded contact shadow
  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(6.6, 9.0)).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 })),
  );
  shadow.position.y = 0.024;
  g.add(shadow);

  // Chunky dark rubber-steel track assemblies on left & right sides
  const trackShape = new THREE.Shape();
  trackShape.moveTo(-2.7, 0.08);
  trackShape.lineTo(2.7, 0.08);
  trackShape.lineTo(3.45, 0.58);
  trackShape.lineTo(3.2, 1.15);
  trackShape.lineTo(-3.2, 1.15);
  trackShape.lineTo(-3.45, 0.58);
  trackShape.closePath();

  const trackGeo = track(
    new THREE.ExtrudeGeometry(trackShape, {
      depth: 1.12,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  trackGeo.center();
  trackGeo.rotateY(Math.PI / 2);

  const bigWheelGeo = track(new THREE.CylinderGeometry(0.47, 0.47, 1.24, 18));
  bigWheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 1.3, 14));
  hubGeo.rotateZ(Math.PI / 2);

  for (const sx of [-1.85, 1.85]) {
    const tread = new THREE.Mesh(trackGeo, treadMat);
    tread.position.set(sx, 0.62, 0);
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);

    // Sculpted side road wheels matching Image 2 & 5
    for (const wz of [-2.45, -1.2, 0, 1.2, 2.45]) {
      const w = new THREE.Mesh(bigWheelGeo, wheelTanMat);
      w.position.set(sx, 0.54, wz);
      g.add(w);
      const hub = new THREE.Mesh(hubGeo, wheelHubMat);
      hub.position.set(sx, 0.54, wz);
      g.add(hub);
    }
  }

  // Lower dark slate-blue armored under-chassis bumper
  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(3.35, 0.72, 6.7)), slateBlueMat);
  chassis.position.set(0, 1.12, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  // Main sloped sand armored cargo/cab body (EXACT silhouette from Image 2 top-right!)
  // Nose slopes cleanly down toward -Z, blocky armored rear cargo bay toward +Z
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-3.45, 0);
  bodyShape.lineTo(3.45, 0);
  bodyShape.lineTo(3.45, 1.48);
  bodyShape.lineTo(2.95, 1.72);
  bodyShape.lineTo(-1.25, 1.72);
  bodyShape.lineTo(-2.75, 1.18);
  bodyShape.lineTo(-3.45, 0.65);
  bodyShape.closePath();

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 3.38,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 3,
    }),
  );
  bodyGeo.center();
  bodyGeo.rotateY(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, sandMat);
  body.position.set(0, 2.08, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 3 Heavy Dark Slate-Blue Structural Roll-Cage Ribs wrapping over the cargo hull (Image 2!)
  for (const rz of [-0.65, 1.15, 2.85]) {
    const rib = new THREE.Mesh(track(new THREE.BoxGeometry(3.76, 1.88, 0.36)), slateBlueMat);
    rib.position.set(0, 2.1, rz);
    rib.castShadow = true;
    g.add(rib);
  }

  // Rear vertical vent louvers & orange corner bumper guards (Image 5)
  for (const vy of [1.85, 2.12, 2.38]) {
    const louver = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.11, 0.14)), slateBlueMat);
    louver.position.set(0, vy, 3.55);
    g.add(louver);
  }
  for (const sx of [-1.52, 1.52]) {
    const bumper = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.56, 0.72)), orangeCornerMat);
    bumper.position.set(sx, 1.45, 3.25);
    g.add(bumper);
  }

  // Signature glowing cyan-mint front LED headlights & side trim strips (Image 2 & 5!)
  for (const fx of [-1.05, 1.05]) {
    const headLight = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.16, 0.12)), cyanLedMat);
    headLight.position.set(fx, 1.44, -3.52);
    g.add(headLight);
  }
  for (const sx of [-1.84, 1.84]) {
    const sideLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.16, 0.92)), cyanLedMat);
    sideLed.position.set(sx, 1.58, 1.85);
    g.add(sideLed);
    const frontSideLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.14, 0.65)), cyanLedMat);
    frontSideLed.position.set(sx, 1.48, -1.6);
    g.add(frontSideLed);
  }

  return g;
}

// EXACT concept sheet match: Low Terracotta-Red Off-Road Courier Vehicle (Image 2 bottom-left & Image 5)
function buildConceptRedCourier(
  maxAnisotropy: number,
  shadowTex: THREE.Texture,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();

  const redPBR = track(createArmorPanelPBR(maxAnisotropy, '#BD4B3B', 0.2));
  const redBodyMat = track(
    new THREE.MeshStandardMaterial({
      map: redPBR.map,
      normalMap: redPBR.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: redPBR.roughnessMap,
      roughness: 0.42,
      metalness: 0.18,
      envMapIntensity: 1.25,
    }),
  );
  const sandTrimMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd8c3a2, roughness: 0.5, metalness: 0.14 }),
  );
  const slateDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x353e4c, roughness: 0.55, metalness: 0.42 }),
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2a303a, roughness: 0.88, metalness: 0.12 }),
  );
  const orangeGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffa042,
      emissive: 0xff6a1a,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    }),
  );

  // Contact shadow
  const shadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 5.8)).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.68 })),
  );
  shadow.position.y = 0.024;
  g.add(shadow);

  // Rugged lower dark skid chassis
  const under = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.42, 3.85)), slateDarkMat);
  under.position.y = 0.52;
  under.castShadow = true;
  g.add(under);

  // Sculpted chunky armored terracotta-red body (Image 2 bottom-left profile!)
  const carShape = new THREE.Shape();
  carShape.moveTo(-2.05, 0);
  carShape.lineTo(2.05, 0);
  carShape.lineTo(2.15, 0.72);
  carShape.lineTo(1.75, 1.02);
  carShape.lineTo(-0.55, 1.02);
  carShape.lineTo(-1.85, 0.72);
  carShape.lineTo(-2.12, 0.35);
  carShape.closePath();

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(carShape, {
      depth: 2.12,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.1,
      bevelSegments: 2,
    }),
  );
  bodyGeo.center();
  bodyGeo.rotateY(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, redBodyMat);
  body.position.y = 1.08;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Contrasting warm sand/cream sloped hood panel & wheel-arch fender flares (Image 2!)
  const hood = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.18, 2.05)), sandTrimMat);
  hood.position.set(0, 1.46, -0.78);
  hood.rotation.x = 0.14;
  g.add(hood);

  for (const sx of [-1.14, 1.14]) {
    const flare = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.2, 3.35)), sandTrimMat);
    flare.position.set(sx, 0.88, 0);
    g.add(flare);
  }

  // Twin dark-slate heavy roof grab handles (Image 2!)
  for (const rx of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.12, 1.45)), slateDarkMat);
    rail.position.set(rx, 1.72, 0.45);
    g.add(rail);
    for (const pz of [-0.15, 1.05]) {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.24, 0.16)), slateDarkMat);
      post.position.set(rx, 1.6, pz);
      g.add(post);
    }
  }

  // 4 chunky off-road rugged wheels with red inner rim rings & dark hubs (Image 2!)
  const tireGeo = track(new THREE.CylinderGeometry(0.54, 0.54, 0.62, 18));
  tireGeo.rotateZ(Math.PI / 2);
  const redRimGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.66, 14));
  redRimGeo.rotateZ(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 12));
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wy, wz] of [
    [-1.24, 0.54, 1.24],
    [1.24, 0.54, 1.24],
    [-1.24, 0.54, -1.24],
    [1.24, 0.54, -1.24],
  ]) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    g.add(tire);
    const rim = new THREE.Mesh(redRimGeo, redBodyMat);
    rim.position.set(wx, wy, wz);
    g.add(rim);
    const hub = new THREE.Mesh(hubGeo, slateDarkMat);
    hub.position.set(wx, wy, wz);
    g.add(hub);
  }

  // Glowing warm-orange front LED visor strip + lower bumper lights + rear lightbar (Image 2!)
  const frontVisor = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.16, 0.12)), orangeGlowMat);
  frontVisor.position.set(0, 0.94, -2.18);
  g.add(frontVisor);

  for (const bx of [-0.62, 0.62]) {
    const lowLight = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.12, 0.12)), orangeGlowMat);
    lowLight.position.set(bx, 0.54, -2.02);
    g.add(lowLight);
  }

  const rearBar = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 0.16, 0.12)), orangeGlowMat);
  rearBar.position.set(0, 1.12, 2.2);
  g.add(rearBar);

  return g;
}

export function buildSocketPad(
  label: 'A' | 'B',
  x: number,
  z: number,
  accentHex: string,
  track: <T extends { dispose: () => void }>(item: T) => T,
): SocketVisual {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const pad = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.72, 1.98, 0.12, 8)),
    track(new THREE.MeshStandardMaterial({ color: 0x374354, roughness: 0.48, metalness: 0.62 })),
  );
  pad.position.y = 0.06;
  pad.receiveShadow = true;
  group.add(pad);

  const ringMat = track(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const ringMesh = new THREE.Mesh(
    track(new THREE.RingGeometry(1.86, 2.26, 36)).rotateX(-Math.PI / 2),
    ringMat,
  );
  ringMesh.position.y = 0.065;
  group.add(ringMesh);

  const labelTex = track(createSocketLabelTexture(label, accentHex));
  const emblem = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.55, 2.55)).rotateX(-Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    ),
  );
  emblem.position.y = 0.126;
  group.add(emblem);

  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const beaconMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.85, 1.5, 8.2, 20, 1, true)),
    beaconMat,
  );
  beaconMesh.position.y = 4.15;
  group.add(beaconMesh);

  return { group, ringMesh, beaconMesh, ringMat, beaconMat };
}
