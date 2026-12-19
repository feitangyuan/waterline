import { TEMPLATES, type PosterTemplate, type TemplateId } from './templates';
import {
  BLUR_FRAGMENT_SHADER,
  COMPOSITE_FRAGMENT_SHADER,
  POST_VERTEX_SHADER_SOURCE,
  SCENE_FRAGMENT_SHADER,
  VERTEX_SHADER_SOURCE,
} from './shaders';
import { createWordmarkTexture, type TextureBuffer } from './textTexture';

export interface WaterPosterEngineOptions {
  canvas: HTMLCanvasElement;
  template?: TemplateId;
  wordmark?: string;
  interactive?: boolean;
}

interface PlateRecord {
  tex: WebGLTexture;
  width: number;
  height: number;
}

function cloneTemplate(t: PosterTemplate): PosterTemplate {
  return {
    ...t,
    wordmarkRect: [...t.wordmarkRect],
    flowDir: [...t.flowDir],
    causticColor: [...t.causticColor],
    rayColor: [...t.rayColor],
    rayOrigin: [...t.rayOrigin],
    snellCenter: [...t.snellCenter],
    snellColor: [...t.snellColor],
    halationTint: [...t.halationTint],
    textTint: [...t.textTint],
    textAccent: [...t.textAccent],
    textOutline: [...t.textOutline],
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec2(out: [number, number], target: [number, number], t: number): void {
  out[0] = lerp(out[0], target[0], t);
  out[1] = lerp(out[1], target[1], t);
}

function lerpVec3(
  out: [number, number, number],
  target: [number, number, number],
  t: number
): void {
  out[0] = lerp(out[0], target[0], t);
  out[1] = lerp(out[1], target[1], t);
  out[2] = lerp(out[2], target[2], t);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  if (e0 < e1) {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }
  const t = clamp01((e0 - x) / Math.max(1e-6, e0 - e1));
  return t * t * (3 - 2 * t);
}

/**
 * True 2.5D Depth-Driven WebGL2 Living Water Poster Engine.
 * Pairs 2D art plates (or user-uploaded photos) with 4-channel Optical Depth Maps
 * (R: depth, G: waterMask, B: sunlitMask, A: occluder) for real 10-step POM parallax,
 * depth-occluded volumetric sunbeams, normal-mapped caustics, sunlit-crest sparkles,
 * 3-layer depth motes, and optically refracted glass typography.
 */
export class WaterPosterEngine {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;

  private sceneProgram: WebGLProgram;
  private blurProgram: WebGLProgram;
  private compositeProgram: WebGLProgram;
  private vao: WebGLVertexArrayObject;

  private sceneU: Record<string, WebGLUniformLocation | null>;
  private blurU: Record<string, WebGLUniformLocation | null>;
  private compU: Record<string, WebGLUniformLocation | null>;

  // Cached GPU textures per plate URL & optical depth map URL
  private plateCache = new Map<string, PlateRecord>();
  private depthCache = new Map<string, PlateRecord>();
  private activePlate: PlateRecord;
  private activeDepth: PlateRecord;
  private customDepthTex: WebGLTexture | null = null;
  private textTex: WebGLTexture;

  // Multi-pass FBO targets
  private sceneFbo: WebGLFramebuffer;
  private sceneColorTex: WebGLTexture;
  private sceneGlowTex: WebGLTexture;
  private bloomFboA: WebGLFramebuffer;
  private bloomTexA: WebGLTexture;
  private bloomFboB: WebGLFramebuffer;
  private bloomTexB: WebGLTexture;
  private bloomW = 1;
  private bloomH = 1;

  private targetTpl: PosterTemplate;
  private currentTpl: PosterTemplate;
  private wordmark: string;
  private customPlateUrl: string | null = null;
  private interactive: boolean;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private simTime = 0;
  private isVisible = true;
  private reducedMotion = false;
  private disposed = false;

  private pointerTarget = { x: 0, y: 0, uvX: 0.5, uvY: 0.5, hover: 0 };
  private pointerCurr = { x: 0, y: 0, uvX: 0.5, uvY: 0.5, hover: 0 };

  private resizeObserver: ResizeObserver;
  private intersectionObserver: IntersectionObserver;
  private motionMediaQuery: MediaQueryList;

  constructor(options: WaterPosterEngineOptions) {
    this.canvas = options.canvas;
    const initialId: TemplateId = options.template ?? 'mizuki';
    const initialCfg = TEMPLATES[initialId];

    this.wordmark = options.wordmark ?? initialCfg.defaultWordmark;
    this.interactive = options.interactive ?? true;
    this.targetTpl = cloneTemplate(initialCfg);
    this.currentTpl = cloneTemplate(initialCfg);

    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser.');
    }
    this.gl = gl;

    this.sceneProgram = this.createProgram(VERTEX_SHADER_SOURCE, SCENE_FRAGMENT_SHADER);
    this.blurProgram = this.createProgram(POST_VERTEX_SHADER_SOURCE, BLUR_FRAGMENT_SHADER);
    this.compositeProgram = this.createProgram(POST_VERTEX_SHADER_SOURCE, COMPOSITE_FRAGMENT_SHADER);

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create VAO');
    this.vao = vao;

    this.sceneU = this.lookupUniforms(this.sceneProgram, [
      'uPlateTex', 'uTextTex', 'uDepthTex',
      'uResolution', 'uPlateSize', 'uTime',
      'uPointer', 'uPointerUv', 'uPointerHover', 'uTextRect', 'uWordmarkStyle',
      'uEffectTopY', 'uEffectFadeBand', 'uParallaxDepth', 'uBreathStrength',
      'uRefractStrength', 'uRefractScale', 'uFlowDir',
      'uCausticColor', 'uCausticIntensity', 'uCausticScale', 'uCausticSoftness', 'uCausticSunWeight',
      'uRayColor', 'uRayIntensity', 'uRayOrigin', 'uRaySharpness', 'uRaySpread', 'uRayOcclusion',
      'uSnellCenter', 'uSnellColor', 'uSnellIntensity',
      'uRippleIntensity', 'uBubbleIntensity', 'uPrismStrength',
      'uSparkleIntensity', 'uSparkleSharpness', 'uMoteIntensity', 'uWaterLift',
      'uTextTint', 'uTextAccent', 'uTextOutline', 'uTextOutlineAlpha',
    ]);
    this.blurU = this.lookupUniforms(this.blurProgram, ['uSource', 'uDirection']);
    this.compU = this.lookupUniforms(this.compositeProgram, [
      'uSceneTex', 'uBloomTex', 'uTime', 'uBloomStrength', 'uHalationTint', 'uGrainStrength',
    ]);

    // 1x1 fallback neutral textures while async assets load
    this.activePlate = this.createSolidPlate([235, 244, 248, 255]);
    this.activeDepth = this.createSolidPlate([108, 255, 180, 0]);
    this.textTex = this.createTextureFromBuffer(
      createWordmarkTexture({
        text: this.wordmark,
        fontFamily: initialCfg.wordmarkFont,
        fontWeight: initialCfg.wordmarkWeight,
        italic: initialCfg.wordmarkItalic,
        align: initialCfg.wordmarkAlign,
        letterSpacingEm: initialCfg.wordmarkTracking,
      })
    );

    this.sceneColorTex = this.createEmptyRenderTex();
    this.sceneGlowTex = this.createEmptyRenderTex();
    this.sceneFbo = this.createFbo([this.sceneColorTex, this.sceneGlowTex]);

    this.bloomTexA = this.createEmptyRenderTex();
    this.bloomFboA = this.createFbo([this.bloomTexA]);
    this.bloomTexB = this.createEmptyRenderTex();
    this.bloomFboB = this.createFbo([this.bloomTexB]);

    this.motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionMediaQuery.matches;
    this.motionMediaQuery.addEventListener('change', this.onMotionPrefChange);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        this.isVisible = entry ? entry.isIntersecting : true;
        if (this.isVisible && this.rafId === null && !this.disposed) {
          this.lastFrameMs = performance.now();
          this.loop(this.lastFrameMs);
        }
      },
      { threshold: 0.01 }
    );
    this.intersectionObserver.observe(this.canvas);

    if (this.interactive) {
      this.canvas.addEventListener('pointermove', this.onPointerMove, { passive: true });
      this.canvas.addEventListener('pointerleave', this.onPointerLeave, { passive: true });
    }

    this.resize();
    void Promise.all([
      this.loadPlate(initialCfg.plateUrl),
      this.loadDepthMap(initialCfg.depthUrl),
    ]);
    this.lastFrameMs = performance.now();
    this.renderFrame(0);
    this.loop(this.lastFrameMs);
  }

  public async setTemplate(id: TemplateId, customWordmark?: string, instant = false): Promise<void> {
    const nextCfg = TEMPLATES[id];
    this.targetTpl = cloneTemplate(nextCfg);
    this.customPlateUrl = null;

    if (customWordmark !== undefined) {
      this.wordmark = customWordmark.trim() || nextCfg.defaultWordmark;
    } else {
      this.wordmark = nextCfg.defaultWordmark;
    }
    this.refreshTypography();

    if (instant) {
      this.currentTpl = cloneTemplate(nextCfg);
    }

    await Promise.all([
      this.loadPlate(nextCfg.plateUrl),
      this.loadDepthMap(nextCfg.depthUrl),
    ]);
  }

  public getTemplateId(): TemplateId {
    return this.targetTpl.id;
  }

  public setWordmark(text: string): void {
    this.wordmark = text.trim() || this.targetTpl.defaultWordmark;
    this.refreshTypography();
  }

  /** Programmatic pointer setter for testing & automated 2.5D parallax verification */
  public setPointerState(x: number, y: number, hover = 1, instant = false): void {
    const cx = Math.max(-1, Math.min(1, x));
    const cy = Math.max(-1, Math.min(1, y));
    this.pointerTarget.x = cx;
    this.pointerTarget.y = cy;
    this.pointerTarget.uvX = cx * 0.5 + 0.5;
    this.pointerTarget.uvY = cy * 0.5 + 0.5;
    this.pointerTarget.hover = clamp01(hover);
    if (instant) {
      this.pointerCurr = { ...this.pointerTarget };
      this.renderFrame(0);
    }
  }

  public async setCustomImage(fileOrUrl: File | string): Promise<void> {
    if (this.customPlateUrl && this.customPlateUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.customPlateUrl);
    }
    const url = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
    this.customPlateUrl = url;
    await this.loadPlate(url, true, true);
  }

  public refreshTypography(): void {
    const t = this.targetTpl;
    const buf = createWordmarkTexture({
      text: this.wordmark,
      fontFamily: t.wordmarkFont,
      fontWeight: t.wordmarkWeight,
      italic: t.wordmarkItalic,
      align: t.wordmarkAlign,
      letterSpacingEm: t.wordmarkTracking,
    });
    this.uploadBufferToTexture(this.textTex, buf);
    this.renderFrame(0);
  }

  public resize(): void {
    if (this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.allocateRenderTargets(w, h);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.customPlateUrl && this.customPlateUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.customPlateUrl);
    }
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.motionMediaQuery.removeEventListener('change', this.onMotionPrefChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);

    const gl = this.gl;
    gl.deleteFramebuffer(this.sceneFbo);
    gl.deleteFramebuffer(this.bloomFboA);
    gl.deleteFramebuffer(this.bloomFboB);
    gl.deleteTexture(this.sceneColorTex);
    gl.deleteTexture(this.sceneGlowTex);
    gl.deleteTexture(this.bloomTexA);
    gl.deleteTexture(this.bloomTexB);
    gl.deleteTexture(this.textTex);
    if (this.customDepthTex) {
      gl.deleteTexture(this.customDepthTex);
      this.customDepthTex = null;
    }
    for (const rec of this.plateCache.values()) {
      gl.deleteTexture(rec.tex);
    }
    this.plateCache.clear();
    for (const rec of this.depthCache.values()) {
      gl.deleteTexture(rec.tex);
    }
    this.depthCache.clear();
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.sceneProgram);
    gl.deleteProgram(this.blurProgram);
    gl.deleteProgram(this.compositeProgram);
  }

  private async loadPlate(
    url: string,
    bypassCache = false,
    synthesizeDepth = false
  ): Promise<void> {
    if (!bypassCache) {
      const cached = this.plateCache.get(url);
      if (cached) {
        this.activePlate = cached;
        this.renderFrame(0);
        return;
      }
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Failed to load plate image: ${url}`));
      img.src = url;
    }).catch((err) => {
      console.warn(err);
    });

    if (this.disposed || !img.complete || img.naturalWidth === 0) return;

    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);

    const record: PlateRecord = {
      tex,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };

    if (!bypassCache) {
      this.plateCache.set(url, record);
    }
    this.activePlate = record;

    if (synthesizeDepth) {
      this.synthesizeDepthFromImage(img);
    }
    this.renderFrame(0);
  }

  private async loadDepthMap(url: string): Promise<void> {
    const cached = this.depthCache.get(url);
    if (cached) {
      this.activeDepth = cached;
      this.renderFrame(0);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Failed to load depth map: ${url}`));
      img.src = url;
    }).catch((err) => {
      console.warn(err);
    });

    if (this.disposed || !img.complete || img.naturalWidth === 0) return;

    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);

    const record: PlateRecord = {
      tex,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
    this.depthCache.set(url, record);
    this.activeDepth = record;
    this.renderFrame(0);
  }

  /**
   * Real-time browser-side optical depth estimator for user-uploaded photos so custom
   * uploads immediately gain 2.5D parallax, sunlit sparkle gating, and foreground occlusion.
   */
  private synthesizeDepthFromImage(img: HTMLImageElement): void {
    const w = 240;
    const h = Math.max(120, Math.round((w * img.naturalHeight) / Math.max(1, img.naturalWidth)));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.filter = 'blur(3px)';
    ctx.drawImage(img, 0, 0, w, h);
    const src = ctx.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(w * h * 4);

    for (let y = 0; y < h; y++) {
      const v = y / Math.max(1, h - 1);
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = src[idx] / 255;
        const g = src[idx + 1] / 255;
        const b = src[idx + 2] / 255;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxc = Math.max(r, g, b);
        const minc = Math.min(r, g, b);
        const sat = maxc > 1e-4 ? (maxc - minc) / maxc : 0;
        const aqua = clamp01((0.5 * (g + b) - r) * 3.5);

        // White top editorial margin detection
        const whiteTop = smoothstep(0.90, 0.97, luma) * smoothstep(0.12, 0.03, sat) * smoothstep(0.40, 0.22, v);
        // Dark or foreground bottom mass acts as closer depth / subtle occluder
        const darkMass = smoothstep(0.32, 0.12, luma) * (1 - aqua * 0.7);
        const depth = clamp01((v * 0.62 + darkMass * 0.36 + (1 - luma) * 0.16) * (1 - whiteTop));
        const waterMask = clamp01(1 - whiteTop - darkMass * 0.55);
        const sunlitMask = clamp01(smoothstep(0.48, 0.80, luma) * waterMask * (0.35 + 0.65 * aqua));
        const occluder = clamp01(darkMass * 0.85);

        out[idx] = Math.round(depth * 255);
        out[idx + 1] = Math.round(waterMask * 255);
        out[idx + 2] = Math.round(sunlitMask * 255);
        out[idx + 3] = Math.round(occluder * 255);
      }
    }

    const gl = this.gl;
    if (!this.customDepthTex) {
      this.customDepthTex = gl.createTexture();
    }
    if (!this.customDepthTex) return;

    this.uploadBufferToTexture(this.customDepthTex, { width: w, height: h, data: out });
    this.activeDepth = { tex: this.customDepthTex, width: w, height: h };
  }

  private createSolidPlate(rgba: [number, number, number, number]): PlateRecord {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    return { tex, width: 3, height: 4 };
  }

  private allocateRenderTargets(w: number, h: number): void {
    const gl = this.gl;
    const resizeTex = (tex: WebGLTexture, tw: number, th: number) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    };
    resizeTex(this.sceneColorTex, w, h);
    resizeTex(this.sceneGlowTex, w, h);

    this.bloomW = Math.max(1, Math.round(w * 0.25));
    this.bloomH = Math.max(1, Math.round(h * 0.25));
    resizeTex(this.bloomTexA, this.bloomW, this.bloomH);
    resizeTex(this.bloomTexB, this.bloomW, this.bloomH);
  }

  private createEmptyRenderTex(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return tex;
  }

  private createFbo(textures: WebGLTexture[]): WebGLFramebuffer {
    const gl = this.gl;
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const attachments: number[] = [];
    for (let i = 0; i < textures.length; i++) {
      const att = gl.COLOR_ATTACHMENT0 + i;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, att, gl.TEXTURE_2D, textures[i], 0);
      attachments.push(att);
    }
    gl.drawBuffers(attachments);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return fbo;
  }

  private onMotionPrefChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const uvX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const uvY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    this.pointerTarget.uvX = uvX;
    this.pointerTarget.uvY = uvY;
    this.pointerTarget.x = uvX * 2 - 1;
    this.pointerTarget.y = uvY * 2 - 1;
    this.pointerTarget.hover = 1;
  };

  private onPointerLeave = (): void => {
    this.pointerTarget.x = 0;
    this.pointerTarget.y = 0;
    this.pointerTarget.hover = 0;
  };

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    if (!this.isVisible) {
      this.rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.renderFrame(dt);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepTemplateTransition(dt: number): void {
    const alpha = dt <= 0 ? 1 : 1 - Math.exp(-8.0 * dt);
    const c = this.currentTpl;
    const t = this.targetTpl;

    c.wordmarkStyle = t.wordmarkStyle;
    c.wordmarkRect = [...t.wordmarkRect];
    c.speed = lerp(c.speed, t.speed, alpha);
    c.effectTopY = lerp(c.effectTopY, t.effectTopY, alpha);
    c.effectFadeBand = lerp(c.effectFadeBand, t.effectFadeBand, alpha);
    c.parallaxDepth = lerp(c.parallaxDepth, t.parallaxDepth, alpha);
    c.breathStrength = lerp(c.breathStrength, t.breathStrength, alpha);
    c.refractStrength = lerp(c.refractStrength, t.refractStrength, alpha);
    c.refractScale = lerp(c.refractScale, t.refractScale, alpha);
    lerpVec2(c.flowDir, t.flowDir, alpha);

    lerpVec3(c.causticColor, t.causticColor, alpha);
    c.causticIntensity = lerp(c.causticIntensity, t.causticIntensity, alpha);
    c.causticScale = lerp(c.causticScale, t.causticScale, alpha);
    c.causticSoftness = lerp(c.causticSoftness, t.causticSoftness, alpha);
    c.causticSunWeight = lerp(c.causticSunWeight, t.causticSunWeight, alpha);

    lerpVec3(c.rayColor, t.rayColor, alpha);
    c.rayIntensity = lerp(c.rayIntensity, t.rayIntensity, alpha);
    lerpVec2(c.rayOrigin, t.rayOrigin, alpha);
    c.raySharpness = lerp(c.raySharpness, t.raySharpness, alpha);
    c.raySpread = lerp(c.raySpread, t.raySpread, alpha);
    c.rayOcclusion = lerp(c.rayOcclusion, t.rayOcclusion, alpha);

    lerpVec2(c.snellCenter, t.snellCenter, alpha);
    lerpVec3(c.snellColor, t.snellColor, alpha);
    c.snellIntensity = lerp(c.snellIntensity, t.snellIntensity, alpha);

    c.rippleIntensity = lerp(c.rippleIntensity, t.rippleIntensity, alpha);
    c.bubbleIntensity = lerp(c.bubbleIntensity, t.bubbleIntensity, alpha);
    c.prismStrength = lerp(c.prismStrength, t.prismStrength, alpha);

    c.sparkleIntensity = lerp(c.sparkleIntensity, t.sparkleIntensity, alpha);
    c.sparkleSharpness = lerp(c.sparkleSharpness, t.sparkleSharpness, alpha);
    c.moteIntensity = lerp(c.moteIntensity, t.moteIntensity, alpha);
    c.waterLift = lerp(c.waterLift, t.waterLift, alpha);

    c.bloomStrength = lerp(c.bloomStrength, t.bloomStrength, alpha);
    lerpVec3(c.halationTint, t.halationTint, alpha);
    c.grainStrength = lerp(c.grainStrength, t.grainStrength, alpha);

    lerpVec3(c.textTint, t.textTint, alpha);
    lerpVec3(c.textAccent, t.textAccent, alpha);
    lerpVec3(c.textOutline, t.textOutline, alpha);
    c.textOutlineAlpha = lerp(c.textOutlineAlpha, t.textOutlineAlpha, alpha);
  }

  private renderFrame(dt: number): void {
    this.stepTemplateTransition(dt);

    const ptrAlpha = dt <= 0 ? 1 : 1 - Math.exp(-6.0 * dt);
    this.pointerCurr.x = lerp(this.pointerCurr.x, this.pointerTarget.x, ptrAlpha);
    this.pointerCurr.y = lerp(this.pointerCurr.y, this.pointerTarget.y, ptrAlpha);
    this.pointerCurr.uvX = lerp(this.pointerCurr.uvX, this.pointerTarget.uvX, ptrAlpha);
    this.pointerCurr.uvY = lerp(this.pointerCurr.uvY, this.pointerTarget.uvY, ptrAlpha);
    this.pointerCurr.hover = lerp(this.pointerCurr.hover, this.pointerTarget.hover, ptrAlpha);

    const motionFactor = this.reducedMotion ? 0.08 : 1.0;
    this.simTime += dt * this.currentTpl.speed * motionFactor;

    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const p = this.currentTpl;

    gl.bindVertexArray(this.vao);

    // PASS 1: 2.5D Depth-Driven Optical Water & Light + Typography -> MRT FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.sceneProgram);

    const u = this.sceneU;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.activePlate.tex);
    gl.uniform1i(u.uPlateTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.textTex);
    gl.uniform1i(u.uTextTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.activeDepth.tex);
    gl.uniform1i(u.uDepthTex, 2);

    // Preserve crisp aspect ratio of the 1600x560 wordmark box inside each template's layout slot
    const canvasAspect = w / Math.max(1, h);
    const texAspect = 1600 / 560;
    const [slotX, slotY, slotW, slotH] = p.wordmarkRect;
    let drawW = slotW;
    let drawH = (drawW * canvasAspect) / texAspect;
    if (drawH > slotH) {
      drawH = slotH;
      drawW = (drawH * texAspect) / Math.max(0.25, canvasAspect);
    }
    const drawX =
      p.wordmarkAlign === 'left'
        ? slotX
        : p.wordmarkAlign === 'right'
          ? slotX + slotW - drawW
          : slotX + (slotW - drawW) * 0.5;
    const drawY = slotY + (slotH - drawH) * 0.5;

    gl.uniform2f(u.uResolution, w, h);
    gl.uniform2f(u.uPlateSize, this.activePlate.width, this.activePlate.height);
    gl.uniform1f(u.uTime, this.simTime);
    gl.uniform2f(u.uPointer, this.pointerCurr.x, this.pointerCurr.y);
    gl.uniform2f(u.uPointerUv, this.pointerCurr.uvX, this.pointerCurr.uvY);
    gl.uniform1f(u.uPointerHover, this.pointerCurr.hover);
    gl.uniform4f(u.uTextRect, drawX, drawY, drawW, drawH);
    gl.uniform1i(u.uWordmarkStyle, p.wordmarkStyle);

    gl.uniform1f(u.uEffectTopY, p.effectTopY);
    gl.uniform1f(u.uEffectFadeBand, p.effectFadeBand);
    gl.uniform1f(u.uParallaxDepth, this.reducedMotion ? p.parallaxDepth * 0.15 : p.parallaxDepth);
    gl.uniform1f(u.uBreathStrength, this.reducedMotion ? 0.0 : p.breathStrength);
    gl.uniform1f(u.uRefractStrength, p.refractStrength);
    gl.uniform1f(u.uRefractScale, p.refractScale);
    gl.uniform2fv(u.uFlowDir, p.flowDir);

    gl.uniform3fv(u.uCausticColor, p.causticColor);
    gl.uniform1f(u.uCausticIntensity, p.causticIntensity);
    gl.uniform1f(u.uCausticScale, p.causticScale);
    gl.uniform1f(u.uCausticSoftness, p.causticSoftness);
    gl.uniform1f(u.uCausticSunWeight, p.causticSunWeight);

    gl.uniform3fv(u.uRayColor, p.rayColor);
    gl.uniform1f(u.uRayIntensity, p.rayIntensity);
    gl.uniform2fv(u.uRayOrigin, p.rayOrigin);
    gl.uniform1f(u.uRaySharpness, p.raySharpness);
    gl.uniform1f(u.uRaySpread, p.raySpread);
    gl.uniform1f(u.uRayOcclusion, p.rayOcclusion);

    gl.uniform2fv(u.uSnellCenter, p.snellCenter);
    gl.uniform3fv(u.uSnellColor, p.snellColor);
    gl.uniform1f(u.uSnellIntensity, p.snellIntensity);

    gl.uniform1f(u.uRippleIntensity, p.rippleIntensity);
    gl.uniform1f(u.uBubbleIntensity, p.bubbleIntensity);
    gl.uniform1f(u.uPrismStrength, p.prismStrength);

    gl.uniform1f(u.uSparkleIntensity, p.sparkleIntensity);
    gl.uniform1f(u.uSparkleSharpness, p.sparkleSharpness);
    gl.uniform1f(u.uMoteIntensity, p.moteIntensity);
    gl.uniform1f(u.uWaterLift, p.waterLift);

    gl.uniform3fv(u.uTextTint, p.textTint);
    gl.uniform3fv(u.uTextAccent, p.textAccent);
    gl.uniform3fv(u.uTextOutline, p.textOutline);
    gl.uniform1f(u.uTextOutlineAlpha, p.textOutlineAlpha);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // PASS 2 & 3: Separable Wide Bloom (Quarter Resolution)
    gl.useProgram(this.blurProgram);
    gl.viewport(0, 0, this.bloomW, this.bloomH);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneGlowTex);
    gl.uniform1i(this.blurU.uSource, 0);
    gl.uniform2f(this.blurU.uDirection, 1.8 / this.bloomW, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
    gl.uniform2f(this.blurU.uDirection, 0.0, 1.8 / this.bloomH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
    gl.uniform2f(this.blurU.uDirection, 3.6 / this.bloomW, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
    gl.uniform2f(this.blurU.uDirection, 0.0, 3.6 / this.bloomH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // PASS 4: Photographic Composite + Fine Film Grain -> Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.compositeProgram);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
    gl.uniform1i(this.compU.uSceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
    gl.uniform1i(this.compU.uBloomTex, 1);

    gl.uniform1f(this.compU.uTime, this.simTime);
    gl.uniform1f(this.compU.uBloomStrength, p.bloomStrength);
    gl.uniform3fv(this.compU.uHalationTint, p.halationTint);
    gl.uniform1f(this.compU.uGrainStrength, p.grainStrength);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private createShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader compilation failed:\n${log}`);
    }
    return shader;
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.createShader(gl.VERTEX_SHADER, vsSource);
    const fs = this.createShader(gl.FRAGMENT_SHADER, fsSource);
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Program link failed:\n${log}`);
    }
    return program;
  }

  private createTextureFromBuffer(buf: TextureBuffer): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    this.uploadBufferToTexture(tex, buf);
    return tex;
  }

  private uploadBufferToTexture(tex: WebGLTexture, buf: TextureBuffer): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, buf.width, buf.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf.data);
  }

  private lookupUniforms(program: WebGLProgram, names: string[]): Record<string, WebGLUniformLocation | null> {
    const out: Record<string, WebGLUniformLocation | null> = {};
    for (const name of names) {
      out[name] = this.gl.getUniformLocation(program, name);
    }
    return out;
  }
}
