import * as THREE from 'three';
import {
  createArmoredVehicle,
  createDestructibleCrate,
  createFloodlightTower,
  createFuelBarrel,
  createJerseyBarrier,
  createRadarDish,
  createReconUavDrone,
  createShippingContainer,
  createWatchtower,
} from './models';
import type { MaterialTextures } from './textures';
import type { Aabb2D } from './types';

export interface ExplosiveBarrel {
  id: number;
  mesh: THREE.Group;
  colliderMesh: THREE.Mesh;
  x: number;
  z: number;
  hp: number;
  exploded: boolean;
}

export interface DestructibleCrate {
  id: number;
  mesh: THREE.Group;
  colliderMesh: THREE.Mesh;
  box: Aabb2D;
  x: number;
  z: number;
  hp: number;
  destroyed: boolean;
}

export interface ArenaWorld {
  colliders: Aabb2D[];
  obstacleRayTargets: THREE.Object3D[];
  barrels: ExplosiveBarrel[];
  destructibleCrates: DestructibleCrate[];
  spawnPoints: { x: number; z: number }[];
  uavDrone: THREE.Group;
  radarDish: THREE.Group;
  dustPoints: THREE.Points;
  setChapterAtmosphere: (chapter: number) => void;
  dispose: () => void;
}

export function buildTacticalArena(
  scene: THREE.Scene,
  textures: MaterialTextures,
  isSoftwareGl: boolean,
): ArenaWorld {
  const colliders: Aabb2D[] = [];
  const obstacleRayTargets: THREE.Object3D[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const destructibleCrates: DestructibleCrate[] = [];
  const floodlightCones: THREE.Mesh[] = [];

  // 1. Golden-hour tactical dusk sky dome + matching horizon haze fog
  const horizonColor = new THREE.Color(0xd2a374);
  scene.background = horizonColor;
  scene.fog = new THREE.FogExp2(0xd2a374, 0.0102);

  const skyGeo = new THREE.SphereGeometry(180, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x284364) },
      midColor: { value: new THREE.Color(0x7c8594) },
      bottomColor: { value: horizonColor },
      sunDir: { value: new THREE.Vector3(28, 22, -45).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.22, 0.78, h));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.78, 0.48) * pow(sunAmt, 24.0) * 0.55;
        col += vec3(1.0, 0.92, 0.78) * pow(sunAmt, 240.0) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  const hemi = new THREE.HemisphereLight(0x9fc2ea, 0x6b533b, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffdfb0, 2.4);
  sun.position.set(28, 36, -24);
  if (!isSoftwareGl) {
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 115;
    const d = 44;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(0x78aee6, 0.62);
  rimLight.position.set(-26, 18, 28);
  scene.add(rimLight);

  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0xa48966,
    roughness: 0.94,
    metalness: 0.02,
  });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.03;
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  const courtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.groundMap,
    bumpMap: textures.groundBump,
    bumpScale: 0.035,
    roughness: 0.85,
    metalness: 0.06,
  });
  const courtyard = new THREE.Mesh(new THREE.PlaneGeometry(78, 78), courtMat);
  courtyard.rotation.x = -Math.PI / 2;
  courtyard.position.y = 0;
  courtyard.receiveShadow = true;
  scene.add(courtyard);
  obstacleRayTargets.push(courtyard);

  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.76,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const padRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.65, 32), lineMat);
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(0, 0.02, 0);
  scene.add(padRing);

  const padHBar1 = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3.6), lineMat);
  padHBar1.rotation.x = -Math.PI / 2;
  padHBar1.position.set(-1.1, 0.02, 0);
  scene.add(padHBar1);
  const padHBar2 = padHBar1.clone();
  padHBar2.position.set(1.1, 0.02, 0);
  scene.add(padHBar2);
  const padHCross = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.45), lineMat);
  padHCross.rotation.x = -Math.PI / 2;
  padHCross.position.set(0, 0.02, 0);
  scene.add(padHCross);

  const registerBox = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    rayMesh: THREE.Object3D,
    label?: string,
  ) => {
    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      height: h,
      label,
    });
    obstacleRayTargets.push(rayMesh);
  };

  // 2. Shipping Containers
  const containerDefs: {
    x: number;
    z: number;
    rotY: number;
    color: number;
  }[] = [
    { x: -13, z: 4, rotY: 0, color: 0x4b5d44 },
    { x: 14, z: -3, rotY: 0, color: 0x8b3a2b },
    { x: -16, z: -18, rotY: Math.PI / 2, color: 0x3b4d5e },
    { x: 15, z: 16, rotY: Math.PI / 2, color: 0x7c6848 },
    { x: 0, z: -22, rotY: Math.PI / 2, color: 0x4b5d44 },
  ];

  for (const c of containerDefs) {
    const mesh = createShippingContainer(c.color, textures, isSoftwareGl);
    mesh.position.set(c.x, 0, c.z);
    mesh.rotation.y = c.rotY;
    scene.add(mesh);

    const isRotated = Math.abs(Math.sin(c.rotY)) > 0.7;
    const w = isRotated ? 6.2 : 2.6;
    const d = isRotated ? 2.6 : 6.2;
    registerBox(c.x, c.z, w, d, 2.7, mesh, 'container');
  }

  // 3. Central Armored Vehicle
  const jeep = createArmoredVehicle(textures, isSoftwareGl);
  jeep.position.set(-2.5, 0, -2.5);
  jeep.rotation.y = 0.35;
  scene.add(jeep);
  registerBox(-2.5, -2.5, 3.2, 5.2, 2.3, jeep, 'vehicle');

  // 4. Two Watchtowers + Radar Dish
  const towerPositions: [number, number][] = [
    [-25, -24],
    [25, -20],
  ];
  for (const [tx, tz] of towerPositions) {
    const tower = createWatchtower(textures, isSoftwareGl);
    tower.position.set(tx, 0, tz);
    scene.add(tower);
    registerBox(tx, tz, 3.4, 3.4, 6.2, tower, 'watchtower');
  }

  const radarDish = createRadarDish();
  radarDish.position.set(-25, 6.3, -24);
  scene.add(radarDish);

  // 5. Floodlight Towers + Night-Ops Volumetric Beam Cones
  const coneGeo = new THREE.ConeGeometry(7.2, 9.5, 16, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a0,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const floodSpots: { x: number; z: number; rotY: number }[] = [
    { x: -33, z: 28, rotY: 2.3 },
    { x: 33, z: 28, rotY: -2.3 },
  ];
  for (const f of floodSpots) {
    const tower = createFloodlightTower(isSoftwareGl);
    tower.position.set(f.x, 0, f.z);
    tower.rotation.y = f.rotY;
    scene.add(tower);
    registerBox(f.x, f.z, 1.0, 1.0, 8.5, tower, 'floodlight');

    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(f.x * 0.86, 4.4, f.z * 0.86);
    cone.visible = false;
    scene.add(cone);
    floodlightCones.push(cone);
  }

  // 6. Jersey Barriers + Static Crate Stacks
  const barrierDefs: { x: number; z: number; rotY: number }[] = [
    { x: 5.5, z: 10.5, rotY: 0 },
    { x: -6.5, z: 12.0, rotY: 0.15 },
    { x: 7.5, z: -11.5, rotY: -0.2 },
    { x: -7.5, z: -10.5, rotY: 0.2 },
    { x: -24, z: 11, rotY: Math.PI / 2 },
    { x: 24, z: 3, rotY: Math.PI / 2 },
  ];
  for (const b of barrierDefs) {
    const barrier = createJerseyBarrier(textures, isSoftwareGl);
    barrier.position.set(b.x, 0, b.z);
    barrier.rotation.y = b.rotY;
    scene.add(barrier);
    const rotated = Math.abs(Math.sin(b.rotY)) > 0.7;
    registerBox(b.x, b.z, rotated ? 0.92 : 4.0, rotated ? 4.0 : 0.92, 1.26, barrier, 'barrier');
  }

  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.crateMap,
    roughness: 0.86,
    metalness: 0.04,
  });
  const crateClusters: [number, number][] = [
    [10, 6],
    [-10.5, -5],
    [6.2, 17],
    [-21, -8],
    [21, -10],
  ];
  for (const [cx, cz] of crateClusters) {
    const cluster = new THREE.Group();
    cluster.position.set(cx, 0, cz);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 1.4), crateMat);
    c1.position.set(0, 0.65, 0);
    c1.castShadow = !isSoftwareGl;
    c1.receiveShadow = true;
    cluster.add(c1);

    const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.1), crateMat);
    c2.position.set(1.25, 0.5, 0.25);
    c2.rotation.y = 0.25;
    c2.castShadow = !isSoftwareGl;
    c2.receiveShadow = true;
    cluster.add(c2);

    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), crateMat);
    c3.position.set(0.15, 1.77, 0);
    c3.rotation.y = -0.3;
    c3.castShadow = !isSoftwareGl;
    c3.receiveShadow = true;
    cluster.add(c3);

    scene.add(cluster);
    registerBox(cx + 0.45, cz + 0.1, 2.7, 1.6, 2.2, cluster, 'crate');
  }

  // Interactive Destructible Supply Crates (shoot to break for ammo/medkit drops!)
  const supplyCrateCoords: [number, number][] = [
    [3.8, 13.8],
    [-8.2, 9.2],
    [11.2, -7.8],
    [-12.5, -12.5],
    [4.5, -16.5],
  ];
  supplyCrateCoords.forEach(([sx, sz], idx) => {
    const { group, colliderMesh } = createDestructibleCrate(textures, isSoftwareGl);
    group.position.set(sx, 0, sz);
    scene.add(group);
    colliderMesh.userData = { crateId: idx };
    const box: Aabb2D = {
      minX: sx - 0.6,
      maxX: sx + 0.6,
      minZ: sz - 0.6,
      maxZ: sz + 0.6,
      height: 1.15,
      label: `supply_crate_${idx}`,
    };
    colliders.push(box);
    destructibleCrates.push({
      id: idx,
      mesh: group,
      colliderMesh,
      box,
      x: sx,
      z: sz,
      hp: 45,
      destroyed: false,
    });
  });

  // 7. Shootable Explosive Fuel Barrels
  const barrelCoords: [number, number][] = [
    [-8.5, 4.5],
    [9.5, -2.5],
    [-4.5, -14.5],
    [12.0, 11.5],
    [-18.0, 14.0],
    [18.5, -14.5],
  ];
  const barrelHitMat = new THREE.MeshBasicMaterial({ visible: false });
  barrelCoords.forEach(([bx, bz], idx) => {
    const mesh = createFuelBarrel(isSoftwareGl);
    mesh.position.set(bx, 0, bz);
    scene.add(mesh);

    const colliderMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 1.3, 8),
      barrelHitMat,
    );
    colliderMesh.position.set(bx, 0.65, bz);
    colliderMesh.layers.set(1);
    colliderMesh.userData = { barrelId: idx };
    scene.add(colliderMesh);

    barrels.push({
      id: idx,
      mesh,
      colliderMesh,
      x: bx,
      z: bz,
      hp: 45,
      exploded: false,
    });
  });

  // 8. Perimeter Concrete Walls + Canyon Cliffs
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x827868,
    roughness: 0.9,
    metalness: 0.05,
  });
  const wallGeo = new THREE.BoxGeometry(10, 3.2, 1.4);
  const wallCount = 32;
  const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
  wallInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let wi = 0;
  for (let side = 0; side < 4; side++) {
    for (let k = -3; k <= 4; k++) {
      if (wi >= wallCount) break;
      const offset = k * 10 - 5;
      if (side === 0) {
        dummy.position.set(offset, 1.6, -39);
        dummy.rotation.y = 0;
      } else if (side === 1) {
        dummy.position.set(offset, 1.6, 39);
        dummy.rotation.y = 0;
      } else if (side === 2) {
        dummy.position.set(-39, 1.6, offset);
        dummy.rotation.y = Math.PI / 2;
      } else {
        dummy.position.set(39, 1.6, offset);
        dummy.rotation.y = Math.PI / 2;
      }
      dummy.updateMatrix();
      wallInst.setMatrixAt(wi++, dummy.matrix);
    }
  }
  wallInst.computeBoundingSphere();
  scene.add(wallInst);
  obstacleRayTargets.push(wallInst);

  const rockGeo = new THREE.DodecahedronGeometry(6.5, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x9b7a58,
    roughness: 0.95,
    metalness: 0.02,
    flatShading: true,
  });
  const rockCount = 28;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const tint = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.09;
    const dist = 54 + (i % 4) * 11;
    dummy.position.set(Math.cos(angle) * dist, 1.5 + (i % 3) * 2.2, Math.sin(angle) * dist);
    dummy.rotation.set((i * 0.4) % 1, angle, (i * 0.25) % 0.5);
    const sx = 1.2 + (i % 5) * 0.35;
    const sy = 0.8 + (i % 4) * 0.55;
    const sz = 1.1 + ((i + 2) % 4) * 0.35;
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);

    const shade = 0.85 + (i % 5) * 0.06;
    tint.setRGB(shade, shade * 0.93, shade * 0.84);
    rockInst.setColorAt(i, tint);
  }
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 9. Overhead Recon UAV Drone
  const uavDrone = createReconUavDrone();
  uavDrone.position.set(0, 26, 0);
  scene.add(uavDrone);

  // 10. Atmospheric dust motes
  const dustCount = 64;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 68;
    dustPositions[i * 3 + 1] = 0.8 + Math.random() * 7.5;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 68;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffe2b0,
    size: 0.16,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  const spawnPoints = [
    { x: -28, z: -28 },
    { x: 0, z: -31 },
    { x: 28, z: -28 },
    { x: -31, z: -4 },
    { x: 31, z: -5 },
    { x: -29, z: 22 },
    { x: 29, z: 24 },
  ];

  const setChapterAtmosphere = (chapter: number) => {
    const fog = scene.fog as THREE.FogExp2;
    const isNight = chapter >= 5;
    for (const cone of floodlightCones) {
      cone.visible = isNight;
    }

    if (isNight) {
      // Chapter 5: Night Operations ("XƏNCƏRİN SONU")
      horizonColor.setHex(0x202d42);
      skyMat.uniforms.topColor.value.setHex(0x070c14);
      skyMat.uniforms.midColor.value.setHex(0x162438);
      skyMat.uniforms.bottomColor.value.copy(horizonColor);
      fog.color.copy(horizonColor);
      fog.density = 0.0122;
      sun.color.setHex(0x8cb8ff);
      sun.intensity = 1.05;
      hemi.color.setHex(0x4b70a2);
      hemi.groundColor.setHex(0x1b1e24);
      hemi.intensity = 0.68;
      rimLight.color.setHex(0xf59e0b);
      rimLight.intensity = 0.82;
      courtMat.color.setHex(0xcbd5e1);
      outerGroundMat.color.setHex(0x525c6b);
      dustMat.color.setHex(0x93c5fd);
    } else if (chapter >= 3) {
      // Chapter 3-4: Burnt-Amber Industrial Dust Storm Dusk
      horizonColor.setHex(0xb46d48);
      skyMat.uniforms.topColor.value.setHex(0x1f283b);
      skyMat.uniforms.midColor.value.setHex(0x6d5753);
      skyMat.uniforms.bottomColor.value.copy(horizonColor);
      fog.color.copy(horizonColor);
      fog.density = 0.0128;
      sun.color.setHex(0xffb570);
      sun.intensity = 2.05;
      hemi.color.setHex(0x88a2c4);
      hemi.groundColor.setHex(0x5d432e);
      hemi.intensity = 0.85;
      rimLight.color.setHex(0x78aee6);
      rimLight.intensity = 0.66;
      courtMat.color.setHex(0xf5d6ba);
      outerGroundMat.color.setHex(0x8c6848);
      dustMat.color.setHex(0xffb878);
    } else {
      // Chapter 1-2: Golden-Hour Dawn
      horizonColor.setHex(0xd2a374);
      skyMat.uniforms.topColor.value.setHex(0x284364);
      skyMat.uniforms.midColor.value.setHex(0x7c8594);
      skyMat.uniforms.bottomColor.value.copy(horizonColor);
      fog.color.copy(horizonColor);
      fog.density = 0.0102;
      sun.color.setHex(0xffdfb0);
      sun.intensity = 2.4;
      hemi.color.setHex(0x9fc2ea);
      hemi.groundColor.setHex(0x6b533b);
      hemi.intensity = 0.95;
      rimLight.color.setHex(0x78aee6);
      rimLight.intensity = 0.62;
      courtMat.color.setHex(0xffffff);
      outerGroundMat.color.setHex(0xa48966);
      dustMat.color.setHex(0xffe2b0);
    }
  };

  return {
    colliders,
    obstacleRayTargets,
    barrels,
    destructibleCrates,
    spawnPoints,
    uavDrone,
    radarDish,
    dustPoints,
    setChapterAtmosphere,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      outerGroundMat.dispose();
      courtMat.dispose();
      lineMat.dispose();
      crateMat.dispose();
      coneGeo.dispose();
      coneMat.dispose();
      barrelHitMat.dispose();
      wallMat.dispose();
      rockMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
    },
  };
}
