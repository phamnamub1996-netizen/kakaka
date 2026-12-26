import * as THREE from 'three';
import { HeartTheme } from '../types/game';

const SPARKLE_COUNT = 720;
const SHARD_COUNT = 128;
const AMBIENT_COUNT = 260;

interface ParticleData {
  pos: Float32Array;
  homePos: Float32Array;
  vel: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
  speeds: Float32Array;
  caught: Uint8Array;
}

interface ShardData {
  pos: Float32Array;
  homePos: Float32Array;
  vel: Float32Array;
  rot: Float32Array;
  rotVel: Float32Array;
  scales: Float32Array;
}

function sampleHeartVolume(out: THREE.Vector3): void {
  // Parametric heart silhouette in XY with volumetric Z depth
  const t = Math.random() * Math.PI * 2;
  const r = Math.pow(Math.random(), 0.45);
  const hx = 16 * Math.pow(Math.sin(t), 3);
  const hy =
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t);

  out.set(
    (hx / 15.5) * r * 1.05,
    ((hy + 2.2) / 15.5) * r * 1.05 + 0.35,
    (Math.random() - 0.5) * 0.65 * (1 - r * 0.35)
  );
}

export class HeartParticleSystem {
  public readonly group = new THREE.Group();
  private sparklePoints: THREE.Points;
  private sparkleGeo: THREE.BufferGeometry;
  private sparkleMat: THREE.ShaderMaterial;
  private shardMesh: THREE.InstancedMesh;
  private shardGeo: THREE.BufferGeometry;
  private shardMat: THREE.MeshPhysicalMaterial;
  private ambientMesh: THREE.InstancedMesh;
  private ambientGeo: THREE.BufferGeometry;
  private ambientMat: THREE.MeshBasicMaterial;
  private shockwaveRing: THREE.Mesh;
  private shockwaveMat: THREE.MeshBasicMaterial;

  private pData: ParticleData;
  private sData: ShardData;
  private ambientOffsets: Float32Array;
  private exploded = false;
  private explosionAge = 0;
  private reforming = false;
  private shockwaveProgress = 1;
  private theme: HeartTheme;

  // Zero-GC scratch objects
  private readonly _v = new THREE.Vector3();
  private readonly _home = new THREE.Vector3();
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();

  constructor(theme: HeartTheme) {
    this.theme = theme;

    // 1. 720 Sparkling Starlight Particles (ShaderMaterial)
    this.pData = {
      pos: new Float32Array(SPARKLE_COUNT * 3),
      homePos: new Float32Array(SPARKLE_COUNT * 3),
      vel: new Float32Array(SPARKLE_COUNT * 3),
      colors: new Float32Array(SPARKLE_COUNT * 3),
      sizes: new Float32Array(SPARKLE_COUNT),
      phases: new Float32Array(SPARKLE_COUNT),
      speeds: new Float32Array(SPARKLE_COUNT),
      caught: new Uint8Array(SPARKLE_COUNT),
    };

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      sampleHeartVolume(this._v);
      this.pData.homePos[i * 3] = this._v.x;
      this.pData.homePos[i * 3 + 1] = this._v.y;
      this.pData.homePos[i * 3 + 2] = this._v.z;

      // Initially orbiting gently around the heart
      this.pData.pos[i * 3] = this._v.x * 1.18;
      this.pData.pos[i * 3 + 1] = this._v.y;
      this.pData.pos[i * 3 + 2] = this._v.z * 1.4;

      this.pData.sizes[i] = 16 + Math.random() * 28;
      this.pData.phases[i] = Math.random() * Math.PI * 2;
      this.pData.speeds[i] = 2.5 + Math.random() * 5.5;
    }

    this.sparkleGeo = new THREE.BufferGeometry();
    this.sparkleGeo.setAttribute('position', new THREE.BufferAttribute(this.pData.pos, 3));
    this.sparkleGeo.setAttribute('aColor', new THREE.BufferAttribute(this.pData.colors, 3));
    this.sparkleGeo.setAttribute('aSize', new THREE.BufferAttribute(this.pData.sizes, 1));
    this.sparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.pData.phases, 1));
    this.sparkleGeo.setAttribute('aSpeed', new THREE.BufferAttribute(this.pData.speeds, 1));

    this.sparkleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uBurstMix: { value: 0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uBurstMix;
        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vColor = aColor;
          vTwinkle = 0.45 + 0.55 * sin(uTime * aSpeed + aPhase);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float scaleBoost = mix(0.65, 1.25, uBurstMix);
          gl_PointSize = aSize * scaleBoost * (0.75 + 0.45 * vTwinkle) * uPixelRatio * (1.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          // Soft radiant core + crisp 4-point star sparkle cross
          float core = exp(-d * 7.5);
          float crossH = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 6.5);
          float crossV = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 6.5);
          float star = clamp(core + (crossH + crossV) * 0.75, 0.0, 1.4);

          vec3 finalColor = mix(vColor, vec3(1.0), core * 0.65) * (0.7 + 0.6 * vTwinkle);
          gl_FragColor = vec4(finalColor, star * (0.5 + 0.5 * vTwinkle));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.sparklePoints = new THREE.Points(this.sparkleGeo, this.sparkleMat);
    this.sparklePoints.frustumCulled = false;
    this.group.add(this.sparklePoints);

    // 2. 128 Faceted Crystal Shards (InstancedMesh)
    this.sData = {
      pos: new Float32Array(SHARD_COUNT * 3),
      homePos: new Float32Array(SHARD_COUNT * 3),
      vel: new Float32Array(SHARD_COUNT * 3),
      rot: new Float32Array(SHARD_COUNT * 3),
      rotVel: new Float32Array(SHARD_COUNT * 3),
      scales: new Float32Array(SHARD_COUNT),
    };

    this.shardGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.shardMat = new THREE.MeshPhysicalMaterial({
      color: theme.primaryHex,
      emissive: theme.emissiveHex,
      emissiveIntensity: 0.7,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
      iridescence: 0.8,
      flatShading: true,
    });
    this.shardMesh = new THREE.InstancedMesh(this.shardGeo, this.shardMat, SHARD_COUNT);
    this.shardMesh.frustumCulled = false;
    this.shardMesh.visible = false;

    for (let i = 0; i < SHARD_COUNT; i++) {
      sampleHeartVolume(this._v);
      this.sData.homePos[i * 3] = this._v.x;
      this.sData.homePos[i * 3 + 1] = this._v.y;
      this.sData.homePos[i * 3 + 2] = this._v.z;
      this.sData.scales[i] = 0.45 + Math.random() * 1.15;
    }
    this.group.add(this.shardMesh);

    // 3. Shockwave Halo Ring
    const waveGeo = new THREE.RingGeometry(0.85, 1.05, 64);
    this.shockwaveMat = new THREE.MeshBasicMaterial({
      color: theme.accentMetalHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.shockwaveRing = new THREE.Mesh(waveGeo, this.shockwaveMat);
    this.shockwaveRing.position.set(0, 0.35, 0);
    this.shockwaveRing.visible = false;
    this.group.add(this.shockwaveRing);

    // 4. 260 Ambient Cosmos Motes
    this.ambientGeo = new THREE.OctahedronGeometry(0.032, 0);
    this.ambientMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
    });
    this.ambientMesh = new THREE.InstancedMesh(this.ambientGeo, this.ambientMat, AMBIENT_COUNT);
    this.ambientOffsets = new Float32Array(AMBIENT_COUNT * 4);
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const radius = 3.6 + Math.random() * 9.5;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.35) * 8.0;
      this.ambientOffsets[i * 4] = Math.cos(theta) * radius;
      this.ambientOffsets[i * 4 + 1] = y;
      this.ambientOffsets[i * 4 + 2] = Math.sin(theta) * radius;
      this.ambientOffsets[i * 4 + 3] = Math.random() * Math.PI * 2;

      this._dummy.position.set(
        this.ambientOffsets[i * 4],
        this.ambientOffsets[i * 4 + 1],
        this.ambientOffsets[i * 4 + 2]
      );
      this._dummy.scale.setScalar(0.5 + Math.random() * 1.1);
      this._dummy.updateMatrix();
      this.ambientMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.ambientMesh.instanceMatrix.needsUpdate = true;
    this.ambientMesh.computeBoundingSphere();
    this.group.add(this.ambientMesh);

    this.applyThemeColors(theme);
  }

  public setPixelRatio(pr: number): void {
    this.sparkleMat.uniforms.uPixelRatio.value = pr;
  }

  public applyThemeColors(theme: HeartTheme): void {
    this.theme = theme;
    const palette = theme.particleColors;
    const colAttr = this.sparkleGeo.attributes.aColor as THREE.BufferAttribute;

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const hex = palette[i % palette.length];
      this._color.setHex(hex);
      this.pData.colors[i * 3] = this._color.r;
      this.pData.colors[i * 3 + 1] = this._color.g;
      this.pData.colors[i * 3 + 2] = this._color.b;
    }
    colAttr.needsUpdate = true;

    this.shardMat.color.setHex(theme.primaryHex);
    this.shardMat.emissive.setHex(theme.emissiveHex);
    this.shockwaveMat.color.setHex(theme.accentMetalHex);

    for (let i = 0; i < SHARD_COUNT; i++) {
      this._color.setHex(palette[i % palette.length]);
      this.shardMesh.setColorAt(i, this._color);
    }
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }
  }

  public triggerExplosion(impactOrigin: THREE.Vector3): void {
    this.exploded = true;
    this.reforming = false;
    this.explosionAge = 0;
    this.shockwaveProgress = 0;
    this.shockwaveRing.visible = true;
    this.shockwaveRing.position.copy(impactOrigin);
    this.shockwaveRing.scale.setScalar(0.35);

    this.shardMesh.visible = true;
    this.sparkleMat.uniforms.uBurstMix.value = 1;

    // Burst 720 sparkles outward from heart surface + swirl
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const i3 = i * 3;
      const hx = this.pData.homePos[i3];
      const hy = this.pData.homePos[i3 + 1];
      const hz = this.pData.homePos[i3 + 2];

      this.pData.pos[i3] = hx;
      this.pData.pos[i3 + 1] = hy;
      this.pData.pos[i3 + 2] = hz;
      this.pData.caught[i] = 0;

      this._v.set(hx, hy - 0.35, hz);
      if (this._v.lengthSq() < 0.001) {
        this._v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      }
      this._v.normalize();

      const speed = 3.2 + Math.random() * 6.8;
      // Add tangential swirl + slight upward lift
      this.pData.vel[i3] = this._v.x * speed + (Math.random() - 0.5) * 2.2;
      this.pData.vel[i3 + 1] = this._v.y * speed + 1.1 + Math.random() * 2.5;
      this.pData.vel[i3 + 2] = this._v.z * speed + (Math.random() - 0.5) * 2.2;
    }

    // Burst 128 crystal shards
    for (let i = 0; i < SHARD_COUNT; i++) {
      const i3 = i * 3;
      const hx = this.sData.homePos[i3];
      const hy = this.sData.homePos[i3 + 1];
      const hz = this.sData.homePos[i3 + 2];

      this.sData.pos[i3] = hx;
      this.sData.pos[i3 + 1] = hy;
      this.sData.pos[i3 + 2] = hz;

      this._v.set(hx, hy - 0.35, hz).normalize();
      const speed = 2.6 + Math.random() * 5.2;
      this.sData.vel[i3] = this._v.x * speed + (Math.random() - 0.5) * 1.6;
      this.sData.vel[i3 + 1] = this._v.y * speed + 0.9 + Math.random() * 1.8;
      this.sData.vel[i3 + 2] = this._v.z * speed + (Math.random() - 0.5) * 1.6;

      this.sData.rot[i3] = Math.random() * Math.PI * 2;
      this.sData.rot[i3 + 1] = Math.random() * Math.PI * 2;
      this.sData.rot[i3 + 2] = Math.random() * Math.PI * 2;

      this.sData.rotVel[i3] = (Math.random() - 0.5) * 10;
      this.sData.rotVel[i3 + 1] = (Math.random() - 0.5) * 10;
      this.sData.rotVel[i3 + 2] = (Math.random() - 0.5) * 10;
    }
  }

  public triggerTapSparks(point: THREE.Vector3): void {
    // Emit a focused jet of 45 sparkles from the tapped point without shattering
    let count = 0;
    for (let i = 0; i < SPARKLE_COUNT && count < 45; i++) {
      if (i % 12 === 0) {
        const i3 = i * 3;
        this.pData.pos[i3] = point.x;
        this.pData.pos[i3 + 1] = point.y;
        this.pData.pos[i3 + 2] = point.z;
        this.pData.vel[i3] = (Math.random() - 0.5) * 3.5;
        this.pData.vel[i3 + 1] = 1.2 + Math.random() * 2.5;
        this.pData.vel[i3 + 2] = (Math.random() - 0.5) * 3.5;
        count++;
      }
    }
  }

  public startReform(): void {
    this.reforming = true;
    this.exploded = false;
  }

  public attractSparklesNearRay(ray: THREE.Ray): number {
    if (!this.exploded) return 0;
    let gained = 0;
    for (let i = 0; i < SPARKLE_COUNT; i += 4) {
      if (this.pData.caught[i]) continue;
      const i3 = i * 3;
      this._v.set(this.pData.pos[i3], this.pData.pos[i3 + 1], this.pData.pos[i3 + 2]);
      const distSq = ray.distanceSqToPoint(this._v);
      if (distSq < 0.72) {
        this.pData.caught[i] = 1;
        this.pData.vel[i3 + 1] += 2.6;
        gained++;
      }
    }
    return gained;
  }

  public update(dt: number, elapsed: number, camera: THREE.Camera): void {
    this.sparkleMat.uniforms.uTime.value = elapsed;

    // Update shockwave ring facing camera
    if (this.shockwaveProgress < 1) {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 1.9);
      const ease = 1 - Math.pow(1 - this.shockwaveProgress, 3);
      this.shockwaveRing.scale.setScalar(0.35 + ease * 5.8);
      this.shockwaveRing.quaternion.copy(camera.quaternion);
      this.shockwaveMat.opacity = (1 - ease) * 0.35;
      if (this.shockwaveProgress >= 1) {
        this.shockwaveRing.visible = false;
      }
    }

    const posAttr = this.sparkleGeo.attributes.position as THREE.BufferAttribute;

    if (this.exploded) {
      this.explosionAge += dt;
      // Swirling expanding sparkling galaxy physics
      const drag = Math.exp(-1.55 * dt);
      const swirl = 0.65 * dt;

      for (let i = 0; i < SPARKLE_COUNT; i++) {
        const i3 = i * 3;
        let x = this.pData.pos[i3];
        let y = this.pData.pos[i3 + 1];
        let z = this.pData.pos[i3 + 2];

        let vx = this.pData.vel[i3] * drag;
        let vy = (this.pData.vel[i3 + 1] - 0.55 * dt) * drag;
        let vz = this.pData.vel[i3 + 2] * drag;

        // Gentle orbital curl around Y axis after initial burst
        if (this.explosionAge > 0.25) {
          vx += -z * swirl;
          vz += x * swirl;
          vy += Math.sin(elapsed * 2.0 + this.pData.phases[i]) * 0.25 * dt;
        }

        x += vx * dt;
        y += vy * dt;
        z += vz * dt;

        // Soft floor bounce above pedestal
        if (y < -1.45) {
          y = -1.45;
          vy = Math.abs(vy) * 0.55;
        }

        this.pData.pos[i3] = x;
        this.pData.pos[i3 + 1] = y;
        this.pData.pos[i3 + 2] = z;
        this.pData.vel[i3] = vx;
        this.pData.vel[i3 + 1] = vy;
        this.pData.vel[i3 + 2] = vz;
      }
      posAttr.needsUpdate = true;

      // Update tumbling crystal shards
      for (let i = 0; i < SHARD_COUNT; i++) {
        const i3 = i * 3;
        this.sData.vel[i3] *= drag;
        this.sData.vel[i3 + 1] = (this.sData.vel[i3 + 1] - 1.45 * dt) * drag;
        this.sData.vel[i3 + 2] *= drag;

        this.sData.pos[i3] += this.sData.vel[i3] * dt;
        this.sData.pos[i3 + 1] += this.sData.vel[i3 + 1] * dt;
        this.sData.pos[i3 + 2] += this.sData.vel[i3 + 2] * dt;

        if (this.sData.pos[i3 + 1] < -1.42) {
          this.sData.pos[i3 + 1] = -1.42;
          this.sData.vel[i3 + 1] = Math.abs(this.sData.vel[i3 + 1]) * 0.45;
        }

        this.sData.rot[i3] += this.sData.rotVel[i3] * dt;
        this.sData.rot[i3 + 1] += this.sData.rotVel[i3 + 1] * dt;
        this.sData.rot[i3 + 2] += this.sData.rotVel[i3 + 2] * dt;

        this._dummy.position.set(this.sData.pos[i3], this.sData.pos[i3 + 1], this.sData.pos[i3 + 2]);
        this._dummy.rotation.set(this.sData.rot[i3], this.sData.rot[i3 + 1], this.sData.rot[i3 + 2]);
        // Shards shrink quickly so they frame the poem instead of covering it
        const fade = Math.max(0.22, 1 - this.explosionAge * 0.45);
        this._dummy.scale.setScalar(this.sData.scales[i] * fade);
        this._dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.shardMesh.instanceMatrix.needsUpdate = true;
    } else if (this.reforming) {
      // Spiral back cleanly to heart home positions
      const dampFactor = 1 - Math.exp(-5.8 * dt);
      let maxDistSq = 0;

      this.sparkleMat.uniforms.uBurstMix.value = THREE.MathUtils.damp(
        this.sparkleMat.uniforms.uBurstMix.value,
        0,
        4.5,
        dt
      );

      for (let i = 0; i < SPARKLE_COUNT; i++) {
        const i3 = i * 3;
        const hx = this.pData.homePos[i3] * 1.18;
        const hy = this.pData.homePos[i3 + 1];
        const hz = this.pData.homePos[i3 + 2] * 1.4;

        const nx = THREE.MathUtils.lerp(this.pData.pos[i3], hx, dampFactor);
        const ny = THREE.MathUtils.lerp(this.pData.pos[i3 + 1], hy, dampFactor);
        const nz = THREE.MathUtils.lerp(this.pData.pos[i3 + 2], hz, dampFactor);

        this.pData.pos[i3] = nx;
        this.pData.pos[i3 + 1] = ny;
        this.pData.pos[i3 + 2] = nz;

        const dx = nx - hx;
        const dy = ny - hy;
        const dz = nz - hz;
        maxDistSq = Math.max(maxDistSq, dx * dx + dy * dy + dz * dz);
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < SHARD_COUNT; i++) {
        const i3 = i * 3;
        this.sData.pos[i3] = THREE.MathUtils.lerp(this.sData.pos[i3], this.sData.homePos[i3], dampFactor);
        this.sData.pos[i3 + 1] = THREE.MathUtils.lerp(this.sData.pos[i3 + 1], this.sData.homePos[i3 + 1], dampFactor);
        this.sData.pos[i3 + 2] = THREE.MathUtils.lerp(this.sData.pos[i3 + 2], this.sData.homePos[i3 + 2], dampFactor);

        this._dummy.position.set(this.sData.pos[i3], this.sData.pos[i3 + 1], this.sData.pos[i3 + 2]);
        this._dummy.rotation.set(this.sData.rot[i3], this.sData.rot[i3 + 1], this.sData.rot[i3 + 2]);
        this._dummy.scale.setScalar(this.sData.scales[i] * Math.min(1, maxDistSq * 2));
        this._dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.shardMesh.instanceMatrix.needsUpdate = true;

      if (maxDistSq < 0.04) {
        this.reforming = false;
        this.shardMesh.visible = false;
        this.sparkleMat.uniforms.uBurstMix.value = 0;
      }
    } else {
      // Idle aura: sparkles gently orbit around the beating heart
      this.sparkleMat.uniforms.uBurstMix.value = 0;
      for (let i = 0; i < SPARKLE_COUNT; i++) {
        const i3 = i * 3;
        const hx = this.pData.homePos[i3] * 1.26;
        const hy = this.pData.homePos[i3 + 1];
        const hz = this.pData.homePos[i3 + 2] * 1.5;

        const angle = elapsed * 0.32 + this.pData.phases[i];
        const cosA = Math.cos(angle * 0.2);
        const sinA = Math.sin(angle * 0.2);

        this._home.set(
          hx * cosA - hz * sinA,
          hy + Math.sin(elapsed * 1.4 + this.pData.phases[i]) * 0.08,
          hx * sinA + hz * cosA
        );

        this.pData.pos[i3] = THREE.MathUtils.lerp(this.pData.pos[i3], this._home.x, 1 - Math.exp(-4 * dt));
        this.pData.pos[i3 + 1] = THREE.MathUtils.lerp(this.pData.pos[i3 + 1], this._home.y, 1 - Math.exp(-4 * dt));
        this.pData.pos[i3 + 2] = THREE.MathUtils.lerp(this.pData.pos[i3 + 2], this._home.z, 1 - Math.exp(-4 * dt));
      }
      posAttr.needsUpdate = true;
    }

    // Subtle floating ambient starfield
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const i4 = i * 4;
      const x = this.ambientOffsets[i4];
      const y = this.ambientOffsets[i4 + 1] + Math.sin(elapsed * 0.6 + this.ambientOffsets[i4 + 3]) * 0.22;
      const z = this.ambientOffsets[i4 + 2];
      this._dummy.position.set(x, y, z);
      this._dummy.rotation.set(elapsed * 0.4 + i, elapsed * 0.3, 0);
      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.2 + this.ambientOffsets[i4 + 3]);
      this._dummy.scale.setScalar(pulse);
      this._dummy.updateMatrix();
      this.ambientMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.ambientMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.sparkleGeo.dispose();
    this.sparkleMat.dispose();
    this.shardGeo.dispose();
    this.shardMat.dispose();
    this.ambientGeo.dispose();
    this.ambientMat.dispose();
    this.shockwaveRing.geometry.dispose();
    this.shockwaveMat.dispose();
  }
}
