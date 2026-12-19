# Waterline

**Zero-dependency 2.5D WebGL2 editorial water footer engine** — half-submerged display typography crossing seamlessly from clean white negative space into live, depth-mapped water worlds.

**[Live Demo →](https://feitangyuan.github.io/waterline/)** · Press `1`–`5` to switch worlds · Move pointer for 2.5D parallax & ripples · Drop any photo to animate it

![Waterline Live Demo](./docs/demo.gif)

## Highlights

- **Zero Runtime Dependencies** — Pure TypeScript + native WebGL2 (`~19 kB` gzipped), running at 60 fps with automatic `IntersectionObserver` pausing and `prefers-reduced-motion` support.
- **True 2.5D Depth Parallax** — 10-step Parallax Occlusion Mapping (POM) driven by 4-channel optical depth maps (`depth`, `waterMask`, `sunlitMask`, `occluder`), so foreground boulders, reefs, koi, and bubbles separate naturally in depth as the pointer moves or the camera gently breathes.
- **Half-Submerged Live Typography** — Upper stems (~60%) stand crisp in pure `#FFFFFF` editorial air while lower feet (~40%) pierce the moving waterline with buoyant swell, liquid wave refraction, specular meniscus highlights, and interactive cursor ripples.
- **Distinct Water Physics per World** — Depth-occluded volumetric sunbeams, normal-mapped caustics, underwater floor shadows, concentric zen pond ripples, rising 3-layer hollow bubbles, and RGB glass-prism dispersion.
- **Bring Your Own Artwork (`+ PHOTO` / Drag & Drop)** — Drop any illustration or photo onto the canvas; Waterline synthesizes a real-time optical depth map in the browser automatically.

## 5 Built-in Explorations

![All 5 Waterline Presets](./docs/showcase.jpg)

| # | Preset | Water World & Optics | Typography Treatment |
|---|---|---|---|
| `01` | **MIZUKI** | Japanese mint spring, drifting leaves, Snell window & crisp god-ray needles | `Instrument Serif` · watercolor foliage glass |
| `02` | **TIDAL** | Prussian-blue cyanotype swell, sea-kelp silhouettes & deep-water rays | `Cormorant Garamond` Italic · blue-to-silver negative inversion |
| `03` | **SOLIS** | Modernist pool steps, diagonal terracotta lane, sharp caustic grid & floor shadow | `Syne` 800 · bold architectural glass block |
| `04` | **KAIYO** | Tranquil Kyoto ink pond, floating koi silhouettes & concentric zen ripples | `Bodoni Moda` · wide-tracked mineral ink serif |
| `05` | **PRISM** | Abstract rising bubble curtain, 3-layer hollow bubbles & subtle dispersion | `Fraunces` 800 Italic · chromatic RGB glass prism |

## Quick Start

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5178/` in your browser.

## Programmatic Usage

```ts
import { WaterPosterEngine } from './src';

const engine = new WaterPosterEngine({
  canvas: document.querySelector<HTMLCanvasElement>('#poster-canvas')!,
  template: 'mizuki', // 'mizuki' | 'tidal' | 'solis' | 'kaiyo' | 'prism'
  wordmark: 'Waterline',
});

// Smoothly transition between worlds
await engine.setTemplate('solis', 'SOLIS');

// Update the crossing wordmark live
engine.setWordmark('Daylight');

// Drop in any custom artwork or photo (auto-generates optical depth map)
await engine.setCustomImage('/path/to/your-artwork.jpg');
```

## Shortcuts & URL Parameters

- `1` – `5` — Switch between all 5 editorial water footers
- `H` — Toggle Clean Mode (hide the bottom index bar for recording or embedding)
- Deep links: `?template=tidal&text=Waterline&view=full&clean=1`

## Build

```bash
npm run typecheck
npm run build
```

## License

[MIT](./LICENSE) © 2026 feitangyuan
