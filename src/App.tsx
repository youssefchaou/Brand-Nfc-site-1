import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {
  CROSS_VIDEO_URL,
  EXPERIMENTS,
  ExperimentItem,
  PALETTES,
  PaletteOption,
  createProceduralFallbackTexture,
  loadOrientedCardAsset,
  playSquareBlip,
} from './experiments';
import {
  BG_FRAGMENT_SHADER,
  BG_VERTEX_SHADER,
  CARD_FRAGMENT_SHADER,
  CARD_VERTEX_SHADER,
  GLASS_FRAGMENT_SHADER,
  GLASS_VERTEX_SHADER,
  GridRect,
  cardPt,
  computeGridRect,
  getBaseCardWidthRatio,
  hitTestCard,
} from './webglShaders';

const CARD_COUNT = EXPERIMENTS.length;
const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function makeScrambleCode(): string {
  const len1 = 2 + Math.floor(Math.random() * 2);
  const len2 = 3 + Math.floor(Math.random() * 2);
  let a = '';
  let b = '';
  for (let i = 0; i < len1; i++) {
    a += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
  }
  for (let i = 0; i < len2; i++) {
    b += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
  }
  return `${a} ${b}`;
}

function wrapSpan(raw: number, span: number): number {
  let x = ((raw % span) + span) % span;
  if (x > span * 0.5) x -= span;
  return x;
}

function computeStripLayout(W: number, H: number): {centers: number[]; span: number} {
  const gap = W < 760 ? 0.036 * W / Math.max(1, W) : 0.014;
  const slots = EXPERIMENTS.map(
    (exp) => getBaseCardWidthRatio(exp.orientation, W, H) + gap,
  );
  const centers: number[] = [0];
  for (let i = 1; i < slots.length; i++) {
    centers.push(centers[i - 1] + 0.5 * (slots[i - 1] + slots[i]));
  }
  const span = slots.reduce((acc, s) => acc + s, 0);
  return {centers, span};
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface CardRuntime {
  index: number;
  exp: ExperimentItem;
  material: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
  hoverVal: number;
  wasVisible: boolean;
  revealStartMs: number | null;
  revealDelayMs: number;
  introDone: boolean;
  lastX: number;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const labelsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const crossFallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewUrlsRef = useRef<string[]>(EXPERIMENTS.map((e) => e.imageUrl));

  const [isGridMode, setIsGridMode] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(false);
  const [activePalette, setActivePalette] = useState<PaletteOption['name']>('BLUSH');
  const [centerIndex, setCenterIndex] = useState(0);
  const [displayTitle, setDisplayTitle] = useState(EXPERIMENTS[0].label);
  const [selectedExp, setSelectedExp] = useState<ExperimentItem | null>(null);
  const [renderedExp, setRenderedExp] = useState<ExperimentItem | null>(null);
  const [revealedCells, setRevealedCells] = useState<boolean[]>(() => Array(35).fill(false));
  const [detailImgSrc, setDetailImgSrc] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [isPointerOnCard, setIsPointerOnCard] = useState(false);

  const stateRef = useRef({
    pos: 0,
    target: 0,
    gridTarget: 0,
    gridP: 0,
    sfxEnabled: false,
    centerIdx: 0,
    hoveredIdx: -1,
    baseTarget: new THREE.Vector3(0.9765, 0.9294, 0.9412),
    baseCurrent: new THREE.Vector3(0.9765, 0.9294, 0.9412),
    isLightTarget: 1.0,
    isLightCurrent: 1.0,
    cards: [] as CardRuntime[],
    stripLayout: computeStripLayout(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900,
    ),
    retriggerAllReveals: false,
    overlayOpen: false,
    scrambleFrame: 0,
    wasMoving: false,
    crossAngle: 0,
    videoFailed: false,
  });

  const toastTimerRef = useRef<number | null>(null);
  const revealTimeoutsRef = useRef<number[]>([]);

  useEffect(() => {
    stateRef.current.sfxEnabled = sfxEnabled;
  }, [sfxEnabled]);

  useEffect(() => {
    stateRef.current.overlayOpen = selectedExp !== null;
  }, [selectedExp]);

  useEffect(() => {
    stateRef.current.videoFailed = videoFailed;
  }, [videoFailed]);

  useEffect(() => {
    if (videoLoaded || videoFailed) return;
    const tid = window.setTimeout(() => {
      if (!videoLoaded) setVideoFailed(true);
    }, 4500);
    return () => window.clearTimeout(tid);
  }, [videoLoaded, videoFailed]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 1800);
  };

  const openExperiment = (exp: ExperimentItem) => {
    playSquareBlip(440, stateRef.current.sfxEnabled);
    setSelectedExp(exp);
    setRenderedExp(exp);
    setDetailImgSrc(previewUrlsRef.current[exp.index] || exp.imageUrl);
    setRevealedCells(Array(35).fill(false));

    revealTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    revealTimeoutsRef.current = [];

    for (let i = 0; i < 35; i++) {
      const delay = 300 + Math.random() * 700;
      const tid = window.setTimeout(() => {
        setRevealedCells((prev) => {
          const next = prev.slice();
          next[i] = true;
          return next;
        });
      }, delay);
      revealTimeoutsRef.current.push(tid);
    }
  };

  const closeExperiment = () => {
    setSelectedExp(null);
    revealTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    revealTimeoutsRef.current = [];
  };

  const openExperimentRef = useRef(openExperiment);
  openExperimentRef.current = openExperiment;

  useEffect(() => {
    const stepByCard = (dir: 1 | -1) => {
      const s = stateRef.current;
      const {centers, span} = s.stripLayout;
      const nextIdx = (s.centerIdx + dir + CARD_COUNT) % CARD_COUNT;
      const delta = wrapSpan(centers[nextIdx] - s.target, span);
      s.target += delta;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stateRef.current.overlayOpen) {
        closeExperiment();
        return;
      }
      if (stateRef.current.overlayOpen) return;
      if (e.key === 'ArrowRight') {
        stepByCard(1);
      } else if (e.key === 'ArrowLeft') {
        stepByCard(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let disposed = false;
    let frameId = 0;
    const isSoftwareGl = detectSoftwareWebGL();
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.domElement.className = 'gl-canvas';
    mount.appendChild(renderer.domElement);

    let width = window.innerWidth;
    let height = window.innerHeight;
    stateRef.current.stripLayout = computeStripLayout(width, height);

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
      },
    );

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, width, 0, height, -10, 10);

    const postScene = new THREE.Scene();
    const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const bgGeo = new THREE.PlaneGeometry(1, 1);
    const bgMat = new THREE.ShaderMaterial({
      uniforms: {
        uBase: {value: stateRef.current.baseCurrent.clone()},
        uTime: {value: 0},
        uIsLight: {value: stateRef.current.isLightCurrent},
      },
      vertexShader: BG_VERTEX_SHADER,
      fragmentShader: BG_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.frustumCulled = false;
    bgMesh.renderOrder = 0;
    scene.add(bgMesh);

    const glassGeo = new THREE.PlaneGeometry(1, 1);
    const glassMat = new THREE.ShaderMaterial({
      uniforms: {
        uSceneTex: {value: renderTarget.texture},
        uRes: {value: new THREE.Vector2(width, height)},
        uTime: {value: 0},
        uIsLight: {value: stateRef.current.isLightCurrent},
      },
      vertexShader: GLASS_VERTEX_SHADER,
      fragmentShader: GLASS_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.frustumCulled = false;
    postScene.add(glassMesh);

    const cardGeo = new THREE.PlaneGeometry(1, 1, 48, 1);
    const placeholderTex = new THREE.DataTexture(
      new Uint8Array([13, 13, 13, 255]),
      1,
      1,
      THREE.RGBAFormat,
    );
    placeholderTex.needsUpdate = true;

    const textures: Array<THREE.Texture | null> = Array(CARD_COUNT).fill(null);
    const cards: CardRuntime[] = [];

    for (let i = 0; i < CARD_COUNT; i++) {
      const exp = EXPERIMENTS[i];
      const isVert = exp.orientation === 'vertical';
      const initialX = wrapSpan(
        stateRef.current.stripLayout.centers[i],
        stateRef.current.stripLayout.span,
      );

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uRes: {value: new THREE.Vector2(width, height)},
          uX: {value: initialX},
          uS: {value: 1.0},
          uGrid: {value: 0.0},
          uGR: {value: new THREE.Vector4(0, 0, 100, 140)},
          uAspect: {value: exp.aspect},
          uIsVert: {value: isVert ? 1.0 : 0.0},
          uTex: {value: placeholderTex},
          uLoaded: {value: 0.0},
          uHover: {value: 0.0},
          uRev: {value: 0.0},
          uSeed: {value: i * 17.31 + 3.1},
          uAlpha: {value: 1.0},
          uBlockDims: {value: isVert ? new THREE.Vector2(5, 7) : new THREE.Vector2(7, 5)},
          uIsLight: {value: stateRef.current.isLightCurrent},
        },
        vertexShader: CARD_VERTEX_SHADER,
        fragmentShader: CARD_FRAGMENT_SHADER,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(cardGeo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 10 + i;
      scene.add(mesh);

      cards.push({
        index: i,
        exp,
        material: mat,
        mesh,
        hoverVal: 0,
        wasVisible: false,
        revealStartMs: null,
        revealDelayMs: 0,
        introDone: false,
        lastX: initialX,
      });

      loadOrientedCardAsset(exp)
        .then(({texture, previewUrl}) => {
          if (disposed) {
            texture.dispose();
            return;
          }
          textures[i] = texture;
          previewUrlsRef.current[i] = previewUrl;
          mat.uniforms.uTex.value = texture;
          mat.uniforms.uLoaded.value = 1.0;
        })
        .catch(() => {
          if (disposed) return;
          const fallback = createProceduralFallbackTexture(exp);
          textures[i] = fallback;
          mat.uniforms.uTex.value = fallback;
          mat.uniforms.uLoaded.value = 1.0;
        });
    }
    stateRef.current.cards = cards;

    let isDragging = false;
    let dragMoved = false;
    let dragStartX = 0;
    let dragStartTarget = 0;
    let pointerX = -9999;
    let pointerY = -9999;

    const findHitCard = (mx: number, my: number): CardRuntime | null => {
      const s = stateRef.current;
      for (let idx = cards.length - 1; idx >= 0; idx--) {
        const c = cards[idx];
        if (Math.abs(c.lastX) > 0.78 && s.gridP < 0.05) continue;
        const gr = computeGridRect(c.index, c.exp.orientation, width, height);
        const scale = 1.0 + 0.015 * c.hoverVal;
        if (
          hitTestCard(
            mx,
            my,
            c.lastX,
            c.exp.orientation,
            width,
            height,
            s.gridP,
            gr,
            scale,
          )
        ) {
          return c;
        }
      }
      return null;
    };

    const onWheel = (e: WheelEvent) => {
      if (stateRef.current.overlayOpen) return;
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const mult = width < 760 ? 2.0 : 1.0;
      stateRef.current.target += delta * 0.00042 * mult;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.overlayOpen) return;
      if (e.button !== 0) return;
      isDragging = true;
      dragMoved = false;
      dragStartX = e.clientX;
      dragStartTarget = stateRef.current.target;
      pointerX = e.clientX;
      pointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (isDragging) {
        const dx = e.clientX - dragStartX;
        if (Math.abs(dx) > 5) dragMoved = true;
        stateRef.current.target = dragStartTarget - (dx / Math.max(1, width)) * 1.1;
      }
      if (!stateRef.current.overlayOpen) {
        const hit = findHitCard(pointerX, pointerY);
        const nextHover = hit ? hit.index : -1;
        if (nextHover !== stateRef.current.hoveredIdx) {
          stateRef.current.hoveredIdx = nextHover;
          setIsPointerOnCard(nextHover !== -1);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (!dragMoved && !stateRef.current.overlayOpen) {
        const hit = findHitCard(e.clientX, e.clientY);
        if (hit) {
          openExperimentRef.current(hit.exp);
        }
      }
    };

    const onPointerLeave = () => {
      isDragging = false;
      pointerX = -9999;
      pointerY = -9999;
      stateRef.current.hoveredIdx = -1;
      setIsPointerOnCard(false);
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('wheel', onWheel, {passive: false});
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      stateRef.current.stripLayout = computeStripLayout(width, height);
      camera.right = width;
      camera.bottom = height;
      camera.updateProjectionMatrix();

      const nextDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(width, height, false);
      renderTarget.setSize(
        Math.max(1, Math.floor(width * nextDpr)),
        Math.max(1, Math.floor(height * nextDpr)),
      );
      glassMat.uniforms.uRes.value.set(width, height);
      cards.forEach((c) => {
        c.material.uniforms.uRes.value.set(width, height);
      });
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    domEl.addEventListener('webglcontextlost', onContextLost);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    let startPerfMs = 0;
    let lastPerfMs = 0;

    const tick = (nowMs: number) => {
      if (disposed) return;
      if (!startPerfMs) {
        startPerfMs = nowMs;
        lastPerfMs = nowMs;
      }
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastPerfMs) / 1000));
      lastPerfMs = nowMs;
      const elapsedSec = (nowMs - startPerfMs) / 1000;
      const s = stateRef.current;

      const scrollAlpha = 1 - Math.pow(1 - 0.12, dt * 30);
      s.pos += (s.target - s.pos) * scrollAlpha;

      const gridAlpha = 1 - Math.pow(0.88, dt * 60);
      s.gridP += (s.gridTarget - s.gridP) * gridAlpha;

      s.baseCurrent.lerp(s.baseTarget, 0.05);
      s.isLightCurrent += (s.isLightTarget - s.isLightCurrent) * 0.05;
      bgMat.uniforms.uBase.value.copy(s.baseCurrent);
      bgMat.uniforms.uTime.value = elapsedSec;
      bgMat.uniforms.uIsLight.value = s.isLightCurrent;
      glassMat.uniforms.uTime.value = elapsedSec;
      glassMat.uniforms.uIsLight.value = s.isLightCurrent;

      if (s.retriggerAllReveals) {
        s.retriggerAllReveals = false;
        cards.forEach((c) => {
          c.introDone = true;
          c.revealStartMs = nowMs;
          c.revealDelayMs = Math.random() * 120;
        });
      }

      let bestCenterDist = Infinity;
      let bestCenterExp = s.centerIdx;
      const {centers, span} = s.stripLayout;
      const gridRects: GridRect[] = EXPERIMENTS.map((exp, idx) =>
        computeGridRect(idx, exp.orientation, width, height),
      );

      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const xN = wrapSpan(centers[i] - s.pos, span);
        c.lastX = xN;

        const absX = Math.abs(xN);
        if (absX < bestCenterDist) {
          bestCenterDist = absX;
          bestCenterExp = c.index;
        }

        const targetHover = s.hoveredIdx === i ? 1.0 : 0.0;
        c.hoverVal += (targetHover - c.hoverVal) * Math.min(1, dt * 14);
        const scale = 1.0 + 0.015 * c.hoverVal;

        const isVisible = absX < 0.72;
        let rev = 1.12;

        if (!c.introDone) {
          const introProg = (elapsedSec - 0.2 - absX * 0.8) / 0.9;
          if (introProg >= 1.12) {
            c.introDone = true;
            rev = 1.12;
          } else {
            rev = Math.max(0, introProg * 1.12);
          }
          c.wasVisible = isVisible;
        } else {
          if (isVisible && !c.wasVisible) {
            c.revealStartMs = nowMs;
            c.revealDelayMs = Math.random() * 120;
          }
          c.wasVisible = isVisible;

          if (c.revealStartMs !== null) {
            const elapsedRev = nowMs - c.revealStartMs - c.revealDelayMs;
            if (elapsedRev <= 0) {
              rev = 0;
            } else {
              const p = Math.min(1, elapsedRev / 750);
              rev = p * 1.12;
              if (p >= 1) c.revealStartMs = null;
            }
          }
        }

        const gr = gridRects[i];
        c.material.uniforms.uX.value = xN;
        c.material.uniforms.uS.value = scale;
        c.material.uniforms.uGrid.value = s.gridP;
        c.material.uniforms.uGR.value.set(gr.cx, gr.cy, gr.w, gr.h);
        c.material.uniforms.uHover.value = c.hoverVal;
        c.material.uniforms.uRev.value = rev;
        c.material.uniforms.uAlpha.value = 1.0;
        c.material.uniforms.uIsLight.value = s.isLightCurrent;

        const lbl = labelsRef.current[i];
        if (lbl) {
          const isShown = s.gridP >= 0.08 || absX < 0.72;
          if (!isShown) {
            lbl.style.opacity = '0';
          } else {
            const p0 = cardPt(xN, 0, 1, c.exp.orientation, width, height, s.gridP, gr, scale);
            const p1 = cardPt(xN, 1, 1, c.exp.orientation, width, height, s.gridP, gr, scale);
            const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
            const tx = p0.x + 2;
            const ty = p0.y - 0.006 * height;
            lbl.style.opacity = '1';
            lbl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) translateY(-100%) rotate(${angle.toFixed(5)}rad)`;
          }
        }
      }

      if (bestCenterExp !== s.centerIdx) {
        s.centerIdx = bestCenterExp;
        setCenterIndex(bestCenterExp);
        playSquareBlip(1400, s.sfxEnabled);
      }

      const diff = Math.abs(s.target - s.pos);
      if (diff > 0.004) {
        s.wasMoving = true;
        s.scrambleFrame++;
        if (s.scrambleFrame % 3 === 1) {
          setDisplayTitle(makeScrambleCode());
        }
      } else if (s.wasMoving || s.centerIdx !== bestCenterExp) {
        s.wasMoving = false;
        setDisplayTitle(EXPERIMENTS[bestCenterExp].label);
      } else {
        setDisplayTitle((prev) =>
          prev === EXPERIMENTS[bestCenterExp].label ? prev : EXPERIMENTS[bestCenterExp].label,
        );
      }

      const velBoost = Math.min(3.5, diff * 18);
      if (videoRef.current && !s.videoFailed) {
        const rate = Math.max(1.0, Math.min(4.0, 1.0 + velBoost));
        if (Math.abs(videoRef.current.playbackRate - rate) > 0.05) {
          videoRef.current.playbackRate = rate;
        }
      }

      if (s.videoFailed && crossFallbackCanvasRef.current) {
        const cCanvas = crossFallbackCanvasRef.current;
        const cCtx = cCanvas.getContext('2d');
        if (cCtx) {
          s.crossAngle += dt * (1.25 + velBoost * 1.4);
          const cw = cCanvas.width;
          const ch = cCanvas.height;
          const isLight = s.isLightCurrent > 0.5;
          cCtx.fillStyle = isLight ? '#ffffff' : '#000000';
          cCtx.fillRect(0, 0, cw, ch);
          cCtx.save();
          cCtx.translate(cw * 0.5, ch * 0.5);
          const cosA = Math.cos(s.crossAngle);
          const arm = Math.min(cw, ch) * 0.34;
          const thick = arm * 0.28;
          cCtx.scale(Math.max(0.18, Math.abs(cosA)), 1);
          cCtx.strokeStyle = isLight ? 'rgba(24, 21, 29, 0.78)' : 'rgba(231, 228, 238, 0.72)';
          cCtx.fillStyle = isLight ? 'rgba(24, 21, 29, 0.10)' : 'rgba(231, 228, 238, 0.14)';
          cCtx.lineWidth = 2;
          cCtx.beginPath();
          cCtx.moveTo(-thick, -arm);
          cCtx.lineTo(thick, -arm);
          cCtx.lineTo(thick, -thick);
          cCtx.lineTo(arm, -thick);
          cCtx.lineTo(arm, thick);
          cCtx.lineTo(thick, thick);
          cCtx.lineTo(thick, arm);
          cCtx.lineTo(-thick, arm);
          cCtx.lineTo(-thick, thick);
          cCtx.lineTo(-arm, thick);
          cCtx.lineTo(-arm, -thick);
          cCtx.lineTo(-thick, -thick);
          cCtx.closePath();
          cCtx.fill();
          cCtx.stroke();
          cCtx.restore();
        }
      }

      renderer.setRenderTarget(renderTarget);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCamera);

      if (isSoftwareGl) {
        afterDraw(() => requestAnimationFrame(tick));
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    let fontsCancelled = false;
    document.fonts.ready.then(() => {
      if (!fontsCancelled && !disposed) {
        frameId = requestAnimationFrame(tick);
      }
    });

    return () => {
      disposed = true;
      fontsCancelled = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      domEl.removeEventListener('webglcontextlost', onContextLost);

      cardGeo.dispose();
      bgGeo.dispose();
      bgMat.dispose();
      glassGeo.dispose();
      glassMat.dispose();
      placeholderTex.dispose();
      cards.forEach((c) => c.material.dispose());
      textures.forEach((t) => t?.dispose());
      renderTarget.dispose();
      renderer.dispose();

      if (domEl.parentNode === mount) {
        mount.removeChild(domEl);
      }
    };
  }, []);

  const handleToggleGrid = () => {
    const next = !isGridMode;
    setIsGridMode(next);
    stateRef.current.gridTarget = next ? 1 : 0;
    stateRef.current.retriggerAllReveals = true;
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    if (next) {
      playSquareBlip(660, true);
    }
  };

  const handlePaletteSelect = (opt: PaletteOption) => {
    setActivePalette(opt.name);
    stateRef.current.baseTarget.set(opt.rgb[0], opt.rgb[1], opt.rgb[2]);
    stateRef.current.isLightTarget = opt.isLight ? 1.0 : 0.0;
  };

  const handleCrossClick = () => {
    const s = stateRef.current;
    const {centers, span} = s.stripLayout;
    const jumpCards = 3 + Math.floor(Math.random() * 4);
    const nextIdx = (s.centerIdx + jumpCards) % CARD_COUNT;
    const delta = wrapSpan(centers[nextIdx] - s.target, span);
    s.target += delta > 0 ? delta : delta + span;
    playSquareBlip(220, s.sfxEnabled);
  };

  const tickPercent = (centerIndex / Math.max(1, CARD_COUNT - 1)) * 100;
  const activeOrient = renderedExp?.orientation ?? 'horizontal';
  const isDarkTheme = activePalette !== 'BLUSH';

  return (
    <main
      className={isDarkTheme ? 'theme-dark' : undefined}
      style={{cursor: isPointerOnCard && !selectedExp ? 'pointer' : 'default'}}
    >
      <div ref={canvasMountRef} aria-hidden="true" />

      <div className="card-labels-layer" aria-hidden="true">
        {EXPERIMENTS.map((exp, i) => (
          <span
            key={exp.id}
            ref={(el) => {
              labelsRef.current[i] = el;
            }}
            className="card-label"
          >
            {exp.label}
          </span>
        ))}
      </div>

      {/* Top Navigation */}
      <button
        type="button"
        className="nav-btn ui-small hud-lab"
        onClick={() => showToast('LAB.EXP — 23 CARTES NFC')}
      >
        LAB.EXP
      </button>

      <button
        type="button"
        className="nav-btn ui-small hud-grid"
        onClick={handleToggleGrid}
      >
        LIST/GRID
      </button>

      <div className="hud-logo" aria-label="VZX Studio Glyph">
        <svg
          className="hud-logo-svg"
          viewBox="0 0 40 46"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <line x1="20" y1="3" x2="20" y2="33" stroke="var(--txt)" strokeWidth="1.6" />
          <line x1="11" y1="11" x2="29" y2="11" stroke="var(--txt)" strokeWidth="1.6" />
          <line x1="6" y1="20" x2="10" y2="20" stroke="var(--txt)" strokeWidth="1.6" />
          <line x1="30" y1="20" x2="34" y2="20" stroke="var(--txt)" strokeWidth="1.6" />
          <circle cx="20" cy="20" r="7" stroke="var(--txt)" strokeWidth="1.6" fill="var(--base)" />
          <circle cx="20" cy="20" r="2.4" fill="var(--txt)" />
          <line x1="20" y1="33" x2="13" y2="43" stroke="var(--txt)" strokeWidth="1.6" />
          <line x1="20" y1="33" x2="27" y2="43" stroke="var(--txt)" strokeWidth="1.6" />
        </svg>
        <span className="hud-logo-text">VZX</span>
      </div>

      <button
        type="button"
        className="nav-btn ui-small hud-about"
        onClick={() => showToast('VEKTOR LAB · BRAND NFC STUDIO')}
      >
        ABOUT
      </button>

      <button
        type="button"
        className="nav-btn ui-small hud-talk"
        onClick={() => showToast('HELLO@VEKTOR.LAB')}
      >
        LET&apos;S TALK
      </button>

      {/* Spinning Cross */}
      <button
        type="button"
        className="cross-wrap"
        onClick={handleCrossClick}
        aria-label="Jump ahead 3 to 6 cards"
        style={{
          opacity: isGridMode ? 0 : 1,
          pointerEvents: isGridMode ? 'none' : 'auto',
        }}
      >
        {!videoFailed ? (
          <video
            ref={videoRef}
            className="cross-media cross-video-invert"
            src={CROSS_VIDEO_URL}
            autoPlay
            muted
            loop
            playsInline
            crossOrigin="anonymous"
            onCanPlay={() => setVideoLoaded(true)}
            onError={() => setVideoFailed(true)}
          />
        ) : (
          <canvas
            ref={crossFallbackCanvasRef}
            width={382}
            height={216}
            className="cross-media"
          />
        )}
      </button>

      {/* Giant Scramble Title & 1px Rule with Sliding Tick */}
      <h1 className="hero-title" style={{opacity: isGridMode ? 0 : 1}}>
        {displayTitle}
      </h1>

      <div
        className="hero-rule"
        style={{opacity: isGridMode ? 0 : 1}}
        aria-hidden="true"
      >
        <span className="hero-tick" style={{left: `${tickPercent}%`}} />
      </div>

      {/* Footer */}
      <button
        type="button"
        className="nav-btn ui-small foot-sfx sfx-btn"
        onClick={handleToggleSfx}
        aria-pressed={sfxEnabled}
      >
        <svg
          width="14"
          height="12"
          viewBox="0 0 16 14"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M2 5H5L9 2V12L5 9H2V5Z" stroke="currentColor" strokeWidth="1.2" />
          {sfxEnabled && (
            <>
              <path
                d="M11.5 4.5C12.3 5.3 12.3 8.7 11.5 9.5"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <path
                d="M13.5 3C14.9 4.5 14.9 9.5 13.5 11"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
        <span>SFX</span>
      </button>

      <div className="ui-small foot-hub">EXPERIMENTS HUB</div>
      <div className="ui-small foot-vektor">VEKTOR</div>
      <div className="ui-small foot-copy">©2026</div>

      <div className="foot-palette" role="group" aria-label="Background palette">
        {PALETTES.map((opt) => {
          const active = activePalette === opt.name;
          return (
            <button
              key={opt.name}
              type="button"
              className={`palette-btn ${active ? 'is-active' : ''}`}
              onClick={() => handlePaletteSelect(opt)}
            >
              {active ? `▪ ${opt.name}` : opt.name}
            </button>
          );
        })}
      </div>

      {/* Centered Toast */}
      {toastMsg && (
        <div className="studio-toast" role="status">
          <img
            src="/assets/aistudio/logo_eac7d781.png"
            alt="BRAND NFC"
            className="studio-toast-logo"
          />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Detail Curtain Overlay */}
      <div
        className={`detail-overlay ${selectedExp ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!selectedExp}
      >
        <button
          type="button"
          className="nav-btn ui-small close-btn"
          onClick={closeExperiment}
        >
          CLOSE
        </button>

        {renderedExp && (
          <div className="detail-grid">
            <div className={`detail-media-frame is-${activeOrient}`}>
              <img
                src={detailImgSrc}
                alt={renderedExp.label}
                className="detail-media-img"
              />
              <div className={`detail-blocks-grid is-${activeOrient}`} aria-hidden="true">
                {revealedCells.map((isRev, idx) => (
                  <div
                    key={idx}
                    className={`detail-block-cell ${isRev ? 'is-revealed' : ''}`}
                  />
                ))}
              </div>
            </div>

            <div className="detail-meta">
              <div className="detail-index">
                CARTE {String(renderedExp.index + 1).padStart(2, '0')} ·{' '}
                {renderedExp.orientation === 'vertical' ? 'FORMAT VERTICAL' : 'FORMAT HORIZONTAL'}
              </div>
              <h2 className="detail-title">{renderedExp.label}</h2>
              <p className="detail-desc">{renderedExp.description}</p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
