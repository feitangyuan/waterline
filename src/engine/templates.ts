export type TemplateId = 'mizuki' | 'tidal' | 'solis' | 'kaiyo' | 'prism';

export interface FooterEditorialCopy {
  statement: string;
  copyright: string;
  col1Title: string;
  col1Links: string[];
  col2Title: string;
  col2Links: string[];
  inkColor: string;
  mutedColor: string;
  hoverColor: string;
  statementFont: string;
  statementItalic: boolean;
}

export interface PosterTemplate {
  id: TemplateId;
  index: string;
  name: string;
  subtitle: string;
  plateUrl: string;
  depthUrl: string;
  defaultWordmark: string;
  wordmarkFont: string;
  wordmarkWeight: number;
  wordmarkItalic?: boolean;
  wordmarkTracking?: number;
  /** Where the WebGL refracted wordmark sits in canvas UV: [x0, y0, width, height] */
  wordmarkRect: [number, number, number, number];
  wordmarkAlign: 'left' | 'center' | 'right';
  /**
   * 5 distinct air-to-water crossing typography treatments:
   * 0 = MIZUKI (translucent Japanese mint & floating leaf watercolor glass)
   * 1 = TIDAL (cyanotype Prussian blue above water -> ice-white negative photogram underwater)
   * 2 = SOLIS (bold architectural Syne block with underwater pool shadow & crisp refraction step)
   * 3 = KAIYO (high-contrast Bodoni ink-and-celadon serif dissolving softly into tranquil pond water)
   * 4 = PRISM (bold expressive Fraunces italic with vivid prismatic RGB glass dispersion)
   */
  wordmarkStyle: 0 | 1 | 2 | 3 | 4;
  editorial: FooterEditorialCopy;

  /** Optical WebGL2 water & 2.5D depth parameters */
  speed: number;
  effectTopY: number;
  effectFadeBand: number;
  parallaxDepth: number;
  breathStrength: number;
  refractStrength: number;
  refractScale: number;
  flowDir: [number, number];

  causticColor: [number, number, number];
  causticIntensity: number;
  causticScale: number;
  causticSoftness: number;
  causticSunWeight: number;

  rayColor: [number, number, number];
  rayIntensity: number;
  rayOrigin: [number, number];
  raySharpness: number;
  raySpread: number;
  rayOcclusion: number;

  snellCenter: [number, number];
  snellColor: [number, number, number];
  snellIntensity: number;

  /** Distinctive per-world dynamic water physics! */
  rippleIntensity: number;   // Concentric zen pond ripples (04 KAIYO)
  bubbleIntensity: number;   // 3-layer rising hollow translucent bubbles (05 PRISM)
  prismStrength: number;     // Subtle underwater RGB dispersion (05 PRISM)

  sparkleIntensity: number;
  sparkleSharpness: number;
  moteIntensity: number;
  waterLift: number;

  bloomStrength: number;
  halationTint: [number, number, number];
  grainStrength: number;

  textTint: [number, number, number];
  textAccent: [number, number, number];
  textOutline: [number, number, number];
  textOutlineAlpha: number;
}

export const TEMPLATES: Record<TemplateId, PosterTemplate> = {
  mizuki: {
    id: 'mizuki',
    index: '01',
    name: 'MIZUKI',
    subtitle: 'Japanese Spring · Instrument Serif',
    plateUrl: './plates/mizuki-spring.jpg',
    depthUrl: './plates/mizuki-spring-depth.png',
    defaultWordmark: 'Mizuki',
    wordmarkFont: '"Instrument Serif", "Cormorant Garamond", Georgia, serif',
    wordmarkWeight: 400,
    wordmarkItalic: false,
    wordmarkTracking: 0,
    wordmarkRect: [0.04, 0.215, 0.92, 0.235],
    wordmarkAlign: 'center',
    wordmarkStyle: 0,
    editorial: {
      statement: 'Quiet tools shaped like clear water and morning light.',
      copyright: '© 2026 Mizuki Studio',
      col1Title: 'Studio',
      col1Links: ['Practice', 'Journal', 'hello@mizuki.jp'],
      col2Title: 'Connect',
      col2Links: ['Works', 'Colophon', 'Instagram'],
      inkColor: '#132830',
      mutedColor: '#72858e',
      hoverColor: '#13829c',
      statementFont: 'var(--font-display)',
      statementItalic: true,
    },
    speed: 0.78,
    effectTopY: 0.30,
    effectFadeBand: 0.08,
    parallaxDepth: 0.042,
    breathStrength: 0.34,
    refractStrength: 0.0028,
    refractScale: 3.1,
    flowDir: [0.24, 0.34],
    causticColor: [0.96, 1.0, 0.95],
    causticIntensity: 0.56,
    causticScale: 3.2,
    causticSoftness: 0.52,
    causticSunWeight: 0.16,
    rayColor: [0.84, 0.99, 1.0],
    rayIntensity: 0.96,
    rayOrigin: [0.50, -0.26],
    raySharpness: 0.80,
    raySpread: 1.44,
    rayOcclusion: 0.86,
    snellCenter: [0.50, 0.39],
    snellColor: [0.84, 0.99, 1.0],
    snellIntensity: 0.78,
    rippleIntensity: 0.0,
    bubbleIntensity: 0.0,
    prismStrength: 0.0,
    sparkleIntensity: 1.32,
    sparkleSharpness: 0.97,
    moteIntensity: 0.50,
    waterLift: 0.16,
    bloomStrength: 0.40,
    halationTint: [0.86, 0.99, 1.0],
    grainStrength: 0.015,
    textTint: [0.26, 0.70, 0.84],
    textAccent: [0.46, 0.78, 0.44],
    textOutline: [0.20, 0.58, 0.74],
    textOutlineAlpha: 0.74,
  },

  tidal: {
    id: 'tidal',
    index: '02',
    name: 'TIDAL',
    subtitle: 'Prussian Cyanotype · Cormorant Italic',
    plateUrl: './plates/tidal-cyanotype.jpg',
    depthUrl: './plates/tidal-cyanotype-depth.png',
    defaultWordmark: 'Tidal',
    wordmarkFont: '"Cormorant Garamond", Georgia, serif',
    wordmarkWeight: 300,
    wordmarkItalic: true,
    wordmarkTracking: 0.02,
    wordmarkRect: [0.05, 0.205, 0.90, 0.245],
    wordmarkAlign: 'center',
    wordmarkStyle: 1,
    editorial: {
      statement: 'Botanical prints exposed in salt water and noon sun.',
      copyright: '© 2026 Tidal Press',
      col1Title: 'Editions',
      col1Links: ['Prints', 'Archive', 'press@tidal.co'],
      col2Title: 'Index',
      col2Links: ['Process', 'Stockists', 'X / Twitter'],
      inkColor: '#0e2544',
      mutedColor: '#697a90',
      hoverColor: '#1a4f8b',
      statementFont: 'var(--font-serif)',
      statementItalic: true,
    },
    speed: 0.74,
    effectTopY: 0.30,
    effectFadeBand: 0.07,
    parallaxDepth: 0.044,
    breathStrength: 0.36,
    refractStrength: 0.0029,
    refractScale: 2.9,
    flowDir: [-0.26, 0.38],
    causticColor: [0.86, 0.95, 1.0],
    causticIntensity: 0.50,
    causticScale: 3.4,
    causticSoftness: 0.42,
    causticSunWeight: 0.24,
    rayColor: [0.80, 0.93, 1.0],
    rayIntensity: 1.04,
    rayOrigin: [0.51, -0.24],
    raySharpness: 0.84,
    raySpread: 1.40,
    rayOcclusion: 0.92,
    snellCenter: [0.50, 0.39],
    snellColor: [0.86, 0.96, 1.0],
    snellIntensity: 0.72,
    rippleIntensity: 0.0,
    bubbleIntensity: 0.0,
    prismStrength: 0.0,
    sparkleIntensity: 1.38,
    sparkleSharpness: 0.98,
    moteIntensity: 0.68,
    waterLift: 0.10,
    bloomStrength: 0.42,
    halationTint: [0.78, 0.91, 1.0],
    grainStrength: 0.018,
    textTint: [0.12, 0.36, 0.64],
    textAccent: [0.74, 0.88, 1.0],
    textOutline: [0.09, 0.27, 0.52],
    textOutlineAlpha: 0.80,
  },

  solis: {
    id: 'solis',
    index: '03',
    name: 'SOLIS',
    subtitle: 'Modernist Pool · Syne Architectural',
    plateUrl: './plates/solis-pool.jpg',
    depthUrl: './plates/solis-pool-depth.png',
    defaultWordmark: 'SOLIS',
    wordmarkFont: '"Syne", "Inter", sans-serif',
    wordmarkWeight: 800,
    wordmarkItalic: false,
    wordmarkTracking: -0.02,
    wordmarkRect: [0.04, 0.208, 0.92, 0.22],
    wordmarkAlign: 'left',
    wordmarkStyle: 2,
    editorial: {
      statement: 'ARCHITECTURE OF SUMMER PAVILIONS & POOLS.',
      copyright: 'NO. 03 · 36.4°N AEGEAN PRESS',
      col1Title: 'Pavilion',
      col1Links: ['Projects', 'Materials', 'desk@solis.arch'],
      col2Title: 'Directory',
      col2Links: ['Monographs', 'Exhibitions', 'Instagram'],
      inkColor: '#132a30',
      mutedColor: '#6f8187',
      hoverColor: '#c25138',
      statementFont: 'var(--font-mono)',
      statementItalic: false,
    },
    speed: 0.86,
    effectTopY: 0.31,
    effectFadeBand: 0.06,
    parallaxDepth: 0.034,
    breathStrength: 0.28,
    refractStrength: 0.0034,
    refractScale: 3.6,
    flowDir: [0.52, 0.32],
    causticColor: [0.98, 1.0, 1.0],
    causticIntensity: 0.72,
    causticScale: 3.8,
    causticSoftness: 0.16,
    causticSunWeight: 0.42,
    rayColor: [0.96, 1.0, 0.98],
    rayIntensity: 0.16,
    rayOrigin: [0.78, -0.32],
    raySharpness: 0.35,
    raySpread: 1.70,
    rayOcclusion: 0.20,
    snellCenter: [0.68, 0.35],
    snellColor: [0.92, 0.99, 1.0],
    snellIntensity: 0.30,
    rippleIntensity: 0.0,
    bubbleIntensity: 0.0,
    prismStrength: 0.0,
    sparkleIntensity: 1.25,
    sparkleSharpness: 0.96,
    moteIntensity: 0.08,
    waterLift: 0.08,
    bloomStrength: 0.28,
    halationTint: [0.92, 0.99, 1.0],
    grainStrength: 0.014,
    textTint: [0.16, 0.56, 0.66],
    textAccent: [0.80, 0.35, 0.24],
    textOutline: [0.10, 0.42, 0.52],
    textOutlineAlpha: 0.78,
  },

  kaiyo: {
    id: 'kaiyo',
    index: '04',
    name: 'KAIYO',
    subtitle: 'Kyoto Ink Pond · Bodoni Moda',
    plateUrl: './plates/kaiyo-koi.jpg',
    depthUrl: './plates/kaiyo-koi-depth.png',
    defaultWordmark: 'KAIYO',
    wordmarkFont: '"Bodoni Moda", "Cormorant Garamond", Georgia, serif',
    wordmarkWeight: 400,
    wordmarkItalic: false,
    wordmarkTracking: 0.14,
    wordmarkRect: [0.05, 0.252, 0.90, 0.215],
    wordmarkAlign: 'center',
    wordmarkStyle: 3,
    editorial: {
      statement: 'Stillness, mineral pigment, and slow surface ripples.',
      copyright: '© 2026 Kaiyo Kyoto · 静池',
      col1Title: 'Gallery',
      col1Links: ['Editions', 'Tea Room', 'kyoto@kaiyo.jp'],
      col2Title: 'Archive',
      col2Links: ['Catalog', 'Visits', 'Instagram'],
      inkColor: '#1e2c2e',
      mutedColor: '#788586',
      hoverColor: '#b83c2a',
      statementFont: 'var(--font-bodoni)',
      statementItalic: true,
    },
    speed: 0.62,
    effectTopY: 0.35,
    effectFadeBand: 0.10,
    parallaxDepth: 0.036,
    breathStrength: 0.24,
    refractStrength: 0.0022,
    refractScale: 2.3,
    flowDir: [0.12, 0.16],
    causticColor: [0.90, 0.96, 0.95],
    causticIntensity: 0.22,
    causticScale: 2.4,
    causticSoftness: 0.72,
    causticSunWeight: 0.30,
    rayColor: [0.92, 0.96, 0.95],
    rayIntensity: 0.0,
    rayOrigin: [0.50, -0.30],
    raySharpness: 0.20,
    raySpread: 1.60,
    rayOcclusion: 0.0,
    snellCenter: [0.52, 0.42],
    snellColor: [0.92, 0.97, 0.96],
    snellIntensity: 0.24,
    rippleIntensity: 1.0,
    bubbleIntensity: 0.0,
    prismStrength: 0.0,
    sparkleIntensity: 0.42,
    sparkleSharpness: 0.85,
    moteIntensity: 0.18,
    waterLift: 0.06,
    bloomStrength: 0.24,
    halationTint: [0.90, 0.95, 0.94],
    grainStrength: 0.020,
    textTint: [0.22, 0.34, 0.37],
    textAccent: [0.78, 0.27, 0.19],
    textOutline: [0.16, 0.25, 0.28],
    textOutlineAlpha: 0.82,
  },

  prism: {
    id: 'prism',
    index: '05',
    name: 'PRISM',
    subtitle: 'Bubble Optics · Fraunces Soft Italic',
    plateUrl: './plates/prism-bubbles.jpg',
    depthUrl: './plates/prism-bubbles-depth.png',
    defaultWordmark: 'Prism',
    wordmarkFont: '"Fraunces", "Instrument Serif", Georgia, serif',
    wordmarkWeight: 800,
    wordmarkItalic: true,
    wordmarkTracking: -0.02,
    wordmarkRect: [0.05, 0.222, 0.90, 0.235],
    wordmarkAlign: 'center',
    wordmarkStyle: 4,
    editorial: {
      statement: 'Fluid optics, rising air, and light split through water.',
      copyright: '© 2026 Prism Optics Lab',
      col1Title: 'Lab',
      col1Links: ['Experiments', 'Shaders', 'lab@prism.io'],
      col2Title: 'Open',
      col2Links: ['Changelog', 'GitHub', 'X / Twitter'],
      inkColor: '#222836',
      mutedColor: '#7b8294',
      hoverColor: '#7664b8',
      statementFont: 'var(--font-fraunces)',
      statementItalic: false,
    },
    speed: 0.82,
    effectTopY: 0.32,
    effectFadeBand: 0.09,
    parallaxDepth: 0.044,
    breathStrength: 0.36,
    refractStrength: 0.0028,
    refractScale: 2.8,
    flowDir: [0.58, -0.68],
    causticColor: [0.96, 0.98, 1.0],
    causticIntensity: 0.34,
    causticScale: 2.9,
    causticSoftness: 0.62,
    causticSunWeight: 0.45,
    rayColor: [0.92, 0.96, 1.0],
    rayIntensity: 0.46,
    rayOrigin: [0.84, -0.18],
    raySharpness: 0.55,
    raySpread: 1.65,
    rayOcclusion: 0.0,
    snellCenter: [0.68, 0.48],
    snellColor: [0.98, 0.94, 0.90],
    snellIntensity: 0.48,
    rippleIntensity: 0.0,
    bubbleIntensity: 1.0,
    prismStrength: 1.0,
    sparkleIntensity: 1.48,
    sparkleSharpness: 0.98,
    moteIntensity: 0.32,
    waterLift: 0.14,
    bloomStrength: 0.40,
    halationTint: [0.95, 0.94, 1.0],
    grainStrength: 0.016,
    textTint: [0.30, 0.66, 0.82],
    textAccent: [0.92, 0.64, 0.52],
    textOutline: [0.34, 0.50, 0.72],
    textOutlineAlpha: 0.74,
  },
};

export const TEMPLATE_ORDER: TemplateId[] = ['mizuki', 'tidal', 'solis', 'kaiyo', 'prism'];
