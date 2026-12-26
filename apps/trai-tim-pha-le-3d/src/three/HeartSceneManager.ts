import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { soundEngine } from '../audio/soundEngine';
import { BurstMode, GamePhase, GameStats, HEART_THEMES, HeartTheme, HeartThemeId } from '../types/game';
import { createHeartRig, HeartRig } from './heartGeometry';
import { HeartParticleSystem } from './particleSystem';

interface SceneCallbacks {
  onStatsChange: (stats: GameStats) => void;
  onExplode: (explosionCount: number) => void;
  onHoverHeartChange: (hovered: boolean) => void;
}

const CHARGE_TAPS_REQUIRED = 5;
// Long enough for the four lines to appear and be read without hurrying
const AUTO_REFORM_SECONDS = 18;
const TITLE_TARGET_Y = -0.85;
const PLAY_TARGET_Y = 0.1;

export class HeartSceneManager {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private heartRig: HeartRig;
  private particles: HeartParticleSystem;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private downPos = new THREE.Vector2();
  private pointerDownOnHeart = false;
  private lastHoverCheck = 0;
  private isHovered = false;
  private multiTouch = false;

  // Framing & adaptive quality
  private fittedDistance = 0;
  private settling = false;
  private viewShift = 0;
  private resizeObserver: ResizeObserver | null = null;
  private pixelRatio = 1;
  private frameSamples = 0;
  private frameTime = 0;

  private theme: HeartTheme = HEART_THEMES.ruby;
  private phase: GamePhase = 'playing';
  private burstMode: BurstMode = 'instant';

  private explosions = 0;
  private particlesBurst = 0;
  private shimmerScore = 0;
  private combo = 0;
  private chargeTaps = 0;
  private isExploded = false;
  private reformTimer = 0;

  // Juice & animation state
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private squashImpulse = 0;
  private hitFlash = 0;
  private heartScaleTarget = 1;
  private heartScaleCurrent = 1;
  private lastReportedSecond = -1;

  // Pre-allocated math helpers (zero GC in loop)
  private readonly _shakeOffset = new THREE.Vector3();
  private readonly _impactPos = new THREE.Vector3(0, 0.35, 0);
  private readonly _baseCamPos = new THREE.Vector3(0, 0.5, 5.6);

  // Lights for dynamic theme tinting
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.75 : 2);
    this.pixelRatio = pixelRatio;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.85;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & Horizon-matched Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.bgHex);
    this.scene.fog = new THREE.FogExp2(this.theme.fogHex, 0.048);

    // Studio Environment Reflection (mandatory on every device)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.5;
    pmremGenerator.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    this.fittedDistance = this.fitDistance();
    this._baseCamPos.z = this.fittedDistance;
    this.camera.position.copy(this._baseCamPos);

    // OrbitControls — hỗ trợ kéo xoay 1 ngón và chụm phóng to 2 ngón mượt trên điện thoại
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, PLAY_TARGET_Y, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.9;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.minDistance = 3.0;
    this.controls.maxDistance = this.fittedDistance * 1.65;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.72;

    // 3-Point Warm/Cool Studio Lighting Rig (<= 1 shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0xfbcfe8, 0x1a0b16, 0.7);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1e6, 1.6);
    this.keyLight.position.set(4.5, 6.5, 5.0);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 20;
    const d = 4.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xf472b6, 1.8);
    this.rimLight.position.set(-5.0, 2.5, -4.5);
    this.scene.add(this.rimLight);

    // Studio Softboxes (skip on software WebGL)
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxLeft = new THREE.RectAreaLight(0xffd6e7, 3.2, 4, 5);
      softboxLeft.position.set(-4.8, 2.2, 3.2);
      softboxLeft.lookAt(0, 0.35, 0);
      this.scene.add(softboxLeft);

      const softboxRight = new THREE.RectAreaLight(0xfef3c7, 2.6, 3.5, 4.5);
      softboxRight.position.set(4.8, 1.8, 2.8);
      softboxRight.lookAt(0, 0.35, 0);
      this.scene.add(softboxRight);
    }

    // Hero Composite 3D Crystal Heart + Grounded Pedestal
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.heartRig = createHeartRig(this.theme, this.isSoftwareGl, maxAniso);
    this.scene.add(this.heartRig.root);

    // Particle Explosion & Ambient Sparkles
    this.particles = new HeartParticleSystem(this.theme);
    this.particles.setPixelRatio(pixelRatio);
    this.scene.add(this.particles.group);

    // Raycaster restricts heart collision to layer 1
    this.raycaster.layers.set(1);

    // Post-processing Bloom on GPU
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.16,
        0.45,
        0.95
      );
      this.composer.addPass(this.bloomPass);
      // Without this pass the composer skips tone mapping and sRGB conversion
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitStats();
    this.tick();
  }

  /** Distance at which heart, rings and pedestal fit both wide and portrait screens. */
  private fitDistance(): number {
    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return Math.max(2.45 / halfTan, 1.95 / (halfTan * this.camera.aspect));
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerCancel);
    this.controls.addEventListener('start', this.onOrbitStart);
    // Catches rotation, split screen and browser bars sliding away, not just window resizes
    this.resizeObserver = new ResizeObserver(this.onResize);
    this.resizeObserver.observe(this.container);
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerCancel);
    this.controls.removeEventListener('start', this.onOrbitStart);
    this.resizeObserver?.disconnect();
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastHeart(): THREE.Intersection | null {
    if (this.isExploded) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.heartRig.hitProxy, false);
    return hits.length > 0 ? hits[0] : null;
  }

  private onOrbitStart = (): void => {
    this.settling = false;
  };

  private onPointerCancel = (): void => {
    this.pointerDownOnHeart = false;
  };

  private onPointerDown = (e: PointerEvent): void => {
    // A second finger means pinch or rotate, never a tap
    this.multiTouch = !e.isPrimary;
    if (!e.isPrimary) return;
    this.downPos.set(e.clientX, e.clientY);
    this.updatePointerNdc(e.clientX, e.clientY);
    const hit = this.raycastHeart();
    const nearCenterTouch =
      e.pointerType === 'touch' && Math.hypot(this.pointer.x, this.pointer.y) < 0.48;
    this.pointerDownOnHeart = Boolean(hit) || nearCenterTouch;
  };

  private onPointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    this.updatePointerNdc(e.clientX, e.clientY);

    if (this.phase === 'playing' && this.isExploded) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const caught = this.particles.attractSparklesNearRay(this.raycaster.ray);
      if (caught > 0) {
        this.shimmerScore += caught * 10;
        soundEngine.playSparkCatch();
        this.emitStats();
      }
      if (this.isHovered) {
        this.isHovered = false;
        this.callbacks.onHoverHeartChange(false);
        this.renderer.domElement.style.cursor = 'grab';
      }
      return;
    }

    const hit = this.raycastHeart();
    const hovered = Boolean(hit) && e.pointerType === 'mouse' && this.phase === 'playing';
    if (hovered !== this.isHovered) {
      this.isHovered = hovered;
      this.callbacks.onHoverHeartChange(hovered);
      this.renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || !e.isPrimary || this.multiTouch) {
      this.pointerDownOnHeart = false;
      return;
    }
    const maxTapMove = e.pointerType === 'touch' ? 24 : 12;
    const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (dist > maxTapMove) {
      // User was orbiting camera
      this.pointerDownOnHeart = false;
      return;
    }

    this.updatePointerNdc(e.clientX, e.clientY);
    const hit = this.raycastHeart();
    if (hit || this.pointerDownOnHeart) {
      const point = hit ? hit.point : this._impactPos;
      this.handleHeartTap(point);
    }
    this.pointerDownOnHeart = false;
  };

  public triggerSpaceAction(): void {
    if (this.phase !== 'playing') return;
    if (this.isExploded) {
      this.reformHeart();
    } else {
      this.handleHeartTap(this._impactPos);
    }
  }

  private handleHeartTap(impactPoint: THREE.Vector3): void {
    if (this.isExploded) return;

    if (this.burstMode === 'instant') {
      this.detonateHeart(impactPoint);
      return;
    }

    // Charge mode: accumulate 5 energetic taps before mega-burst
    this.chargeTaps += 1;
    this.squashImpulse = 0.28;
    this.hitFlash = 0.85;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.06);
    this.particles.triggerTapSparks(impactPoint);
    soundEngine.playTapCharge(this.chargeTaps - 1);

    if (this.chargeTaps >= CHARGE_TAPS_REQUIRED) {
      this.detonateHeart(impactPoint);
    } else {
      this.emitStats();
    }
  }

  private detonateHeart(impactPoint: THREE.Vector3): void {
    this.isExploded = true;
    this.chargeTaps = 0;
    this.reformTimer = AUTO_REFORM_SECONDS;
    this.explosions += 1;
    this.combo += 1;
    this.particlesBurst += 848; // 720 sparkles + 128 shards
    this.shimmerScore += 250 * this.combo;

    // Tactile hitstop + decaying camera shake + flash
    this.hitstopTimer = 0.045;
    this.shakeIntensity = 0.24;
    this.hitFlash = 1.0;

    this.heartRig.heartBodyGroup.visible = false;
    this.heartRig.pedestalGlowRing.scale.setScalar(1.12);
    this.particles.triggerExplosion(impactPoint);

    soundEngine.playCrystalExplosion();
    this.emitStats();
    this.callbacks.onExplode(this.explosions);
  }

  public reformHeart(): void {
    if (!this.isExploded) return;
    this.isExploded = false;
    this.reformTimer = 0;
    this.chargeTaps = 0;

    this.heartRig.heartBodyGroup.visible = true;
    this.heartScaleCurrent = 0.08;
    this.heartScaleTarget = 1.0;
    this.squashImpulse = 0.25;

    this.particles.startReform();
    soundEngine.playHeartReform();
    this.emitStats();
  }

  public setPhase(phase: GamePhase): void {
    if (this.phase === 'title' && phase === 'playing') this.settling = true;
    this.phase = phase;
    if (phase === 'title') {
      if (this.isExploded) {
        this.reformHeart();
      }
      this.chargeTaps = 0;
      this.emitStats();
    }
  }

  public setBurstMode(mode: BurstMode): void {
    this.burstMode = mode;
    this.chargeTaps = 0;
    this.emitStats();
  }

  public setTheme(themeId: HeartThemeId): void {
    const theme = HEART_THEMES[themeId];
    this.theme = theme;

    this.scene.background = new THREE.Color(theme.bgHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(theme.fogHex);
    }

    this.heartRig.outerMaterial.color.setHex(theme.primaryHex);
    this.heartRig.outerMaterial.emissive.setHex(theme.emissiveHex);
    this.heartRig.outerMaterial.attenuationColor.setHex(theme.primaryHex);
    this.heartRig.innerMaterial.color.setHex(theme.accentMetalHex);
    this.heartRig.innerMaterial.emissive.setHex(theme.primaryHex);
    this.heartRig.metalMaterial.color.setHex(theme.accentMetalHex);
    this.heartRig.coreLight.color.setHex(theme.primaryHex);
    (this.heartRig.pedestalGlowRing.material as THREE.MeshStandardMaterial).color.setHex(theme.accentMetalHex);
    (this.heartRig.pedestalGlowRing.material as THREE.MeshStandardMaterial).emissive.setHex(theme.primaryHex);
    this.rimLight.color.setHex(theme.primaryHex);

    this.particles.applyThemeColors(theme);
  }

  public resetSession(): void {
    this.explosions = 0;
    this.particlesBurst = 0;
    this.shimmerScore = 0;
    this.combo = 0;
    this.chargeTaps = 0;
    if (this.isExploded) {
      this.reformHeart();
    }
    this.emitStats();
  }

  private emitStats(): void {
    this.callbacks.onStatsChange({
      explosions: this.explosions,
      particlesBurst: this.particlesBurst,
      shimmerScore: this.shimmerScore,
      combo: this.combo,
      chargeProgress:
        this.burstMode === 'charge' ? this.chargeTaps / CHARGE_TAPS_REQUIRED : 0,
      isExploded: this.isExploded,
      reformCountdown: Math.ceil(this.reformTimer),
    });
  }

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    // Keep the same framing after rotation, scaled from whatever zoom the user chose
    const nextFit = this.fitDistance();
    this.controls.maxDistance = nextFit * 1.6;
    this.camera.position
      .sub(this.controls.target)
      .multiplyScalar(nextFit / this.fittedDistance)
      .add(this.controls.target);
    this.fittedDistance = nextFit;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  /** Phone held sideways: the title sits beside the heart instead of below it. */
  private isShortLandscape(): boolean {
    return this.container.clientHeight <= 500 && this.camera.aspect > 1;
  }

  private updateFraming(dt: number): void {
    const beside = this.phase === 'title' && this.isShortLandscape();
    this.viewShift = THREE.MathUtils.damp(this.viewShift, beside ? 0.23 : 0, 4, dt);
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (this.viewShift > 0.001) {
      this.camera.setViewOffset(width, height, width * this.viewShift, 0, width, height);
    } else if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
    }

    this.controls.target.y = THREE.MathUtils.damp(
      this.controls.target.y,
      this.phase === 'title' && !beside ? TITLE_TARGET_Y : PLAY_TARGET_Y,
      3,
      dt
    );

    if (this.settling) {
      this._shakeOffset.copy(this.camera.position).sub(this.controls.target);
      const distance = this._shakeOffset.length();
      const next = THREE.MathUtils.damp(distance, this.fittedDistance, 3, dt);
      this.camera.position
        .copy(this.controls.target)
        .addScaledVector(this._shakeOffset, next / distance);
      if (Math.abs(next - this.fittedDistance) < 0.02) this.settling = false;
    }
  }

  /** Trades sharpness, then glow, then refraction for smoothness on slower phones. */
  private adaptQuality(frameSeconds: number): void {
    if (this.isSoftwareGl || document.hidden || this.elapsed < 1.5 || frameSeconds > 0.25) return;
    this.frameTime += frameSeconds;
    this.frameSamples += 1;
    if (this.frameSamples < 45) return;
    const average = this.frameTime / this.frameSamples;
    this.frameTime = 0;
    this.frameSamples = 0;
    // Below ~26 fps; 30 fps is left alone because iOS Low Power Mode caps there
    if (average < 1 / 26) return;

    if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.4);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.composer?.setPixelRatio(this.pixelRatio);
      this.particles.setPixelRatio(this.pixelRatio);
    } else if (this.bloomPass?.enabled) {
      this.bloomPass.enabled = false;
    } else if (this.heartRig.outerMaterial.transmission > 0) {
      this.heartRig.outerMaterial.transmission = 0;
      this.heartRig.outerMaterial.opacity = 0.88;
      this.heartRig.outerMaterial.needsUpdate = true;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.adaptQuality(rawDt);

    if (this.phase === 'paused') {
      this.controls.update();
      this.renderFrame();
      this.scheduleNext();
      return;
    }

    // Brief hitstop freeze-frame for tactile explosion punch
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderFrame();
      this.scheduleNext();
      return;
    }

    this.elapsed += dt;

    // Auto-reform countdown when exploded
    if (this.isExploded) {
      this.reformTimer -= dt;
      const ceilSec = Math.max(0, Math.ceil(this.reformTimer));
      if (ceilSec !== this.lastReportedSecond) {
        this.lastReportedSecond = ceilSec;
        this.emitStats();
      }
      if (this.reformTimer <= 0) {
        this.reformHeart();
      }
    }

    this.updateFraming(dt);

    // Title screen gentle camera sway
    if (this.phase === 'title') {
      const orbitAngle = Math.sin(this.elapsed * 0.2) * 0.5;
      const radius = this.fittedDistance * (this.isShortLandscape() ? 1.1 : 1.4);
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        Math.sin(orbitAngle) * radius,
        2.5,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        Math.cos(orbitAngle) * radius,
        2.5,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 0.65, 2.5, dt);
      this.camera.lookAt(this.controls.target);
    } else {
      this.controls.update();
    }

    // Decaying camera shake
    if (this.shakeIntensity > 0.001) {
      this._shakeOffset.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.5
      );
      this.camera.position.add(this._shakeOffset);
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 10, dt);
    }

    // Heartbeat lub-dub + hover/charge response
    if (!this.isExploded) {
      const chargeRatio = this.burstMode === 'charge' ? this.chargeTaps / CHARGE_TAPS_REQUIRED : 0;
      const beatSpeed = 1.65 + chargeRatio * 2.2 + (this.isHovered ? 0.5 : 0);
      const cycle = (this.elapsed * beatSpeed) % (Math.PI * 2);
      // Double-thump heartbeat envelope
      const lub = Math.pow(Math.max(0, Math.sin(cycle)), 8) * 0.09;
      const dub = Math.pow(Math.max(0, Math.sin(cycle - 0.55)), 10) * 0.055;
      const beat = lub + dub;

      this.heartScaleCurrent = THREE.MathUtils.damp(
        this.heartScaleCurrent,
        this.heartScaleTarget + (this.isHovered ? 0.06 : 0),
        7.5,
        dt
      );
      this.squashImpulse = THREE.MathUtils.damp(this.squashImpulse, 0, 9.0, dt);
      this.hitFlash = THREE.MathUtils.damp(this.hitFlash, 0, 8.5, dt);

      const sx = this.heartScaleCurrent + beat + this.squashImpulse * 0.7;
      const sy = this.heartScaleCurrent + beat - this.squashImpulse * 0.45;
      const sz = this.heartScaleCurrent + beat + this.squashImpulse * 0.7;
      this.heartRig.heartBodyGroup.scale.set(sx, sy, sz);

      // Floating hover + slow majestic spin
      this.heartRig.heartBodyGroup.position.y = 0.35 + Math.sin(this.elapsed * 1.4) * 0.11;
      const spinSpeed = 0.42 + chargeRatio * 1.5 + (this.isHovered ? 0.35 : 0);
      this.heartRig.heartBodyGroup.rotation.y += spinSpeed * dt;

      // Orbiting gimbal rings
      this.heartRig.ringOuter.rotation.z += (0.65 + chargeRatio * 2.2) * dt;
      this.heartRig.ringInner.rotation.x -= (0.85 + chargeRatio * 2.5) * dt;

      // Emissive heartbeat + hit flash glow
      this.heartRig.outerMaterial.emissiveIntensity =
        0.32 + beat * 3.5 + chargeRatio * 0.75 + this.hitFlash * 1.4;
      this.heartRig.innerMaterial.emissiveIntensity =
        0.8 + beat * 4.0 + chargeRatio * 1.2 + this.hitFlash * 2.0;
      this.heartRig.coreLight.intensity = 0.9 + beat * 6 + chargeRatio * 2.5 + this.hitFlash * 6;
    }

    // Pedestal ring settles back
    this.heartRig.pedestalGlowRing.scale.x = THREE.MathUtils.damp(
      this.heartRig.pedestalGlowRing.scale.x,
      1,
      6,
      dt
    );
    this.heartRig.pedestalGlowRing.scale.y = this.heartRig.pedestalGlowRing.scale.x;

    // Update particles & shards
    this.particles.update(dt, this.elapsed, this.camera);

    // Render and remove transient shake offset
    this.renderFrame();
    if (this.shakeIntensity > 0.001) {
      this.camera.position.sub(this._shakeOffset);
    }

    this.scheduleNext();
  };

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.controls.dispose();
    this.heartRig.dispose();
    this.particles.dispose();
    if (this.composer) {
      this.composer.dispose();
    }
    if (this.envRT) {
      this.envRT.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
