export interface TextureBuffer {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface WordmarkTextureOptions {
  text: string;
  fontFamily: string;
  fontWeight?: number;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  letterSpacingEm?: number;
  width?: number;
  height?: number;
}

/**
 * Generates a lossless RGBA Uint8Array typography mask & bevel map for real-time
 * WebGL2 liquid-glass refraction, chromatic dispersion, and meniscus highlights.
 *  - R: crisp glyph interior alpha
 *  - G: delicate hairline contour stroke
 *  - B: soft interior bevel gradient (drives glass refraction normals)
 *  - A: soft outer ambient halo
 */
export function createWordmarkTexture(opts: WordmarkTextureOptions): TextureBuffer {
  const {
    text,
    fontFamily,
    fontWeight = 400,
    italic = false,
    align = 'center',
    letterSpacingEm = 0,
    width = 1600,
    height = 560,
  } = opts;

  const displayText = text.trim() || 'Mizuki';

  const makeLayer = () => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    return { c, ctx };
  };

  const fillLayer = makeLayer();
  const strokeLayer = makeLayer();
  const bevelLayer = makeLayer();
  const haloLayer = makeLayer();

  const stylePrefix = italic ? 'italic ' : '';
  let fontSize = Math.round(height * 0.72);

  const setFont = (ctx: CanvasRenderingContext2D, sz: number) => {
    ctx.font = `${stylePrefix}${fontWeight} ${sz}px ${fontFamily}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
        letterSpacingEm !== 0 ? `${Math.round(sz * letterSpacingEm)}px` : '0px';
    }
  };

  setFont(fillLayer.ctx, fontSize);
  const measured = fillLayer.ctx.measureText(displayText).width;
  const maxAllowed = width * 0.88;
  if (measured > maxAllowed && measured > 0) {
    fontSize = Math.floor(fontSize * (maxAllowed / measured));
  }
  fontSize = Math.max(72, Math.min(fontSize, Math.round(height * 0.76)));

  const anchorX = align === 'left' ? width * 0.04 : align === 'right' ? width * 0.96 : width * 0.5;
  const baselineY = height * 0.74;

  // R: Crisp fill
  {
    const ctx = fillLayer.ctx;
    setFont(ctx, fontSize);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(displayText, anchorX, baselineY);
  }

  // G: Crisp whisper-thin contour
  {
    const ctx = strokeLayer.ctx;
    setFont(ctx, fontSize);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2.0, fontSize * 0.0085);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeText(displayText, anchorX, baselineY);
  }

  // B: Smooth interior bevel
  {
    const ctx = bevelLayer.ctx;
    ctx.save();
    ctx.filter = `blur(${Math.round(fontSize * 0.026)}px)`;
    ctx.drawImage(fillLayer.c, 0, 0);
    ctx.restore();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(fillLayer.c, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  // A: Soft outer glow halo
  {
    const ctx = haloLayer.ctx;
    ctx.save();
    ctx.filter = `blur(${Math.round(fontSize * 0.055)}px)`;
    ctx.drawImage(fillLayer.c, 0, 0);
    ctx.restore();
  }

  const rPx = fillLayer.ctx.getImageData(0, 0, width, height).data;
  const gPx = strokeLayer.ctx.getImageData(0, 0, width, height).data;
  const bPx = bevelLayer.ctx.getImageData(0, 0, width, height).data;
  const aPx = haloLayer.ctx.getImageData(0, 0, width, height).data;

  const totalBytes = width * height * 4;
  const dst = new Uint8Array(totalBytes);
  for (let i = 0; i < totalBytes; i += 4) {
    dst[i] = rPx[i + 3];
    dst[i + 1] = gPx[i + 3];
    dst[i + 2] = bPx[i + 3];
    dst[i + 3] = aPx[i + 3];
  }

  return { width, height, data: dst };
}
