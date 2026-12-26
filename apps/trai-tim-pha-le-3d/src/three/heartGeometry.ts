import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HeartTheme } from '../types/game';

export interface HeartRig {
  root: THREE.Group;
  heartBodyGroup: THREE.Group;
  outerShell: THREE.Mesh;
  innerCore: THREE.Mesh;
  crownCollar: THREE.Mesh;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  ringDiamonds: THREE.InstancedMesh;
  hitProxy: THREE.Mesh;
  pedestalGroup: THREE.Group;
  coreLight: THREE.PointLight;
  outerMaterial: THREE.MeshPhysicalMaterial;
  innerMaterial: THREE.MeshStandardMaterial;
  metalMaterial: THREE.MeshPhysicalMaterial;
  pedestalGlowRing: THREE.Mesh;
  dispose: () => void;
}

function createHeartShape(scale = 1): THREE.Shape {
  const s = scale;
  const shape = new THREE.Shape();
  // Classic balanced heart curve upright (+Y up)
  shape.moveTo(0, 0.35 * s);
  shape.bezierCurveTo(0.05 * s, 0.72 * s, 0.58 * s, 0.92 * s, 0.92 * s, 0.58 * s);
  shape.bezierCurveTo(1.25 * s, 0.24 * s, 1.08 * s, -0.34 * s, 0.56 * s, -0.74 * s);
  shape.bezierCurveTo(0.32 * s, -0.92 * s, 0.08 * s, -1.06 * s, 0, -1.16 * s);
  shape.bezierCurveTo(-0.08 * s, -1.06 * s, -0.32 * s, -0.92 * s, -0.56 * s, -0.74 * s);
  shape.bezierCurveTo(-1.08 * s, -0.34 * s, -1.25 * s, 0.24 * s, -0.92 * s, 0.58 * s);
  shape.bezierCurveTo(-0.58 * s, 0.92 * s, -0.05 * s, 0.72 * s, 0, 0.35 * s);
  return shape;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEngravedRingTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b1019';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 2;
    for (let x = 0; x < width; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x, 42);
      ctx.stroke();

      if (x % 64 === 0) {
        ctx.beginPath();
        ctx.arc(x + 8, height * 0.58, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createHeartRig(
  theme: HeartTheme,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): HeartRig {
  const root = new THREE.Group();
  const heartBodyGroup = new THREE.Group();
  heartBodyGroup.position.y = 0.35;
  root.add(heartBodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Primary Silhouette: Sculpted Beveled 3D Crystal Heart Shell
  const outerShape = createHeartShape(1.0);
  const rawOuterGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.32,
    bevelSize: 0.24,
    bevelSegments: 10,
    curveSegments: 32,
  });
  rawOuterGeo.center();
  const outerGeo = mergeVertices(rawOuterGeo);
  rawOuterGeo.dispose();
  outerGeo.computeVertexNormals();
  disposables.push(outerGeo);

  const outerMaterial = new THREE.MeshPhysicalMaterial({
    color: theme.primaryHex,
    emissive: theme.emissiveHex,
    emissiveIntensity: 0.32,
    roughness: 0.12,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    iridescence: 0.65,
    iridescenceIOR: 1.45,
    ior: 1.78,
    thickness: 1.6,
    transmission: isSoftwareGl ? 0 : 0.58,
    transparent: true,
    opacity: isSoftwareGl ? 0.88 : 0.96,
    attenuationColor: new THREE.Color(theme.primaryHex),
    attenuationDistance: 1.4,
  });
  disposables.push(outerMaterial);

  const outerShell = new THREE.Mesh(outerGeo, outerMaterial);
  outerShell.castShadow = !isSoftwareGl;
  outerShell.receiveShadow = true;
  heartBodyGroup.add(outerShell);

  // 2. Secondary Inner Faceted Heart Gem Core
  const innerShape = createHeartShape(0.56);
  const innerGeo = new THREE.ExtrudeGeometry(innerShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.12,
    bevelSegments: 3,
    curveSegments: 16,
  });
  innerGeo.center();
  innerGeo.computeVertexNormals();
  disposables.push(innerGeo);

  const innerMaterial = new THREE.MeshStandardMaterial({
    color: theme.accentMetalHex,
    emissive: theme.primaryHex,
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.88,
    flatShading: true,
  });
  disposables.push(innerMaterial);

  const innerCore = new THREE.Mesh(innerGeo, innerMaterial);
  heartBodyGroup.add(innerCore);

  // 3. Filigree Crown & Tip Finial (LatheGeometry)
  const collarPoints = [
    new THREE.Vector2(0.0, -0.22),
    new THREE.Vector2(0.14, -0.18),
    new THREE.Vector2(0.08, -0.05),
    new THREE.Vector2(0.22, 0.05),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.0, 0.14),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPoints, 32);
  disposables.push(collarGeo);

  const metalMaterial = new THREE.MeshPhysicalMaterial({
    color: theme.accentMetalHex,
    roughness: 0.2,
    metalness: 0.94,
    clearcoat: 0.5,
    anisotropy: 0.8,
  });
  disposables.push(metalMaterial);

  const crownCollar = new THREE.Mesh(collarGeo, metalMaterial);
  crownCollar.position.set(0, -1.28, 0);
  crownCollar.castShadow = !isSoftwareGl;
  heartBodyGroup.add(crownCollar);

  // 4 & 5. Orbiting Gimbal Halo Rings + Instanced Diamond Studs
  const ringOuterGeo = new THREE.TorusGeometry(1.62, 0.022, 16, 96);
  const ringInnerGeo = new THREE.TorusGeometry(1.42, 0.016, 14, 80);
  disposables.push(ringOuterGeo, ringInnerGeo);

  const ringOuter = new THREE.Mesh(ringOuterGeo, metalMaterial);
  ringOuter.rotation.set(Math.PI * 0.36, 0.25, 0.1);
  heartBodyGroup.add(ringOuter);

  const ringInner = new THREE.Mesh(ringInnerGeo, metalMaterial);
  ringInner.rotation.set(-Math.PI * 0.32, -0.4, 0.3);
  heartBodyGroup.add(ringInner);

  const diamondGeo = new THREE.OctahedronGeometry(0.055, 0);
  const diamondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: theme.primaryHex,
    emissiveIntensity: 0.85,
    roughness: 0.08,
    metalness: 0.25,
  });
  disposables.push(diamondGeo, diamondMat);

  const studCount = 16;
  const ringDiamonds = new THREE.InstancedMesh(diamondGeo, diamondMat, studCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < studCount; i++) {
    const angle = (i / studCount) * Math.PI * 2;
    dummy.position.set(Math.cos(angle) * 1.62, Math.sin(angle) * 1.62, 0);
    dummy.rotation.set(angle, angle * 0.5, 0);
    dummy.scale.setScalar(i % 2 === 0 ? 1.15 : 0.72);
    dummy.updateMatrix();
    ringDiamonds.setMatrixAt(i, dummy.matrix);
  }
  ringDiamonds.instanceMatrix.needsUpdate = true;
  ringDiamonds.computeBoundingSphere();
  ringOuter.add(ringDiamonds);

  // Inner core light
  const coreLight = new THREE.PointLight(theme.primaryHex, 3.2, 8, 1.8);
  coreLight.position.set(0, 0, 0.35);
  heartBodyGroup.add(coreLight);

  // Invisible Collision Proxy on layer 1 for effortless raycasting
  const proxyGeo = new THREE.SphereGeometry(1.45, 16, 12);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(proxyGeo, proxyMat);
  const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
  hitProxy.layers.set(1);
  hitProxy.userData.isHeartTarget = true;
  heartBodyGroup.add(hitProxy);

  // 6. Grounded Shrine Pedestal beneath the floating heart
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(0, -1.78, 0);
  root.add(pedestalGroup);

  const ringTexture = createEngravedRingTexture();
  ringTexture.anisotropy = maxAnisotropy;
  disposables.push(ringTexture);

  const baseStoneGeo = new THREE.CylinderGeometry(2.1, 2.35, 0.24, 48);
  const baseStoneMat = new THREE.MeshStandardMaterial({
    map: ringTexture,
    color: 0x261522,
    roughness: 0.78,
    metalness: 0.12,
  });
  disposables.push(baseStoneGeo, baseStoneMat);

  const baseStone = new THREE.Mesh(baseStoneGeo, baseStoneMat);
  baseStone.position.y = 0.12;
  baseStone.receiveShadow = true;
  pedestalGroup.add(baseStone);

  const mirrorDiscGeo = new THREE.CylinderGeometry(1.65, 1.65, 0.04, 48);
  const mirrorDiscMat = new THREE.MeshStandardMaterial({
    color: 0x160a14,
    roughness: 0.16,
    metalness: 0.82,
  });
  disposables.push(mirrorDiscGeo, mirrorDiscMat);

  const mirrorDisc = new THREE.Mesh(mirrorDiscGeo, mirrorDiscMat);
  mirrorDisc.position.y = 0.25;
  mirrorDisc.receiveShadow = true;
  pedestalGroup.add(mirrorDisc);

  const glowRingGeo = new THREE.TorusGeometry(1.74, 0.025, 12, 72);
  const glowRingMat = new THREE.MeshStandardMaterial({
    color: theme.accentMetalHex,
    emissive: theme.primaryHex,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.9,
  });
  disposables.push(glowRingGeo, glowRingMat);

  const pedestalGlowRing = new THREE.Mesh(glowRingGeo, glowRingMat);
  pedestalGlowRing.rotation.x = Math.PI / 2;
  pedestalGlowRing.position.y = 0.265;
  pedestalGroup.add(pedestalGlowRing);

  // Soft radial contact shadow directly beneath pedestal
  const shadowTex = createContactShadowTexture();
  disposables.push(shadowTex);
  const contactGeo = new THREE.PlaneGeometry(6.2, 6.2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });
  disposables.push(contactGeo, contactMat);

  const contactPlane = new THREE.Mesh(contactGeo, contactMat);
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = -0.01;
  pedestalGroup.add(contactPlane);

  return {
    root,
    heartBodyGroup,
    outerShell,
    innerCore,
    crownCollar,
    ringOuter,
    ringInner,
    ringDiamonds,
    hitProxy,
    pedestalGroup,
    coreLight,
    outerMaterial,
    innerMaterial,
    metalMaterial,
    pedestalGlowRing,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
