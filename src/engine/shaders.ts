export const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);

out vec2 vUv;

void main() {
  vec2 pos = POS[gl_VertexID];
  // Top-down UV for scene pass: (0,0) top-left -> (1,1) bottom-right
  vUv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const POST_VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;

const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);

out vec2 vUv;

void main() {
  vec2 pos = POS[gl_VertexID];
  // Native OpenGL bottom-up UV for upright FBO passes
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

/**
 * Pass 1: Multi-World 2.5D Depth-Driven Editorial Water Footer Optical Engine.
 * Supports 5 structurally distinct water worlds & typography treatments:
 *  - 01 MIZUKI: upward sunlit Japanese spring (Snell window + crisp god-ray needles + Instrument Serif)
 *  - 02 TIDAL: Prussian cyanotype sea swell (negative-inversion photogram text + Cormorant Italic)
 *  - 03 SOLIS: modernist swimming pool (crisp caustic grid + underwater pool shadow + Syne architectural)
 *  - 04 KAIYO: tranquil Kyoto ink koi pond (concentric zen ripples + Bodoni Moda mineral-ink serif)
 *  - 05 PRISM: abstract rising bubble optics (3-layer hollow rising bubbles + RGB dispersion + Fraunces Italic)
 */
export const SCENE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outGlow;

uniform sampler2D uPlateTex;
uniform sampler2D uTextTex;
uniform sampler2D uDepthTex;

uniform vec2 uResolution;
uniform vec2 uPlateSize;
uniform float uTime;
uniform vec2 uPointer;       // -1..1 damped pointer position
uniform vec2 uPointerUv;     // 0..1 cursor UV for interactive water wake
uniform float uPointerHover; // 0..1 smooth hover presence
uniform vec4 uTextRect;      // (x0, y0, w, h)
uniform int uWordmarkStyle;  // 0=mizuki, 1=tidal, 2=solis, 3=kaiyo, 4=prism

uniform float uEffectTopY;
uniform float uEffectFadeBand;
uniform float uParallaxDepth;
uniform float uBreathStrength;
uniform float uRefractStrength;
uniform float uRefractScale;
uniform vec2 uFlowDir;

uniform vec3 uCausticColor;
uniform float uCausticIntensity;
uniform float uCausticScale;
uniform float uCausticSoftness;
uniform float uCausticSunWeight;

uniform vec3 uRayColor;
uniform float uRayIntensity;
uniform vec2 uRayOrigin;
uniform float uRaySharpness;
uniform float uRaySpread;
uniform float uRayOcclusion;

uniform vec2 uSnellCenter;
uniform vec3 uSnellColor;
uniform float uSnellIntensity;

uniform float uRippleIntensity;
uniform float uBubbleIntensity;
uniform float uPrismStrength;

uniform float uSparkleIntensity;
uniform float uSparkleSharpness;
uniform float uMoteIntensity;
uniform float uWaterLift;

uniform vec3 uTextTint;
uniform vec3 uTextAccent;
uniform vec3 uTextOutline;
uniform float uTextOutlineAlpha;

// -----------------------------------------------------------------------------
// Noise, Voronoi & Painterly Optical Water Primitives
// -----------------------------------------------------------------------------

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.02 + vec2(11.3, 6.7);
    a *= 0.5;
  }
  return v;
}

vec2 voronoi(vec2 x, float time, float wobble) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md1 = 8.0;
  float md2 = 8.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      vec2 anim = 0.5 + 0.36 * sin(time * wobble + 6.2831 * o);
      vec2 r = g + anim - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  return vec2(sqrt(md1), sqrt(md2) - sqrt(md1));
}

float waterHeight(vec2 p, float t) {
  vec2 flow = uFlowDir * t * 0.44;
  float w1 = fbm(p * uRefractScale - flow);
  float w2 = fbm(p * (uRefractScale * 1.85) + flow * 0.72 + vec2(w1 * 1.35, -w1 * 1.05));
  return w1 * 0.58 + w2 * 0.42;
}

float opticalCaustics(vec2 p, float t) {
  vec2 flow = uFlowDir * t * 0.24;
  vec2 warp = vec2(
    fbm(p * 1.15 - flow),
    fbm(p * 1.15 + flow * 0.82 + 5.7)
  );
  vec2 q = p + (warp - 0.5) * 0.78;

  vec2 v1 = voronoi(q * uCausticScale - flow * 0.40, t, 0.78);
  vec2 v2 = voronoi(q * (uCausticScale * 1.38) + vec2(3.7, -2.9) - flow * 0.72, t * 0.88, 0.68);

  float ridge1 = 1.0 - smoothstep(0.01, 0.22 + uCausticSoftness * 0.14, v1.y);
  float ridge2 = 1.0 - smoothstep(0.01, 0.22 + uCausticSoftness * 0.14, v2.y);
  float ridgeWeb = pow(clamp(ridge1 * 0.64 + ridge2 * 0.54, 0.0, 1.25), 1.28);

  float blob1 = smoothstep(0.46, 0.10, v1.x);
  float blob2 = smoothstep(0.42, 0.08, v2.x);
  float dapple = clamp(blob1 * 0.78 + blob2 * 0.46, 0.0, 1.15);

  return mix(ridgeWeb, max(ridgeWeb * 0.82, dapple * 0.88), uCausticSoftness);
}

vec2 coverUv(vec2 uv, vec2 viewSize, vec2 imgSize, float safeZoom) {
  float viewAspect = viewSize.x / max(1.0, viewSize.y);
  float imgAspect = imgSize.x / max(1.0, imgSize.y);
  vec2 scale = vec2(1.0);
  if (viewAspect > imgAspect) {
    scale.y = imgAspect / viewAspect;
  } else {
    scale.x = viewAspect / imgAspect;
  }
  scale *= safeZoom;
  return (uv - 0.5) * scale + 0.5;
}

vec2 parallaxOcclusionUv(vec2 baseUv, vec2 viewShift, float activeMask) {
  vec2 maxOff = viewShift * activeMask;
  if (dot(maxOff, maxOff) < 1e-8) {
    return baseUv;
  }

  const float FOCUS = 0.42;
  const int STEPS = 10;
  float stepH = 1.0 / float(STEPS);

  vec2 uvStart = baseUv - maxOff * (1.0 - FOCUS);
  vec2 uvDelta = maxOff * stepH;

  vec2 curUv = uvStart;
  float curLayer = 1.0;
  float curDepth = texture(uDepthTex, clamp(curUv, 0.002, 0.998)).r;

  vec2 prevUv = curUv;
  float prevLayer = curLayer;
  float prevDepth = curDepth;

  for (int i = 0; i < STEPS; i++) {
    if (curLayer <= curDepth) {
      break;
    }
    prevUv = curUv;
    prevLayer = curLayer;
    prevDepth = curDepth;

    curUv += uvDelta;
    curLayer -= stepH;
    curDepth = texture(uDepthTex, clamp(curUv, 0.002, 0.998)).r;
  }

  float afterDiff = curDepth - curLayer;
  float beforeDiff = prevLayer - prevDepth;
  float weight = clamp(afterDiff / max(1e-4, afterDiff + beforeDiff), 0.0, 1.0);
  vec2 hitUv = mix(curUv, prevUv, weight);

  vec4 hitMask = texture(uDepthTex, clamp(hitUv, 0.002, 0.998));
  float editorialPin = smoothstep(0.02, 0.28, hitMask.g);
  return mix(baseUv, hitUv, editorialPin);
}

/**
 * Serene concentric Zen pond ripples (for 04 KAIYO).
 * Returns vec3(refractDisp.x, refractDisp.y, softSilverRingHighlight).
 */
vec3 computeZenPondRipples(vec2 uv, float aspect, float t, vec2 viewShift) {
  if (uRippleIntensity <= 0.01) return vec3(0.0);

  vec2 disp = vec2(0.0);
  float ringLight = 0.0;

  // 4 periodic serene ripple origins around the swimming koi and calm pond expanse
  vec2 centers[4] = vec2[4](
    vec2(0.67, 0.69),
    vec2(0.51, 0.74),
    vec2(0.32, 0.60),
    vec2(0.74, 0.56)
  );
  float offsets[4] = float[4](0.0, 0.28, 0.55, 0.80);

  for (int i = 0; i < 4; i++) {
    float cycle = fract(t * 0.14 + offsets[i]);
    float radius = 0.02 + cycle * 0.34;
    float fade = sin(cycle * 3.14159) * (1.0 - cycle * 0.55);

    vec2 c = centers[i] - viewShift * 0.25;
    vec2 rel = (uv - c) * vec2(aspect, 1.35);
    float d = length(rel);

    // Double harmonic thin concentric ring
    float band1 = exp(-pow((d - radius) * 44.0, 2.0));
    float band2 = exp(-pow((d - (radius - 0.035)) * 38.0, 2.0)) * 0.55 * smoothstep(0.05, 0.14, radius);
    float wave = sin((d - radius) * 78.0) * (band1 + band2) * fade;

    vec2 dir = rel / max(0.004, d);
    disp += dir * wave * 0.0026;
    ringLight += (band1 * 0.75 + band2 * 0.55) * fade * smoothstep(0.01, 0.04, d);
  }

  return vec3(disp, ringLight) * uRippleIntensity;
}

/**
 * 3-Layer Depth-Parallax Rising Hollow Translucent Bubbles (for 05 PRISM).
 * Returns vec3(rgbBubbleGlow) with subtle crescent specular rim & chromatic pastel tint.
 */
vec3 computeRisingBubbles(vec2 uv, float aspect, float t, vec2 viewShift, float waterMask) {
  if (uBubbleIntensity <= 0.01) return vec3(0.0);
  vec3 total = vec3(0.0);

  for (int i = 0; i < 24; i++) {
    float fi = float(i) + 12.0;
    vec2 rnd = hash22(vec2(fi * 17.91, fi * 43.37 + 3.1));
    int layerIdx = i % 3;
    float layerDepth = layerIdx == 0 ? 0.22 : (layerIdx == 1 ? 0.54 : 0.86);

    // Diagonal rising stream sweeping from bottom-left toward upper-right
    float progress = fract(rnd.y + t * mix(0.032, 0.068, layerDepth));
    float streamX = mix(0.10, 0.94, progress) + (rnd.x - 0.5) * 0.34 + sin(t * (1.1 + rnd.x) + fi) * 0.014;
    float streamY = mix(0.98, uEffectTopY + 0.04, progress);

    vec2 layerShift = viewShift * (layerDepth - 0.42) * 1.55;
    vec2 pos = vec2(streamX, streamY) - layerShift;
    vec2 rel = (uv - pos) * vec2(aspect, 1.0);
    float d = length(rel);

    float rad = mix(0.0055, 0.0165, layerDepth) * (0.65 + rnd.x * 0.70);
    float lifeFade = smoothstep(0.0, 0.14, progress) * smoothstep(1.0, 0.82, progress);

    // Delicate translucent hollow rim + crisp upper-left crescent highlight
    float rim = exp(-pow((d - rad) / max(0.0009, rad * 0.16), 2.0));
    vec2 glintPos = vec2(-rad * 0.36, -rad * 0.36);
    float crescent = exp(-dot(rel - glintPos, rel - glintPos) / max(1e-6, rad * rad * 0.11));
    float innerMist = smoothstep(rad, 0.0, d) * 0.10;

    // Subtle prismatic pastel hue shift per bubble
    vec3 tint = mix(vec3(0.76, 0.95, 1.0), vec3(1.0, 0.86, 0.78), fract(rnd.x * 3.1));
    tint = mix(tint, vec3(0.86, 0.84, 1.0), smoothstep(0.55, 0.90, rnd.y) * 0.45);

    float vis = lifeFade * mix(0.45, 0.92, layerDepth);
    total += (tint * (rim * 0.62 + innerMist) + vec3(1.0) * crescent * 0.88) * vis;
  }

  return total * uBubbleIntensity * waterMask;
}

float computeHighSunRays(vec2 uv, float aspect, float t, vec2 rayParallax, float topMask) {
  if (uRayIntensity <= 0.005) return 0.0;

  vec2 uvRay = uv + rayParallax;
  vec2 origin = uRayOrigin + rayParallax * 0.55;
  float total = 0.0;

  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    vec2 rnd = hash22(vec2(fi * 19.73 + 1.1, fi * 37.21 + 4.3));

    float slot = (fi + 0.5) / 12.0 - 0.5;
    float entryX = clamp(origin.x + slot * 0.66 + sin(t * (0.24 + rnd.x * 0.22) + fi * 1.7) * 0.022, 0.06, 0.94);
    float entryY = max(0.02, uEffectTopY + 0.02) + rnd.y * 0.14;

    vec2 startPt = vec2(entryX, entryY);
    vec2 dir = normalize((startPt - origin) * vec2(aspect, 1.0));
    vec2 rel = (uvRay - startPt) * vec2(aspect, 1.0);

    float along = dot(rel, dir);
    float perp = abs(rel.x * (-dir.y) + rel.y * dir.x);

    float baseW = (0.0028 + rnd.x * 0.0054) * mix(3.8, 0.92, uRaySharpness);
    float width = baseW * (1.0 + max(0.0, along) * uRaySpread);

    float core = exp(-pow(perp / max(0.0009, width * 0.36), 2.0));
    float feather = exp(-pow(perp / max(0.0024, width * 1.18), 2.0)) * 0.40;

    float rayLen = 0.28 + rnd.y * 0.34;
    float entryFade = smoothstep(-0.015, 0.055, along);
    float tailFade = exp(-max(0.0, along) / rayLen);

    float wave = 0.5 + 0.5 * sin(t * (0.90 + rnd.x * 1.45) + fi * 2.83);
    float pulse = mix(0.20, 1.0, pow(wave, mix(1.4, 2.7, uRaySharpness)));
    float flankWeight = 1.0 - abs(slot) * 0.48;

    total += (core * 0.72 + feather) * entryFade * tailFade * pulse * flankWeight;
  }

  return total * uRayIntensity * 0.76 * topMask;
}

float computeSunlitSparkles(vec2 uv, float aspect, float t, vec2 sparkleParallax, float safeZoom) {
  if (uSparkleIntensity <= 0.01) return 0.0;
  float total = 0.0;
  vec2 uvSp = uv + sparkleParallax;

  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    vec2 rnd = hash22(vec2(fi * 17.31 + 3.1, fi * 43.17 + 2.1));

    float sx = 0.08 + rnd.x * 0.84 + sin(t * (0.36 + rnd.x * 0.38) + fi) * 0.007;
    float sy = max(0.08, uEffectTopY + 0.03) + pow(rnd.y, 1.15) * (0.62 - uEffectTopY * 0.50);
    vec2 anchorUv = vec2(sx, sy);

    vec2 anchorPlateUv = coverUv(anchorUv, uResolution, uPlateSize, safeZoom);
    vec4 anchorOpt = texture(uDepthTex, clamp(anchorPlateUv, 0.002, 0.998));
    float gate = smoothstep(0.30, 0.70, anchorOpt.b) * smoothstep(0.35, 0.75, anchorOpt.g) * (1.0 - smoothstep(0.35, 0.75, anchorOpt.a));
    if (gate <= 0.01) continue;

    vec2 d = (uvSp - anchorUv) * vec2(aspect, 1.0);
    float phase = t * (1.5 + rnd.x * 2.1) + fi * 2.73;
    float twinkle = pow(max(0.0, 0.5 + 0.5 * sin(phase)), 2.6);
    float sc = (0.0068 + rnd.y * 0.0108) * (0.65 + 0.48 * twinkle);

    float ax = abs(d.x) / sc;
    float ay = abs(d.y) / sc;
    float armTight = mix(2.4, 11.0, uSparkleSharpness);

    float crossH = exp(-ax * 1.15) * exp(-ay * armTight);
    float crossV = exp(-ay * 1.15) * exp(-ax * armTight);
    float core = exp(-(ax * ax + ay * ay) * mix(0.8, 3.2, uSparkleSharpness));

    total += ((crossH + crossV) * 0.92 * uSparkleSharpness + core * 0.85) * twinkle * gate;
  }

  for (int i = 0; i < 30; i++) {
    float fi = float(i) + 14.0;
    vec2 rnd = hash22(vec2(fi * 29.13 + 1.7, fi * 53.71 + 7.4));

    float sx = 0.08 + rnd.x * 0.84 + sin(t * 0.48 + fi) * 0.005;
    float sy = max(0.06, uEffectTopY + 0.02) + rnd.y * (0.64 - uEffectTopY * 0.52);
    vec2 anchorUv = vec2(sx, sy);

    vec2 anchorPlateUv = coverUv(anchorUv, uResolution, uPlateSize, safeZoom);
    vec4 anchorOpt = texture(uDepthTex, clamp(anchorPlateUv, 0.002, 0.998));
    float gate = smoothstep(0.34, 0.74, anchorOpt.b) * smoothstep(0.38, 0.78, anchorOpt.g) * (1.0 - smoothstep(0.35, 0.75, anchorOpt.a));
    if (gate <= 0.01) continue;

    vec2 d = (uvSp - anchorUv) * vec2(aspect, 1.0);
    float twinkle = pow(max(0.0, 0.5 + 0.5 * sin(t * (2.1 + rnd.x * 2.6) + fi * 3.17)), 3.2);
    float sc = 0.0022 + rnd.x * 0.0028;

    float ax = abs(d.x) / sc;
    float ay = abs(d.y) / sc;
    float pin = exp(-(ax * ax + ay * ay) * 1.9)
              + (exp(-ax * 1.4) * exp(-ay * 6.8) + exp(-ay * 1.4) * exp(-ax * 6.8)) * 0.48 * uSparkleSharpness;
    total += pin * twinkle * gate * 0.76;
  }

  return total * uSparkleIntensity;
}

float computeParallaxMotes(vec2 uv, float aspect, float t, vec2 viewShift, float occluder, float waterMask) {
  if (uMoteIntensity <= 0.01) return 0.0;
  float motes = 0.0;

  for (int i = 0; i < 27; i++) {
    float fi = float(i) + 40.0;
    vec2 rnd = hash22(vec2(fi * 19.1, fi * 37.9 + 4.2));
    int layerIdx = i % 3;
    float layerDepth = layerIdx == 0 ? 0.18 : (layerIdx == 1 ? 0.48 : 0.82);

    vec2 layerShift = viewShift * (layerDepth - 0.42) * 1.35;
    float driftSpeed = mix(0.008, 0.022, layerDepth);
    float mx = fract(rnd.x + t * driftSpeed * uFlowDir.x + sin(t * 0.34 + fi) * 0.014);
    float my = mix(max(0.08, uEffectTopY + 0.06), 0.96, fract(rnd.y - t * driftSpeed * 0.95));

    vec2 pos = vec2(mx, my) - layerShift;
    vec2 d = (uv - pos) * vec2(aspect, 1.0);
    float breathe = 0.32 + 0.68 * (0.5 + 0.5 * sin(t * (0.85 + rnd.x * 0.95) + fi * 2.3));
    float r = mix(0.0014, 0.0036, layerDepth) * (0.75 + rnd.y * 0.55);

    float occGate = layerIdx == 2 ? (1.0 - occluder * 0.35) : (1.0 - occluder * 0.92);
    float weight = layerIdx == 2 ? 0.72 : (layerIdx == 1 ? 0.95 : 0.65);
    motes += exp(-dot(d, d) / (r * r)) * breathe * occGate * weight;
  }

  return motes * uMoteIntensity * waterMask;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  float t = uTime;

  float waterArea = smoothstep(uEffectTopY - uEffectFadeBand * 0.45, uEffectTopY + uEffectFadeBand, uv.y);

  vec2 ambientBreath = vec2(
    sin(t * 0.46) * 0.28 + sin(t * 0.23 + 1.4) * 0.12,
    cos(t * 0.34 + 0.6) * 0.18
  ) * uBreathStrength * (1.0 - uPointerHover * 0.55);
  vec2 viewDir = uPointer * uPointerHover + ambientBreath;
  vec2 viewShift = viewDir * vec2(uParallaxDepth, uParallaxDepth * 0.76);

  float safeZoom = 1.0 - clamp(uParallaxDepth * 1.15, 0.015, 0.055);
  vec2 basePlateUv = coverUv(uv, uResolution, uPlateSize, safeZoom);

  // ---------------------------------------------------------------------------
  // 1. 10-Step 2.5D Parallax Occlusion Mapping & Optical Depth Sampling
  // ---------------------------------------------------------------------------
  vec2 pomUv = parallaxOcclusionUv(basePlateUv, viewShift, waterArea);
  vec4 opt = texture(uDepthTex, clamp(pomUv, 0.002, 0.998));
  float depth = opt.r;
  float paintedRegion = smoothstep(0.03, 0.24, opt.g);
  float waterMask = opt.g * waterArea;
  float sunlitMask = opt.b * waterArea;
  float occluder = opt.a;

  // 3D surface normal from depth gradient
  vec2 dEps = vec2(2.2 / 600.0, 2.2 / 800.0);
  float dL = texture(uDepthTex, clamp(pomUv - vec2(dEps.x, 0.0), 0.002, 0.998)).r;
  float dR = texture(uDepthTex, clamp(pomUv + vec2(dEps.x, 0.0), 0.002, 0.998)).r;
  float dU = texture(uDepthTex, clamp(pomUv - vec2(0.0, dEps.y), 0.002, 0.998)).r;
  float dD = texture(uDepthTex, clamp(pomUv + vec2(0.0, dEps.y), 0.002, 0.998)).r;
  vec3 surfNormal = normalize(vec3((dL - dR) * 14.0, (dU - dD) * 14.0, 1.0));

  vec3 lightDir = normalize(vec3((uRayOrigin.x - 0.5) * 0.9, -0.58, 0.74));
  float facingLight = clamp(dot(surfNormal, lightDir), 0.0, 1.0);

  // ---------------------------------------------------------------------------
  // 2. Liquid Surface Refraction + Zen Pond Ripples + Interactive Pointer Wake
  // ---------------------------------------------------------------------------
  vec2 aspectUv = vec2(uv.x * aspect, uv.y);
  float eps = 0.006;
  float h0 = waterHeight(aspectUv, t);
  float hx = waterHeight(aspectUv + vec2(eps, 0.0), t);
  float hy = waterHeight(aspectUv + vec2(0.0, eps), t);
  vec2 waveGrad = vec2(hx - h0, hy - h0) / eps;

  vec3 zenRipples = computeZenPondRipples(uv, aspect, t, viewShift);

  vec2 wakeDisp = vec2(0.0);
  if (uPointerHover > 0.01) {
    vec2 toPtr = (uv - uPointerUv) * vec2(aspect, 1.0);
    float dPtr = length(toPtr);
    float ring = sin(dPtr * 44.0 - t * 6.8) * exp(-dPtr * 7.2) * uPointerHover;
    wakeDisp = normalize(toPtr + vec2(1e-4)) * ring * 0.0065;
  }

  float liquidMobility = waterMask * (1.0 - occluder * 0.85);
  vec2 refractDisp = (waveGrad * uRefractStrength + wakeDisp + zenRipples.xy) * liquidMobility;

  vec2 sampleUv = clamp(pomUv + refractDisp, 0.002, 0.998);
  vec2 caShift = refractDisp * mix(0.14, 0.65, uPrismStrength);
  float rCh = texture(uPlateTex, clamp(sampleUv + caShift, 0.002, 0.998)).r;
  float gCh = texture(uPlateTex, sampleUv).g;
  float bCh = texture(uPlateTex, clamp(sampleUv - caShift, 0.002, 0.998)).b;
  vec3 col = vec3(rCh, gCh, bCh);

  // Spotless #FFFFFF editorial top margin strictly guided by the organic waterMask
  float whiteCap = (1.0 - paintedRegion) * (1.0 - smoothstep(uEffectTopY - 0.04, uEffectTopY + 0.14, uv.y));
  col = mix(col, vec3(1.0), whiteCap);
  float nonWhiteMask = paintedRegion * (1.0 - whiteCap);

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float litSurfaceMask = smoothstep(0.06, 0.36, luma) * nonWhiteMask;

  if (uWaterLift > 0.005) {
    float liftMask = waterMask * (1.0 - occluder * 0.65) * nonWhiteMask;
    vec3 luminousWater = mix(col, 1.0 - (1.0 - col) * (1.0 - uSnellColor * 0.24), uWaterLift * liftMask);
    col = mix(col, luminousWater, 0.85);
  }

  // Soft silver concentric surface rings for 04 KAIYO
  vec3 glow = vec3(0.0);
  if (uRippleIntensity > 0.01) {
    float ringVis = zenRipples.z * waterMask * nonWhiteMask;
    col = 1.0 - (1.0 - col) * (1.0 - clamp(vec3(0.88, 0.95, 0.95) * ringVis * 0.34, 0.0, 0.45));
    glow += vec3(0.86, 0.94, 0.94) * ringVis * 0.22;
  }

  // ---------------------------------------------------------------------------
  // 3. Snell Window Radiance & Flowing Silk Surface Ripples
  // ---------------------------------------------------------------------------
  if (uSnellIntensity > 0.01) {
    vec2 snellPos = uSnellCenter - viewShift * 0.45;
    vec2 sRel = (uv - snellPos) * vec2(aspect * 0.95, 1.65);
    float sDist = length(sRel);
    float snellCore = exp(-sDist * sDist * 18.0) * 0.85 + exp(-sDist * sDist * 4.2) * 0.35;

    vec2 surfFlow = aspectUv * vec2(3.8, 7.6) - uFlowDir * t * 0.55 + refractDisp * 12.0;
    float silkA = fbm(surfFlow);
    float silkB = fbm(surfFlow * 1.9 + vec2(silkA * 1.4, -t * 0.42));
    float silkCrest = smoothstep(0.56, 0.78, silkA * 0.52 + silkB * 0.48);

    float surfaceGate = sunlitMask * (1.0 - occluder * 0.88) * nonWhiteMask;
    float radiance = (snellCore * 0.70 + silkCrest * (0.40 + snellCore * 0.85)) * surfaceGate * uSnellIntensity;
    vec3 snellLight = mix(uSnellColor, vec3(1.0), clamp(snellCore * 0.55 + silkCrest * 0.35, 0.0, 0.88)) * radiance;
    col = 1.0 - (1.0 - col) * (1.0 - clamp(snellLight * 0.65, 0.0, 0.82));
    glow += mix(uSnellColor, vec3(1.0), 0.35) * smoothstep(0.18, 0.95, radiance) * 0.48;
  }

  // ---------------------------------------------------------------------------
  // 4. 3D Surface-Normal-Mapped Underwater Caustics
  // ---------------------------------------------------------------------------
  vec2 causticCoord = aspectUv * mix(0.88, 1.18, depth)
                    + surfNormal.xy * 0.24
                    + refractDisp * 3.8
                    + viewShift * (depth - 0.42) * 0.85;
  float caustic = opticalCaustics(causticCoord, t);

  float sunFactor = mix(1.0, smoothstep(0.12, 0.68, sunlitMask), uCausticSunWeight);
  float rockWetEdge = waterMask + smoothstep(0.52, 0.88, depth) * (1.0 - smoothstep(0.75, 0.98, occluder)) * 0.35;
  float causticMask = caustic * uCausticIntensity * clamp(rockWetEdge, 0.0, 1.0)
                    * mix(0.32, 1.38, facingLight)
                    * (0.24 + 0.76 * litSurfaceMask)
                    * (0.14 + 0.86 * sunFactor)
                    * nonWhiteMask;

  vec3 causticLight = uCausticColor * causticMask * 0.66;
  col = 1.0 - (1.0 - col) * (1.0 - clamp(causticLight, 0.0, 0.84));
  glow += uCausticColor * smoothstep(0.38, 1.02, causticMask) * 0.38 * nonWhiteMask;

  float rimBand = smoothstep(0.16, 0.54, occluder) * (1.0 - smoothstep(0.54, 0.92, occluder));
  float rockRim = rimBand * smoothstep(0.28, 0.86, facingLight) * waterArea * nonWhiteMask;
  col = 1.0 - (1.0 - col) * (1.0 - clamp(uRayColor * rockRim * 0.24, 0.0, 0.42));

  // ---------------------------------------------------------------------------
  // 5. Depth-Occluded Volumetric Sunbeam Needles
  // ---------------------------------------------------------------------------
  vec2 rayParallax = viewShift * (0.34 - 0.42) * 1.45;
  float rawRays = computeHighSunRays(uv, aspect, t, rayParallax, waterArea);
  float rayVisibility = 1.0 - smoothstep(0.20, 0.72, occluder) * uRayOcclusion;
  float edgeWrap = rimBand * 0.14 * (1.0 - uRayOcclusion * 0.55);
  float rays = rawRays * clamp(rayVisibility + edgeWrap, 0.0, 1.0) * nonWhiteMask;

  vec3 rayLight = uRayColor * rays * 0.68;
  col = 1.0 - (1.0 - col) * (1.0 - clamp(rayLight, 0.0, 0.86));
  col += uRayColor * pow(clamp(rays, 0.0, 1.2), 1.65) * 0.14;
  glow += uRayColor * smoothstep(0.12, 0.88, rays) * 0.52;

  // ---------------------------------------------------------------------------
  // 6. Rising Hollow Bubbles (05 PRISM) + Sunlit Sparkles + 3-Layer Motes
  // ---------------------------------------------------------------------------
  vec3 bubbles = computeRisingBubbles(uv, aspect, t, viewShift, nonWhiteMask);
  col = 1.0 - (1.0 - col) * (1.0 - clamp(bubbles * 0.75, 0.0, 0.85));
  glow += bubbles * 0.38;

  vec2 sparkleParallax = viewShift * (0.28 - 0.42) * 1.25;
  float sparkles = computeSunlitSparkles(uv, aspect, t, sparkleParallax, safeZoom) * (1.0 - smoothstep(0.32, 0.72, occluder)) * nonWhiteMask;
  float motes = computeParallaxMotes(uv, aspect, t, viewShift, occluder, waterMask) * nonWhiteMask;

  vec3 sparkleCol = mix(vec3(1.0), uRayColor, 0.16) * sparkles;
  col += sparkleCol * 0.92;
  col += mix(vec3(1.0), uCausticColor, 0.30) * motes * 0.56;
  glow += sparkleCol * 0.68 + mix(vec3(1.0), uCausticColor, 0.25) * motes * 0.42;

  // ---------------------------------------------------------------------------
  // 7. Five Signature Air-to-Water Crossing Typography Treatments!
  //    Coupled to the live water plane: gentle buoyant swell + 2.5D waterline parallax
  //    above the crest, plus active liquid refraction & flowing internal caustics underwater.
  // ---------------------------------------------------------------------------
  float buoyantPhase = uv.x * 5.2 - t * 1.45;
  vec2 textBuoyancy = vec2(
    sin(t * 0.92 + uv.x * 3.1) * 0.0022,
    sin(buoyantPhase) * 0.0048 + cos(uv.x * 9.5 + t * 1.85) * 0.0018
  );
  vec2 textParallax = viewShift * 0.28;
  vec2 tUv = (uv + textParallax + textBuoyancy - uTextRect.xy) / uTextRect.zw;
  if (tUv.x > -0.06 && tUv.x < 1.06 && tUv.y > -0.06 && tUv.y < 1.14) {
    // 03 SOLIS: Cast a gently warped turquoise shadow onto the tiled pool floor below the letters!
    if (uWordmarkStyle == 2 && nonWhiteMask > 0.10) {
      vec2 shUv = clamp(tUv - vec2(0.018, 0.115) + waveGrad * 0.012, 0.0, 1.0);
      float shMask = texture(uTextTex, shUv).a * smoothstep(0.25, 0.80, opt.g);
      col = mix(col, col * vec3(0.60, 0.80, 0.84), shMask * 0.28);
    }

    // Half-submerged gate: upper ~60% of the letterform stays CRISP in dry editorial air
    // (floating gently with the live water plane), while the lower ~40% dips underwater!
    float liveWaveLine = sin(uv.x * 16.0 - t * 2.1) * 0.08 + cos(uv.x * 28.0 + t * 1.5) * 0.04;
    float glyphLowerHalf = smoothstep(0.42, 0.70, tUv.y + liveWaveLine * 0.25);
    float waterPresence = smoothstep(0.14, 0.62, opt.g + liveWaveLine * 0.7);
    float submerge = glyphLowerHalf * waterPresence;
    float waterlineDist = abs((tUv.y + liveWaveLine * 0.28) - 0.56);
    float meniscusLine = exp(-waterlineDist * waterlineDist * 48.0) * smoothstep(0.12, 0.55, opt.g);

    // Upper stems stay razor-sharp & readable; lower submerged feet sway clearly with live water!
    vec2 waveSlosh = waveGrad * mix(0.0005, 0.0068, submerge)
                   + zenRipples.xy * 2.4 * submerge;
    vec2 textWave = vec2(
      sin(uv.y * 56.0 - t * 2.5 + uv.x * 14.0) * 0.0062,
      cos(uv.x * 44.0 + t * 2.0) * 0.0028
    ) * submerge;
    vec2 glyphUv = clamp(tUv + waveSlosh + textWave + wakeDisp * (0.20 + 0.95 * submerge), 0.0, 1.0);
    vec4 txt = texture(uTextTex, glyphUv);

    float glyphFill = txt.r;
    float glyphStroke = txt.g;
    float glyphBevel = txt.b;
    float glyphHalo = txt.a;

    vec2 tEps = vec2(2.0 / 1600.0, 2.0 / 560.0);
    float bx = texture(uTextTex, clamp(glyphUv + vec2(tEps.x, 0.0), 0.0, 1.0)).b
             - texture(uTextTex, clamp(glyphUv - vec2(tEps.x, 0.0), 0.0, 1.0)).b;
    float by = texture(uTextTex, clamp(glyphUv + vec2(0.0, tEps.y), 0.0, 1.0)).b
             - texture(uTextTex, clamp(glyphUv - vec2(0.0, tEps.y), 0.0, 1.0)).b;
    vec2 bevelN = vec2(bx, by) * 7.5;

    vec2 lagoonSampleUv = clamp(
      vec2(pomUv.x, clamp(uv.y + 0.24, 0.35, 0.82)) + bevelN * 0.024 + waveGrad * 0.022 + uFlowDir * sin(t * 0.75) * 0.014,
      0.002,
      0.998
    );
    vec3 lagoonTint = texture(uPlateTex, lagoonSampleUv).rgb;

    vec2 refCoord = vec2(uv.x * 7.6, uv.y * 8.6) + bevelN * 0.26 + vec2(uFlowDir.x * t * 0.24, -t * 0.26);
    float nMain   = fbm(refCoord);
    float nAccent = fbm(refCoord * 1.65 - vec2(t * 0.24, t * 0.16) + 4.8);
    float nSky    = fbm(refCoord * 2.55 + vec2(t * 0.28, -t * 0.22) + 9.1);
    float bottomWet = smoothstep(0.46, 0.90, tUv.y);
    float sunBleach = exp(-pow((uv.x - uSnellCenter.x) * 6.0, 2.0)) * smoothstep(0.44, 0.95, tUv.y);
    float foamNoise = smoothstep(0.50, 0.70, fbm(vec2(uv.x * 16.0 + t * 0.22, uv.y * 22.0 - t * 0.14)));

    if (uWordmarkStyle == 1) {
      // 02 TIDAL: Prussian blue cyanotype above water -> luminous ice-white negative photogram underwater
      vec3 dryCyan = mix(vec3(0.95, 0.98, 1.0), uTextTint, smoothstep(0.28, 0.64, nMain) * 0.72);
      dryCyan = mix(dryCyan, lagoonTint * 1.08, smoothstep(0.45, 0.76, nMain) * 0.45);
      dryCyan = mix(dryCyan, vec3(1.0), smoothstep(0.62, 0.80, nSky) * 0.58);

      float deepBlueBg = 1.0 - smoothstep(0.42, 0.78, luma);
      vec3 wetPhotogram = mix(mix(uTextTint * 1.35, uTextAccent, 0.55), vec3(0.95, 0.98, 1.0), deepBlueBg * 0.78);
      vec3 letterCol = mix(dryCyan, wetPhotogram, submerge * 0.76);

      col = mix(col, letterCol, glyphFill * mix(0.94, 0.66, submerge));
      col = mix(col, vec3(1.0), meniscusLine * glyphFill * 0.76);
      // Outline stays crisp Prussian blue over white seafoam and shifts luminous silver only over deep blue water!
      vec3 strokeCol = mix(uTextOutline, vec3(0.92, 0.97, 1.0), submerge * deepBlueBg * 0.85);
      col = mix(col, strokeCol, glyphStroke * uTextOutlineAlpha * mix(1.0, 0.68, submerge));
      col = mix(col, vec3(0.96, 0.99, 1.0), submerge * foamNoise * clamp(glyphFill + glyphStroke, 0.0, 1.0) * 0.36);
      glow += vec3(0.84, 0.94, 1.0) * (meniscusLine * glyphFill * 0.36 + glyphStroke * submerge * deepBlueBg * 0.16);
    } else if (uWordmarkStyle == 2) {
      // 03 SOLIS: Bold Syne architectural monolith — crisp readable upper half, translucent rippling pool lower half!
      vec3 dryArch = mix(vec3(0.90, 0.97, 0.98), uTextTint, smoothstep(0.24, 0.66, nMain) * 0.68);
      dryArch = mix(dryArch, lagoonTint * 1.04, 0.32);
      float redHint = smoothstep(0.58, 0.78, nAccent) * smoothstep(0.20, 0.75, uv.x) * 0.26;
      dryArch = mix(dryArch, uTextAccent, redHint);

      vec3 wetArch = mix(lagoonTint * 1.12, vec3(0.68, 0.92, 0.96), 0.48) + uCausticColor * caustic * 0.26;
      vec3 letterCol = mix(dryArch, wetArch, submerge * 0.72);

      col = mix(col, letterCol, glyphFill * mix(0.95, 0.68, submerge));
      col = mix(col, vec3(1.0), meniscusLine * glyphFill * 0.78);
      col = mix(col, uTextOutline, glyphStroke * uTextOutlineAlpha * mix(1.0, 0.62, submerge));
      col = mix(col, vec3(0.98, 1.0, 1.0), submerge * foamNoise * clamp(glyphFill + glyphStroke, 0.0, 1.0) * 0.38);
      glow += vec3(0.92, 0.99, 1.0) * meniscusLine * glyphFill * 0.32;
    } else if (uWordmarkStyle == 3) {
      // 04 KAIYO: High-contrast Bodoni mineral-ink serif — crisp slate-indigo ink on cotton paper,
      // softly feathering like sumi ink into tranquil celadon pond water!
      vec3 sumiInk = mix(uTextTint * 1.28, uTextTint * 0.78, smoothstep(0.32, 0.72, nMain));
      sumiInk = mix(sumiInk, vec3(0.86, 0.92, 0.92), smoothstep(0.66, 0.86, nSky) * 0.38);
      vec3 wetWash = mix(lagoonTint * 0.92, uTextTint * 1.15, 0.48);
      vec3 letterCol = mix(sumiInk, wetWash, submerge * 0.78);

      col = mix(col, letterCol, glyphFill * mix(0.94, 0.52, submerge));
      // Subtle watery pale-silver rim right along the organic ink wash edge
      col = mix(col, vec3(0.95, 0.98, 0.98), meniscusLine * glyphFill * 0.62);
      col = mix(col, uTextOutline, glyphStroke * uTextOutlineAlpha * mix(0.92, 0.38, submerge));
      glow += vec3(0.88, 0.95, 0.95) * meniscusLine * glyphFill * 0.22;
    } else if (uWordmarkStyle == 4) {
      // 05 PRISM: Bold Fraunces italic with real optical RGB glass-prism dispersion!
      vec2 dispOff = bevelN * 0.015 + vec2(0.0032, -0.0014);
      float rG = texture(uTextTex, clamp(glyphUv + dispOff, 0.0, 1.0)).r;
      float bG = texture(uTextTex, clamp(glyphUv - dispOff, 0.0, 1.0)).r;

      vec3 prismFill = mix(vec3(0.96, 0.98, 1.0), uTextTint, smoothstep(0.28, 0.60, nMain) * 0.64);
      prismFill = mix(prismFill, uTextAccent, smoothstep(0.46, 0.70, nAccent) * 0.58);
      prismFill = mix(prismFill, vec3(0.68, 0.66, 0.92), smoothstep(0.56, 0.78, nSky) * 0.44);
      prismFill = mix(prismFill, lagoonTint * 1.12, bottomWet * 0.42);
      prismFill = mix(prismFill, vec3(1.0), smoothstep(0.64, 0.84, nSky) * 0.52);

      // Chromatic RGB glass edge fringes (peach-coral on one side, glacier-cyan/violet on the other!)
      float redFringe = clamp(rG - glyphFill, 0.0, 1.0);
      float blueFringe = clamp(bG - glyphFill, 0.0, 1.0);
      col = mix(col, mix(col, vec3(1.0, 0.68, 0.56), 0.72), redFringe * 0.68);
      col = mix(col, mix(col, vec3(0.42, 0.82, 1.0), 0.72), blueFringe * 0.68);

      col = mix(col, prismFill, glyphFill * mix(0.90, 0.48, submerge));
      col = mix(col, vec3(1.0), meniscusLine * glyphFill * 0.84);
      col = mix(col, uTextOutline, glyphStroke * uTextOutlineAlpha * mix(0.88, 0.42, submerge));
      col = mix(col, vec3(0.97, 0.99, 1.0), submerge * foamNoise * clamp(glyphFill + glyphStroke, 0.0, 1.0) * 0.60);
      glow += mix(vec3(0.86, 0.94, 1.0), uTextAccent, 0.30) * (meniscusLine * glyphFill * 0.36 + (redFringe + blueFringe) * 0.28);
    } else {
      // 01 MIZUKI: Luminous Japanese transparent watercolor glass serif with mint & floating leaf reflections!
      vec3 waterLight = mix(vec3(0.96, 0.99, 1.0), vec3(0.44, 0.88, 0.95), smoothstep(0.32, 0.58, nMain) * 0.64);
      waterLight = mix(waterLight, mix(lagoonTint * 1.14, uTextTint, 0.48), smoothstep(0.48, 0.74, nMain) * 0.60);
      waterLight = mix(waterLight, uTextAccent, smoothstep(0.50, 0.66, nAccent) * 0.56);
      waterLight = mix(waterLight, vec3(1.0), smoothstep(0.60, 0.78, nSky) * 0.58);
      waterLight = mix(waterLight, mix(uTextTint, vec3(0.36, 0.84, 0.95), 0.56), bottomWet * 0.50);
      waterLight = mix(waterLight, vec3(1.0), sunBleach * 0.32);

      col = mix(col, waterLight, clamp(glyphFill * mix(0.92, 0.44, submerge), 0.0, 0.95));
      col = mix(col, vec3(1.0), meniscusLine * glyphFill * 0.80);
      glow += vec3(0.90, 0.99, 1.0) * meniscusLine * glyphFill * 0.38;

      float strokeVis = glyphStroke * uTextOutlineAlpha * mix(1.0, 0.45, submerge) * (1.0 - sunBleach * 0.24);
      col = mix(col, uTextOutline, clamp(strokeVis, 0.0, 0.92));
      col = mix(col, mix(col, uTextOutline, 0.22), (1.0 - glyphBevel) * glyphFill * (1.0 - submerge) * 0.22);

      float overlapFoam = submerge * foamNoise * clamp(glyphFill + glyphStroke, 0.0, 1.0) * 0.66;
      col = mix(col, vec3(0.96, 0.99, 1.0), overlapFoam);
      glow += uRayColor * glyphHalo * (0.10 + sunBleach * 0.18) * waterArea;
    }
  }

  outColor = vec4(clamp(col, 0.0, 1.0), nonWhiteMask);
  outGlow = vec4(clamp(glow, 0.0, 1.0), 1.0);
}
`;

export const BLUR_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSource;
uniform vec2 uDirection;

const float WEIGHTS[7] = float[7](
  0.19648255, 0.175713, 0.121703, 0.065984, 0.028002, 0.009300, 0.002402
);

void main() {
  vec3 sum = texture(uSource, vUv).rgb * WEIGHTS[0];
  for (int i = 1; i < 7; i++) {
    vec2 off = uDirection * float(i);
    sum += texture(uSource, clamp(vUv + off, 0.001, 0.999)).rgb * WEIGHTS[i];
    sum += texture(uSource, clamp(vUv - off, 0.001, 0.999)).rgb * WEIGHTS[i];
  }
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uTime;
uniform float uBloomStrength;
uniform vec3 uHalationTint;
uniform float uGrainStrength;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec4 s = texture(uSceneTex, vUv);
  vec3 col = s.rgb;
  float mask = s.a;

  vec3 bloom = texture(uBloomTex, vUv).rgb * uHalationTint * uBloomStrength;
  col = 1.0 - (1.0 - col) * (1.0 - clamp(bloom, 0.0, 0.88));
  col += bloom * 0.15;

  float grain = (hash21(gl_FragCoord.xy + floor(uTime * 12.0) * 17.3) - 0.5) * uGrainStrength;
  col += grain * mask;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
