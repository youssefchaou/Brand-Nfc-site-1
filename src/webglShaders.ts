import {CardOrientation, HORIZONTAL_ASPECT, VERTICAL_ASPECT} from './experiments';

export const BG_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
`;

export const BG_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uBase;
uniform float uTime;
uniform float uIsLight;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 centered = vUv - 0.5;
  float radial = clamp(length(centered) * 1.41421356, 0.0, 1.0);
  vec3 darkBg = uBase * (1.0 + 0.25 * (1.0 - radial));
  vec3 lightBg = uBase * (0.98 + 0.025 * (1.0 - radial));
  vec3 col = mix(darkBg, lightBg, uIsLight);
  float grain = (hash12(gl_FragCoord.xy + fract(uTime * 19.37) * 100.0) - 0.5) * 0.010;
  col += grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const CARD_VERTEX_SHADER = /* glsl */ `
uniform vec2 uRes;
uniform float uX;
uniform float uS;
uniform float uGrid;
uniform vec4 uGR;
uniform float uAspect;
uniform float uIsVert;

varying vec2 vUv;
varying vec2 vCardSize;

void main() {
  vUv = uv;
  float W = uRes.x;
  float H = uRes.y;
  float isMob = step(W, 759.5);
  float distMul = mix(1.0, 1.6, isMob);
  float topBase = mix(0.217, 0.26, isMob);
  float botBase = mix(0.659, 0.60, isMob);

  // Smile band vertical curve factor (1.0 at center -> ~0.72 at edges)
  float bandCenterH = H * (botBase - topBase);

  // Base unscaled strip card dimensions respecting true horizontal or vertical NFC card aspect
  float horizW = mix(0.245 * W, 0.52 * W, isMob);
  float vertH = mix(0.415 * H, 0.34 * H, isMob);

  float baseCardW = mix(horizW, vertH * uAspect, uIsVert);
  float baseCardH = mix(horizW / uAspect, vertH, uIsVert);

  // Clamp horizontal card height to never exceed smile band height on ultra-wide/short viewports
  float fitH = min(1.0, (bandCenterH * 0.86) / max(1.0, baseCardH));
  baseCardW *= fitH;
  baseCardH *= fitH;

  float stripX = (0.5 + uX) * W + position.x * baseCardW * uS;
  float dxn = (stripX - 0.5 * W) / W;

  float topY = H * (topBase - 0.03 * smoothstep(0.30, 0.45, abs(dxn) * distMul));
  float botY = H * (botBase - 0.135 * smoothstep(0.12, 0.39, abs(uX) * distMul));
  float midY = 0.5 * (topY + botY);

  // Scale card proportionally along the smile curve as band height steps up near edges
  float curveRatio = clamp((botY - topY) / max(1.0, bandCenterH), 0.55, 1.1);
  float stripCardW = baseCardW * curveRatio;
  float stripCardH = baseCardH * curveRatio;

  // Recompute stripX with curved width so aspect stays exact across the smile arc
  stripX = (0.5 + uX) * W + position.x * stripCardW * uS;
  float stripY = midY - position.y * stripCardH * uS;

  float gridX = uGR.x + position.x * uGR.z * uS;
  float gridY = uGR.y - position.y * uGR.w * uS;

  float finalX = mix(stripX, gridX, uGrid);
  float finalY = mix(stripY, gridY, uGrid);

  vCardSize = mix(vec2(stripCardW, stripCardH), uGR.zw, uGrid) * uS;

  float ndcX = (finalX / W) * 2.0 - 1.0;
  float ndcY = 1.0 - (finalY / H) * 2.0;

  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
}
`;

export const CARD_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uTex;
uniform float uLoaded;
uniform float uHover;
uniform float uRev;
uniform float uSeed;
uniform float uAlpha;
uniform vec2 uBlockDims;
uniform float uIsLight;

varying vec2 vUv;
varying vec2 vCardSize;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sdRoundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  if (uAlpha <= 0.002) {
    discard;
  }

  // Real CR80 card corner radius (~5.8% of shorter card edge)
  vec2 halfSize = vCardSize * 0.5;
  float radius = min(vCardSize.x, vCardSize.y) * 0.058;
  vec2 p = (vUv - 0.5) * vCardSize;
  float d = sdRoundRect(p, halfSize, radius);
  float sdfAlpha = (1.0 - smoothstep(-0.8, 0.8, d)) * uAlpha;
  if (sdfAlpha <= 0.002) {
    discard;
  }

  vec3 loadPlaceholder = mix(vec3(0.05), vec3(0.92, 0.86, 0.88), uIsLight);
  vec4 texSample = uLoaded > 0.5 ? texture2D(uTex, vUv) : vec4(loadPlaceholder, 1.0);
  float edgeAlpha = sdfAlpha * texSample.a;
  if (edgeAlpha <= 0.002) {
    discard;
  }

  vec3 imgCol = texSample.rgb;

  // Block-reveal glitch (7x5 horizontal, 5x7 vertical)
  vec2 cell = floor(clamp(vUv, 0.0, 0.9999) * uBlockDims);
  float r = hash21(cell + vec2(uSeed, uSeed * 0.37)) * 0.92 + 0.04;

  vec3 darkBlock = mix(vec3(0.043, 0.043, 0.058), vec3(0.91, 0.82, 0.845), uIsLight);
  vec3 col = imgCol;

  if (r > uRev) {
    col = darkBlock;
    edgeAlpha = sdfAlpha;
  } else if (uRev - r < 0.12) {
    vec2 cellCenterUv = (cell + 0.5) / uBlockDims;
    vec3 pixCol = uLoaded > 0.5 ? texture2D(uTex, cellCenterUv).rgb * 0.8 : loadPlaceholder * 0.8;
    col = mix(imgCol, pixCol, 0.85);
  }

  // Subtle hairline edge on light Blush background so white cards stay crisp
  float rimBorder = smoothstep(-1.6, -0.3, d) * (1.0 - smoothstep(-0.2, 0.4, d));
  col = mix(col, vec3(0.14, 0.11, 0.13), rimBorder * 0.14 * uIsLight);

  // Hover brighten 8% (or gentle contrast lift on light)
  col *= 1.0 + (0.08 - 0.06 * uIsLight) * uHover;

  gl_FragColor = vec4(col, edgeAlpha);
}
`;

export const GLASS_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
`;

export const GLASS_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uSceneTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uIsLight;

varying vec2 vUv;

float sdViewportRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float W = uRes.x;
  float H = uRes.y;
  float minDim = min(W, H);
  vec2 px = vUv * uRes;
  vec2 center = uRes * 0.5;
  float cornerR = 0.22 * minDim;

  float sdf = sdViewportRoundBox(px - center, center, cornerR);
  float d = max(-sdf, 0.0);

  float rim = 0.17 * minDim * (1.0 + 0.30 * smoothstep(0.25, 0.0, vUv.y));
  float t = clamp(1.0 - d / rim, 0.0, 1.0);

  // Outward normal via finite differences
  float eps = 1.5;
  float dx = sdViewportRoundBox(px + vec2(eps, 0.0) - center, center, cornerR) - sdf;
  float dy = sdViewportRoundBox(px + vec2(0.0, eps) - center, center, cornerR) - sdf;
  vec2 n = normalize(vec2(dx, dy) + vec2(1e-6));
  vec2 tang = vec2(-n.y, n.x);

  vec2 refrOffset = n * (t * t) * rim * 0.46;
  float spread = (t * t * t) * 0.003 * minDim;

  vec3 col = vec3(0.0);
  for (int i = -2; i <= 2; i++) {
    vec2 tShift = tang * (float(i) * spread);
    vec2 uvR = clamp((px - refrOffset * 1.06 + tShift) / uRes, 0.001, 0.999);
    vec2 uvG = clamp((px - refrOffset * 1.00 + tShift) / uRes, 0.001, 0.999);
    vec2 uvB = clamp((px - refrOffset * 0.94 + tShift) / uRes, 0.001, 0.999);
    col.r += texture2D(uSceneTex, uvR).r;
    col.g += texture2D(uSceneTex, uvG).g;
    col.b += texture2D(uSceneTex, uvB).b;
  }
  col /= 5.0;

  // 3 independent drifting RGB edge light fields
  float ang = atan((px.y - 0.5 * H) / H, (px.x - 0.5 * W) / W);
  float T = uTime;

  float lr = 0.5 + 0.5 * (0.62 * sin(2.0 * ang + 0.55 * T) + 0.38 * sin(3.0 * ang - 0.41 * T + 1.7));
  float lg = 0.5 + 0.5 * (0.62 * sin(2.0 * ang - 0.47 * T + 2.3) + 0.38 * sin(1.0 * ang - 0.33 * T + 4.1));
  float lb = 0.5 + 0.5 * (0.62 * sin(1.0 * ang + 0.38 * T + 4.6) + 0.38 * sin(3.0 * ang + 0.52 * T + 0.9));

  float R = smoothstep(0.32, 0.9, lr);
  float G = smoothstep(0.32, 0.9, lg);
  float B = smoothstep(0.32, 0.9, lb);
  G *= 1.0 - 0.65 * R;

  float xEdge = min(px.x, W - px.x);
  float bottom = px.y;
  float top = H - px.y;
  float k = clamp(min(xEdge / (0.12 * W), min(bottom / (0.19 * H), top / (0.09 * H))), 0.0, 1.0);
  float mask = pow(1.0 - k, 1.7);

  vec3 light = vec3(R, G, B) + vec3(0.16, 0.15, 0.34);
  float luma = dot(light, vec3(0.299, 0.587, 0.114));
  light = mix(light, vec3(luma), 0.12);

  vec3 darkPass = col + light * mask * 0.34;
  vec3 prism = clamp(light, 0.0, 1.0);
  vec3 lightPass = clamp(col + (prism - 0.66) * mask * 0.22, 0.0, 1.0);

  gl_FragColor = vec4(mix(darkPass, lightPass, uIsLight), 1.0);
}
`;

export interface GridRect {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export function smoothstepJs(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function lerpJs(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getBaseCardWidthRatio(orientation: CardOrientation, W: number, H: number): number {
  const isMob = W < 760;
  const topBase = isMob ? 0.26 : 0.217;
  const botBase = isMob ? 0.6 : 0.659;
  const bandCenterH = H * (botBase - topBase);

  const horizW = isMob ? 0.52 * W : 0.245 * W;
  const vertH = isMob ? 0.34 * H : 0.415 * H;

  let baseCardW = orientation === 'horizontal' ? horizW : vertH * VERTICAL_ASPECT;
  const baseCardH = orientation === 'horizontal' ? horizW / HORIZONTAL_ASPECT : vertH;

  const fitH = Math.min(1.0, (bandCenterH * 0.86) / Math.max(1.0, baseCardH));
  baseCardW *= fitH;
  return baseCardW / Math.max(1, W);
}

export function computeGridRect(
  cardIdx: number,
  orientation: CardOrientation,
  W: number,
  H: number,
): GridRect {
  const isMob = W < 760;
  const cols = isMob ? 4 : 6;
  const rows = isMob ? 6 : 4;
  const col = cardIdx % cols;
  const row = Math.floor(cardIdx / cols);

  const cellW = isMob ? 0.205 * W : 0.128 * W;
  const cellH = isMob ? 0.112 * H : 0.168 * H;
  const colGap = isMob ? 0.024 * W : 0.014 * W;
  const rowGap = isMob ? 0.018 * H : 0.026 * H;

  const totalW = cols * cellW + (cols - 1) * colGap;
  const totalH = rows * cellH + (rows - 1) * rowGap;

  const startX = (W - totalW) * 0.5 + cellW * 0.5;
  const startY = (H - totalH) * 0.5 + cellH * 0.5;

  const aspect = orientation === 'horizontal' ? HORIZONTAL_ASPECT : VERTICAL_ASPECT;
  let w = cellW;
  let h = w / aspect;
  if (h > cellH) {
    h = cellH;
    w = h * aspect;
  }

  return {
    cx: startX + col * (cellW + colGap),
    cy: startY + row * (cellH + rowGap),
    w,
    h,
  };
}

export function cardPt(
  uX: number,
  u: number,
  v: number,
  orientation: CardOrientation,
  W: number,
  H: number,
  gridP: number,
  gridRect: GridRect,
  hoverScale: number,
): {x: number; y: number} {
  const isMob = W < 760;
  const distMul = isMob ? 1.6 : 1.0;
  const topBase = isMob ? 0.26 : 0.217;
  const botBase = isMob ? 0.6 : 0.659;
  const bandCenterH = H * (botBase - topBase);

  const aspect = orientation === 'horizontal' ? HORIZONTAL_ASPECT : VERTICAL_ASPECT;
  const horizW = isMob ? 0.52 * W : 0.245 * W;
  const vertH = isMob ? 0.34 * H : 0.415 * H;

  let baseCardW = orientation === 'horizontal' ? horizW : vertH * aspect;
  let baseCardH = orientation === 'horizontal' ? horizW / aspect : vertH;
  const fitH = Math.min(1.0, (bandCenterH * 0.86) / Math.max(1.0, baseCardH));
  baseCardW *= fitH;
  baseCardH *= fitH;

  const posX = u - 0.5;
  const posY = v - 0.5;

  const preStripX = (0.5 + uX) * W + posX * baseCardW * hoverScale;
  const dxn = (preStripX - 0.5 * W) / W;

  const topY = H * (topBase - 0.03 * smoothstepJs(0.3, 0.45, Math.abs(dxn) * distMul));
  const botY = H * (botBase - 0.135 * smoothstepJs(0.12, 0.39, Math.abs(uX) * distMul));
  const midY = 0.5 * (topY + botY);

  const curveRatio = Math.max(0.55, Math.min(1.1, (botY - topY) / Math.max(1.0, bandCenterH)));
  const stripCardW = baseCardW * curveRatio;
  const stripCardH = baseCardH * curveRatio;

  const stripX = (0.5 + uX) * W + posX * stripCardW * hoverScale;
  const stripY = midY - posY * stripCardH * hoverScale;

  const gridX = gridRect.cx + posX * gridRect.w * hoverScale;
  const gridY = gridRect.cy - posY * gridRect.h * hoverScale;

  return {
    x: lerpJs(stripX, gridX, gridP),
    y: lerpJs(stripY, gridY, gridP),
  };
}

export function hitTestCard(
  mx: number,
  my: number,
  uX: number,
  orientation: CardOrientation,
  W: number,
  H: number,
  gridP: number,
  gridRect: GridRect,
  hoverScale: number,
): boolean {
  const pLeft = cardPt(uX, 0, 1, orientation, W, H, gridP, gridRect, hoverScale);
  const pRight = cardPt(uX, 1, 1, orientation, W, H, gridP, gridRect, hoverScale);
  if (mx < pLeft.x || mx > pRight.x) return false;
  const u = (mx - pLeft.x) / Math.max(1e-4, pRight.x - pLeft.x);
  const pTop = cardPt(uX, u, 1, orientation, W, H, gridP, gridRect, hoverScale);
  const pBot = cardPt(uX, u, 0, orientation, W, H, gridP, gridRect, hoverScale);
  return my >= pTop.y && my <= pBot.y;
}
