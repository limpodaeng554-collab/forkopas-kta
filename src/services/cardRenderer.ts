import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import {
  CARD_DIMENSIONS_MM,
  CARD_HEIGHT,
  CARD_WIDTH,
  DEFAULT_ASSET_PATHS,
  assetPath,
  formatKtaSpaced,
} from '../lib/defaults';
import type { AppSettings, CardPrintPreset, DesignSettings, Member } from '../types';

export interface CardRenderInput {
  member: Pick<
    Member,
    'ktaNumber' | 'fullName' | 'nickname' | 'position' | 'contact' | 'unit' | 'photoUrl'
  >;
  photoOverrideDataUrl?: string | null;
  design: DesignSettings;
  appSettings: AppSettings;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const existing = imageCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      // Evict failed entries so retry is possible later
      imageCache.delete(src);
      resolve(null);
    };
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function fitFontText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize: number,
  weight: string,
  family: string
): number {
  let size = initialSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 1;
  }
  return minSize;
}

function buildBarcodeCanvas(value: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, value || 'BGR-01000', {
      format: 'CODE128',
      lineColor: '#000000',
      background: '#ffffff',
      width: 3,
      height: 110,
      displayValue: false,
      margin: 10,
      marginLeft: 14,
      marginRight: 14,
    });
  } catch {
    // Fallback canvas if invalid characters
    canvas.width = 300;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 300, 100);
    }
  }
  return canvas;
}

export async function renderFrontCard(
  canvas: HTMLCanvasElement,
  input: CardRenderInput,
  scale = 1
): Promise<void> {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);

  const { member, design, appSettings, photoOverrideDataUrl } = input;

  // Base dark tactical background
  ctx.fillStyle = '#110b0a';
  ctx.fillRect(0, 0, W, H);

  const isOriginalFrontTemplate = !design.frontBgUrl.trim();
  const frontBgSrc = design.frontBgUrl.trim() || assetPath(DEFAULT_ASSET_PATHS.frontBg);
  const logoSrc = design.frontLogoUrl.trim() || assetPath(DEFAULT_ASSET_PATHS.logo);
  const wordmarkSrc = design.frontWordmarkUrl.trim() || assetPath(DEFAULT_ASSET_PATHS.frontWordmark);
  const photoSrc = photoOverrideDataUrl || member.photoUrl || '';

  const [bgImg, logoImg, wordmarkImg, photoImg] = await Promise.all([
    loadImage(frontBgSrc),
    isOriginalFrontTemplate && !design.frontLogoUrl.trim() ? Promise.resolve(null) : loadImage(logoSrc),
    isOriginalFrontTemplate &&
    !design.frontWordmarkUrl.trim() &&
    appSettings.organizationName === 'FORKOPAS INDONESIA'
      ? Promise.resolve(null)
      : loadImage(wordmarkSrc),
    photoSrc ? loadImage(photoSrc) : Promise.resolve(null),
  ]);

  if (bgImg) {
    if (isOriginalFrontTemplate) {
      // Render authentic original front template 1:1 with exact proportions & colors
      ctx.drawImage(bgImg, 0, 0, W, H);
    } else {
      drawImageCover(ctx, bgImg, 0, 0, W, H);
    }
  }

  // Only apply tactical dark scrim, vignette, and extra watermark when using a custom uploaded background
  if (!isOriginalFrontTemplate) {
    const scrim = ctx.createLinearGradient(0, 0, W * 0.72, 0);
    scrim.addColorStop(0, 'rgba(14, 9, 8, 0.88)');
    scrim.addColorStop(0.55, 'rgba(14, 9, 8, 0.62)');
    scrim.addColorStop(1, 'rgba(14, 9, 8, 0.08)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);

    const vGrad = ctx.createLinearGradient(0, 0, 0, H);
    vGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
    vGrad.addColorStop(0.18, 'rgba(0,0,0,0)');
    vGrad.addColorStop(0.82, 'rgba(0,0,0,0)');
    vGrad.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, W, H);

    if (design.showWatermark && logoImg) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      const wmSize = 720;
      ctx.drawImage(logoImg, -165, -22, wmSize, wmSize);
      ctx.restore();
    }
  }

  // Outer green rounded border frame (exact original template coords: x=35, y=34, w=1050, h=600)
  // Avoid double-stroking on top of the original template unless borderColor is customized.
  const customBorder = (design.borderColor || '#148f00').toLowerCase() !== '#148f00';
  if (!isOriginalFrontTemplate || customBorder) {
    ctx.save();
    drawRoundedRectPath(ctx, 35, 34, 1050, 600, 22);
    ctx.strokeStyle = design.borderColor || '#148f00';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();
  }

  // Member Photo box with crisp white border matching original template (outer x=116, y=107, w=261, h=306)
  const px = design.photoX;
  const py = design.photoY;
  const pw = design.photoW;
  const ph = design.photoH;
  const frameThick = 6;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - frameThick, py - frameThick, pw + frameThick * 2, ph + frameThick * 2);
  ctx.restore();

  if (photoImg) {
    drawImageCover(ctx, photoImg, px, py, pw, ph);
  } else {
    ctx.fillStyle = '#262626';
    ctx.fillRect(px, py, pw, ph);
    // Clean minimal silhouette placeholder
    ctx.fillStyle = '#525252';
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph * 0.36, Math.min(pw, ph) * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px + pw / 2, py + ph * 0.85, pw * 0.34, ph * 0.28, 0, Math.PI, 0, false);
    ctx.fill();
    ctx.fillStyle = '#a3a3a3';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FOTO ANGGOTA', px + pw / 2, py + ph - 18);
    ctx.textAlign = 'left';
  }

  // Code 128 Barcode with pure white quiet zone matching original slot (x=70, y=431, w=343, h=121)
  const bx = design.barcodeX;
  const by = design.barcodeY;
  const bw = design.barcodeW;
  const bh = design.barcodeH;
  const barcodeCanvas = buildBarcodeCanvas(member.ktaNumber || 'BGR-01000');

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by, bw, bh);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(barcodeCanvas, bx + 4, by + 2, bw - 8, bh - 4);
  ctx.restore();

  // Member number text below barcode (spaced white text matching original y=560..575)
  ctx.save();
  const codeText = formatKtaSpaced(member.ktaNumber || 'BGR-01000');
  const codeFontSize = fitFontText(
    ctx,
    codeText,
    bw - 8,
    21,
    13,
    '600',
    '"JetBrains Mono", "Plus Jakarta Sans", monospace'
  );
  ctx.font = `600 ${codeFontSize}px "JetBrains Mono", "Plus Jakarta Sans", monospace`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 4;
  ctx.fillText(codeText, bx + bw / 2, by + bh + 8);
  ctx.restore();

  // Member Details Column (exact original rhythm: Name y=80; labels y=147/253/359/465; values +39)
  const tx = design.textX;
  let ty = design.textY;
  const ts = design.textScale || 1;
  const maxNameWidth = W - tx - 62;
  const logoLeftBound = isOriginalFrontTemplate ? 848 : design.frontLogoX;
  const logoTopBound = isOriginalFrontTemplate ? 348 : design.frontLogoY;

  const displayName = member.nickname.trim()
    ? `${member.fullName.toUpperCase()} (${member.nickname.toUpperCase()})`
    : (member.fullName || 'NAMA ANGGOTA').toUpperCase();

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.88)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  const nameFontSize = fitFontText(
    ctx,
    displayName,
    maxNameWidth,
    Math.round(39 * ts),
    19,
    '700',
    '"Plus Jakarta Sans", sans-serif'
  );
  ctx.font = `700 ${nameFontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(displayName, tx, ty);

  // Align first label baseline to original y=147 when textY=80 and textScale=1
  ty = design.textY + Math.round(67 * ts);

  const drawField = (label: string, value: string) => {
    const rowBottomEstimate = ty + Math.round(70 * ts);
    const maxW =
      rowBottomEstimate > logoTopBound
        ? Math.max(220, logoLeftBound - tx - 16)
        : maxNameWidth;

    const labelSize = Math.round(25 * ts);
    ctx.font = `500 ${labelSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#e5e5e5';
    ctx.fillText(`${label} :`, tx, ty);

    const valY = ty + Math.round(39 * ts);
    const valText = value || '-';
    const valSize = fitFontText(
      ctx,
      valText,
      maxW,
      Math.round(36 * ts),
      18,
      '700',
      '"Plus Jakarta Sans", sans-serif'
    );
    ctx.font = `700 ${valSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(valText, tx, valY);

    ty += Math.round(106 * ts);
  };

  drawField('POSITION', (member.position || 'MEMBER').toUpperCase());
  drawField('CONTACT', member.contact || '-');
  drawField('UNIT', member.unit || '-');
  drawField('EXP. DATE', 'LIFE TIME');
  ctx.restore();

  // Bottom-right Circular Logo:
  // Preserved directly from the original front template unless admin uploads a custom logo or custom background.
  const flx = design.frontLogoX;
  const fly = design.frontLogoY;
  const fls = design.frontLogoSize;
  const shouldDrawLogo = !isOriginalFrontTemplate || Boolean(design.frontLogoUrl.trim());
  if (shouldDrawLogo && logoImg) {
    ctx.save();
    if (isOriginalFrontTemplate && design.frontLogoUrl.trim()) {
      // Mask original logo circle softly before drawing custom replacement logo
      ctx.fillStyle = '#140d0c';
      ctx.beginPath();
      ctx.arc(940, 447, 100, 0, Math.PI * 2);
      ctx.fill();
    }
    const glowCenterX = flx + fls / 2;
    const glowCenterY = fly + fls / 2;
    const glow = ctx.createRadialGradient(
      glowCenterX,
      glowCenterY,
      fls * 0.28,
      glowCenterX,
      glowCenterY,
      fls * 0.68
    );
    glow.addColorStop(0, 'rgba(245, 236, 198, 0.7)');
    glow.addColorStop(0.6, 'rgba(245, 236, 198, 0.22)');
    glow.addColorStop(1, 'rgba(245, 236, 198, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(glowCenterX, glowCenterY, fls * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(logoImg, flx, fly, fls, fls);
    ctx.restore();
  }

  // Front Wordmark below logo:
  // Preserved directly from the original front template unless admin uploads a custom wordmark, custom background, or renames the organization.
  const fwx = design.frontWordmarkX;
  const fwy = design.frontWordmarkY;
  const fww = design.frontWordmarkW;
  const orgNameChanged = appSettings.organizationName !== 'FORKOPAS INDONESIA';
  const shouldDrawWordmark =
    !isOriginalFrontTemplate || Boolean(design.frontWordmarkUrl.trim()) || orgNameChanged;

  if (shouldDrawWordmark) {
    if (isOriginalFrontTemplate) {
      // Mask original wordmark area cleanly before drawing replacement
      ctx.save();
      ctx.fillStyle = '#140d0c';
      ctx.fillRect(664, 566, 396, 52);
      ctx.restore();
    }
    if (wordmarkImg && !design.frontWordmarkUrl.trim() && orgNameChanged) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const wSize = fitFontText(
        ctx,
        appSettings.organizationName.toUpperCase(),
        fww,
        36,
        18,
        '700',
        '"Stardos Stencil", serif'
      );
      ctx.font = `700 ${wSize}px "Stardos Stencil", serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(242, 234, 200, 0.65)';
      ctx.strokeText(appSettings.organizationName.toUpperCase(), fwx + fww / 2, fwy);
      ctx.fillStyle = '#0c0c0c';
      ctx.fillText(appSettings.organizationName.toUpperCase(), fwx + fww / 2, fwy);
      ctx.restore();
    } else if (wordmarkImg) {
      const aspect = wordmarkImg.height / wordmarkImg.width;
      const fwh = Math.round(fww * aspect);
      ctx.save();
      ctx.shadowColor = 'rgba(242, 234, 200, 0.6)';
      ctx.shadowBlur = 10;
      ctx.drawImage(wordmarkImg, fwx, fwy, fww, fwh);
      ctx.restore();
    } else {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 32px "Stardos Stencil", serif';
      ctx.fillStyle = '#ede6c8';
      ctx.fillText(appSettings.organizationName.toUpperCase(), fwx + fww / 2, fwy);
      ctx.restore();
    }
  }

  ctx.restore();
}

interface SafeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TextParagraphSpec {
  text: string;
  weight: string;
  family: string;
  color: string;
  sizeOffset?: number;
}

interface WrappedLineLayout {
  text: string;
  font: string;
  color: string;
  fontSize: number;
  lineWidth: number;
  descent: number;
}

function measureLineHeightAndDescent(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSize: number
): { ascent: number; descent: number } {
  const m = ctx.measureText(text || 'Ag');
  const ascent =
    typeof m.actualBoundingBoxAscent === 'number' && m.actualBoundingBoxAscent > 0
      ? Math.max(m.actualBoundingBoxAscent, fontSize * 0.8)
      : fontSize * 0.88;
  const descent =
    typeof m.actualBoundingBoxDescent === 'number' && m.actualBoundingBoxDescent > 0
      ? Math.max(m.actualBoundingBoxDescent, fontSize * 0.22)
      : fontSize * 0.28;
  return { ascent, descent };
}

function breakLongWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number
): string[] {
  const parts: string[] = [];
  let current = '';
  for (const ch of word) {
    const candidate = current + ch;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      parts.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts.length > 0 ? parts : [word];
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  if (ctx.measureText(normalized).width <= maxWidth) {
    return [normalized];
  }

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!word) continue;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = '';
    }

    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
    } else {
      const broken = breakLongWord(ctx, word, maxWidth);
      for (let i = 0; i < broken.length - 1; i++) {
        lines.push(broken[i]);
      }
      current = broken[broken.length - 1];
    }
  }

  if (current) lines.push(current);
  return lines;
}

/**
 * Wraps, measures, proportionally scales, verifies bounding-box containment
 * (both horizontal width and real glyph descender height), and draws text
 * strictly clipped within `box`. Never deletes or truncates input paragraphs.
 */
function drawFittedTextBox(
  ctx: CanvasRenderingContext2D,
  paragraphs: TextParagraphSpec[],
  box: SafeRect,
  options: {
    initialFontSize: number;
    minFontSize: number;
    lineHeightRatio: number;
    hardMinFontSize?: number;
  }
): { finalFontSize: number; bottomY: number; lineCount: number } {
  const cleanParagraphs = paragraphs.filter((p) => p.text.trim().length > 0);
  if (cleanParagraphs.length === 0 || box.width <= 4 || box.height <= 4) {
    return { finalFontSize: options.initialFontSize, bottomY: box.y, lineCount: 0 };
  }

  const absoluteMin = options.hardMinFontSize ?? 7;

  const computeLayout = (
    baseSize: number,
    lineRatio: number
  ): {
    lines: WrappedLineLayout[];
    step: number;
    totalHeight: number;
    maxLineWidth: number;
  } => {
    const lines: WrappedLineLayout[] = [];
    let maxLineWidth = 0;
    let maxFontSize = baseSize;

    for (const p of cleanParagraphs) {
      const fontSize = Math.max(absoluteMin, baseSize + (p.sizeOffset ?? 0));
      if (fontSize > maxFontSize) maxFontSize = fontSize;
      const font = `${p.weight} ${fontSize}px ${p.family}`;
      ctx.font = font;
      const wrapped = wrapTextLines(ctx, p.text, box.width);
      for (const wLine of wrapped) {
        const lineWidth = ctx.measureText(wLine).width;
        const { descent } = measureLineHeightAndDescent(ctx, wLine, fontSize);
        if (lineWidth > maxLineWidth) maxLineWidth = lineWidth;
        lines.push({ text: wLine, font, color: p.color, fontSize, lineWidth, descent });
      }
    }

    const step = Math.max(maxFontSize * lineRatio, maxFontSize + 1);
    const last = lines[lines.length - 1];
    const lastBottomOffset = last
      ? Math.max(last.fontSize * 1.05, last.fontSize * 0.88 + last.descent)
      : 0;
    const totalHeight = lines.length > 0 ? (lines.length - 1) * step + lastBottomOffset : 0;

    return { lines, step, totalHeight, maxLineWidth };
  };

  let chosenSize = options.initialFontSize;
  let chosenRatio = options.lineHeightRatio;
  let chosen = computeLayout(chosenSize, chosenRatio);

  // Pass 1: scale proportionally within preferred lineHeightRatio down to minFontSize
  while (
    (chosen.totalHeight > box.height || chosen.maxLineWidth > box.width + 0.5) &&
    chosenSize > options.minFontSize
  ) {
    chosenSize = Math.max(options.minFontSize, Math.round((chosenSize - 0.5) * 2) / 2);
    chosen = computeLayout(chosenSize, chosenRatio);
  }

  // Pass 2: if still tight (extreme multi-line text), tighten line spacing slightly then scale down to hardMinFontSize
  if (chosen.totalHeight > box.height || chosen.maxLineWidth > box.width + 0.5) {
    chosenRatio = Math.min(chosenRatio, 1.12);
    chosen = computeLayout(chosenSize, chosenRatio);
    while (
      (chosen.totalHeight > box.height || chosen.maxLineWidth > box.width + 0.5) &&
      chosenSize > absoluteMin
    ) {
      chosenSize = Math.max(absoluteMin, Math.round((chosenSize - 0.5) * 2) / 2);
      chosen = computeLayout(chosenSize, chosenRatio);
    }
  }

  // Hard bounding-box clipping safety so zero ink can ever cross the safe boundary
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  let cursorY = box.y;
  let actualBottomY = box.y;
  for (const line of chosen.lines) {
    ctx.font = line.font;
    ctx.fillStyle = line.color;
    // Extra horizontal guard: maxWidth = box.width prevents subpixel overflow
    ctx.fillText(line.text, box.x, cursorY, box.width);
    const bottom = cursorY + Math.max(line.fontSize * 1.05, line.fontSize * 0.88 + line.descent);
    if (bottom > actualBottomY) actualBottomY = bottom;
    cursorY += chosen.step;
  }

  ctx.restore();
  return {
    finalFontSize: chosenSize,
    bottomY: Math.min(box.y + box.height, actualBottomY),
    lineCount: chosen.lines.length,
  };
}

export async function renderBackCard(
  canvas: HTMLCanvasElement,
  input: Pick<CardRenderInput, 'design' | 'appSettings'>,
  scale = 1
): Promise<void> {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);

  const { design, appSettings } = input;

  // Crisp pure white base
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const backBgSrc = design.backBgUrl.trim() || assetPath(DEFAULT_ASSET_PATHS.backBg);
  const logoSrc = design.backLogoUrl.trim() || assetPath(DEFAULT_ASSET_PATHS.logo);
  const wordmarkSrc = design.backWordmarkUrl.trim() || assetPath(DEFAULT_ASSET_PATHS.backWordmark);

  const [bgImg, logoImg, wordmarkImg] = await Promise.all([
    loadImage(backBgSrc),
    loadImage(logoSrc),
    loadImage(wordmarkSrc),
  ]);

  if (bgImg) {
    drawImageCover(ctx, bgImg, 0, 0, W, H);
  }

  // Left & Right red/black diagonal stripe bands (matching reference geometry exactly)
  const stripeTop = 300;
  const stripeBot = 376;
  const slant = 42;
  const redColor = '#bf0c00';
  const darkColor = '#212121';

  const drawPoly = (pts: [number, number][], color: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  // Left stripes
  drawPoly(
    [
      [0, stripeTop],
      [204, stripeTop],
      [204 + slant, stripeBot],
      [0, stripeBot],
    ],
    redColor
  );
  drawPoly(
    [
      [216, stripeTop],
      [272, stripeTop],
      [272 + slant, stripeBot],
      [216 + slant, stripeBot],
    ],
    darkColor
  );
  drawPoly(
    [
      [284, stripeTop],
      [318, stripeTop],
      [318 + slant, stripeBot],
      [284 + slant, stripeBot],
    ],
    redColor
  );

  // Right stripes
  drawPoly(
    [
      [764, stripeTop],
      [798, stripeTop],
      [798 + slant, stripeBot],
      [764 + slant, stripeBot],
    ],
    redColor
  );
  drawPoly(
    [
      [810, stripeTop],
      [866, stripeTop],
      [866 + slant, stripeBot],
      [810 + slant, stripeBot],
    ],
    darkColor
  );
  drawPoly(
    [
      [878, stripeTop],
      [W, stripeTop],
      [W, stripeBot],
      [878 + slant, stripeBot],
    ],
    redColor
  );

  // Outer green rounded border frame (exact original geometry — untouched)
  const padX = 36;
  const padY = 34;
  const borderWidth = 7;
  const borderRadius = 22;
  ctx.save();
  drawRoundedRectPath(ctx, padX, padY, W - padX * 2, H - padY * 2, borderRadius);
  ctx.strokeStyle = design.borderColor || '#148f00';
  ctx.lineWidth = borderWidth;
  ctx.stroke();
  ctx.restore();

  // Strict inner safe zone inside the green border (clears stroke thickness + corner curves + breathing margin)
  const borderInnerLeft = padX + borderWidth / 2;   // 39.5
  const borderInnerRight = W - padX - borderWidth / 2; // 1085.5
  const borderInnerTop = padY + borderWidth / 2;    // 37.5
  const borderInnerBottom = H - padY - borderWidth / 2; // 637.5

  const safeLeft = Math.ceil(borderInnerLeft + 26);   // 66
  const safeRight = Math.floor(borderInnerRight - 26); // 1059
  const safeTop = Math.ceil(borderInnerTop + 16);     // 54
  const safeBottom = Math.floor(borderInnerBottom - 16); // 621
  const safeWidth = safeRight - safeLeft;             // 993

  // Top-left ownership rules — wrapped, auto-scaled, and strictly bounded inside green border & clear of logo
  const termsLines = (Array.isArray(appSettings.termsLines) ? appSettings.termsLines : [])
    .map((line) => String(line ?? '').trim())
    .filter(Boolean)
    .slice(0, 6);

  if (termsLines.length > 0) {
    // Keep strictly above the center logo AND above the diagonal stripes (y=300)
    // If admin moved the center logo very high (<118px), constrain width to the left column clear of logo
    const logoTopClear = design.backLogoY - 12;
    const useLeftColumn = logoTopClear < safeTop + 64;
    const termsBox: SafeRect = useLeftColumn
      ? {
          x: safeLeft,
          y: safeTop,
          width: Math.max(180, Math.min(safeWidth, design.backLogoX - 18 - safeLeft)),
          height: Math.max(60, stripeTop - 14 - safeTop),
        }
      : {
          x: safeLeft,
          y: safeTop,
          width: safeWidth,
          height: Math.max(48, Math.min(logoTopClear, stripeTop - 14) - safeTop),
        };

    drawFittedTextBox(
      ctx,
      termsLines.map((text) => ({
        text,
        weight: '500',
        family: '"Plus Jakarta Sans", sans-serif',
        color: '#0f170c',
      })),
      termsBox,
      {
        initialFontSize: termsLines.length <= 3 ? 25 : 22,
        minFontSize: 11,
        lineHeightRatio: 1.18,
      }
    );
  }

  // Center circular FORKOPAS logo
  if (logoImg) {
    ctx.drawImage(logoImg, design.backLogoX, design.backLogoY, design.backLogoSize, design.backLogoSize);
  }

  // Wordmark / Organization short name below logo
  const bwx = design.backWordmarkX;
  const bwy = design.backWordmarkY;
  const bww = design.backWordmarkW;
  const orgNameText = (appSettings.organizationName || 'FORKOPAS INDONESIA').trim().toUpperCase();
  const isDefaultOrgName = orgNameText === 'FORKOPAS INDONESIA';
  let wordmarkBottomY = bwy + 40;

  if (!design.backWordmarkUrl && (!isDefaultOrgName || !wordmarkImg)) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(safeLeft, safeTop, safeWidth, safeBottom - safeTop);
    ctx.clip();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const wSize = fitFontText(
      ctx,
      orgNameText,
      safeWidth,
      40,
      18,
      '700',
      '"Stardos Stencil", serif'
    );
    ctx.font = `700 ${wSize}px "Stardos Stencil", serif`;
    ctx.fillStyle = '#111111';
    const measuredW = Math.min(safeWidth, ctx.measureText(orgNameText).width);
    const desiredCenterX = bwx + bww / 2;
    const centerX = Math.min(
      safeRight - measuredW / 2,
      Math.max(safeLeft + measuredW / 2, desiredCenterX)
    );
    const drawY = Math.max(design.backLogoY + design.backLogoSize + 4, bwy);
    ctx.fillText(orgNameText, centerX, drawY, safeWidth);
    wordmarkBottomY = drawY + wSize + 6;
    ctx.restore();
  } else if (wordmarkImg) {
    const aspect = wordmarkImg.height / wordmarkImg.width;
    const bwh = Math.round(bww * aspect);
    ctx.drawImage(wordmarkImg, bwx, bwy, bww, bwh);
    wordmarkBottomY = bwy + bwh + 8;
  }

  // Organization full subtitle (strictly bounded within safeLeft..safeRight)
  const fullName = (
    appSettings.organizationFullName || 'FORUM KOMUNIKASI OPERATOR AIRSOFT SPRING INDONESIA'
  )
    .trim()
    .toUpperCase();
  const subtitleY = Math.max(bwy + 46, wordmarkBottomY);
  let subtitleBottomY = subtitleY + 24;
  if (fullName) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(safeLeft, safeTop, safeWidth, safeBottom - safeTop);
    ctx.clip();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const subSize = fitFontText(ctx, fullName, safeWidth, 21, 12, '500', 'Georgia, serif');
    ctx.font = `500 ${subSize}px Georgia, serif`;
    ctx.fillStyle = '#1a1a1a';
    ctx.fillText(fullName, W / 2, subtitleY, safeWidth);
    const { descent } = measureLineHeightAndDescent(ctx, fullName, subSize);
    subtitleBottomY = subtitleY + subSize * 0.88 + descent + 8;
    ctx.restore();
  }

  // Secretariat Pusat address block bottom-left — wrapped, auto-scaled, and strictly bounded inside green border
  const secretariatLines = (Array.isArray(appSettings.secretariatLines) ? appSettings.secretariatLines : [])
    .map((line) => String(line ?? '').trim())
    .filter(Boolean)
    .slice(0, 12);

  if (secretariatLines.length > 0) {
    const secTop = Math.max(464, stripeBot + 14, Math.ceil(subtitleBottomY));
    const secBox: SafeRect = {
      x: safeLeft,
      y: Math.min(secTop, safeBottom - 36),
      width: safeWidth,
      height: Math.max(36, safeBottom - Math.min(secTop, safeBottom - 36)),
    };

    drawFittedTextBox(
      ctx,
      secretariatLines.map((text, idx) => ({
        text,
        weight: idx === 0 ? '700' : '400',
        family: 'Georgia, serif',
        color: '#111111',
        sizeOffset: idx === 0 ? 1 : 0,
      })),
      secBox,
      {
        initialFontSize: 20,
        minFontSize: 10,
        lineHeightRatio: 1.18,
      }
    );
  }

  ctx.restore();
}

export async function renderCombinedCanvas(input: CardRenderInput, scale = 1): Promise<HTMLCanvasElement> {
  const gap = 48;
  const pad = 40;
  const front = document.createElement('canvas');
  const back = document.createElement('canvas');
  await Promise.all([renderFrontCard(front, input, scale), renderBackCard(back, input, scale)]);

  const combined = document.createElement('canvas');
  combined.width = Math.round((CARD_WIDTH * 2 + gap + pad * 2) * scale);
  combined.height = Math.round((CARD_HEIGHT + pad * 2) * scale);

  const ctx = combined.getContext('2d');
  if (!ctx) return combined;

  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(0, 0, combined.width, combined.height);
  ctx.drawImage(front, Math.round(pad * scale), Math.round(pad * scale));
  ctx.drawImage(back, Math.round((pad + CARD_WIDTH + gap) * scale), Math.round(pad * scale));
  return combined;
}

export async function downloadCardPng(
  side: 'front' | 'back' | 'both',
  input: CardRenderInput
): Promise<void> {
  const ktaSafe = (input.member.ktaNumber || 'KTA').replace(/[^A-Z0-9-]/gi, '');
  let canvas: HTMLCanvasElement;

  if (side === 'both') {
    canvas = await renderCombinedCanvas(input, 2);
  } else {
    canvas = document.createElement('canvas');
    if (side === 'front') {
      await renderFrontCard(canvas, input, 2);
    } else {
      await renderBackCard(canvas, input, 2);
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `KTA-${ktaSafe}-${side === 'front' ? 'DEPAN' : side === 'back' ? 'BELAKANG' : 'DEPAN-BELAKANG'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadCardPdf(
  input: CardRenderInput,
  preset: CardPrintPreset,
  mode: 'exact-pages' | 'a4-sheet' = 'exact-pages'
): Promise<void> {
  const dims = CARD_DIMENSIONS_MM[preset];
  const ktaSafe = (input.member.ktaNumber || 'KTA').replace(/[^A-Z0-9-]/gi, '');

  const frontCanvas = document.createElement('canvas');
  const backCanvas = document.createElement('canvas');
  await Promise.all([
    renderFrontCard(frontCanvas, input, 2.5),
    renderBackCard(backCanvas, input, 2.5),
  ]);

  const frontData = frontCanvas.toDataURL('image/png');
  const backData = backCanvas.toDataURL('image/png');

  if (mode === 'a4-sheet') {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const startX = (210 - (dims.width * 2 + 8)) / 2;
    pdf.setFontSize(11);
    pdf.text(`KTA FORKOPAS INDONESIA — ${input.member.ktaNumber} (${input.member.fullName})`, 14, 18);
    pdf.setFontSize(8.5);
    pdf.setTextColor(100);
    pdf.text(`Ukuran cetak: ${dims.width} × ${dims.height} mm`, 14, 24);
    pdf.addImage(frontData, 'PNG', startX, 32, dims.width, dims.height);
    pdf.addImage(backData, 'PNG', startX + dims.width + 8, 32, dims.width, dims.height);
    // Thin cut marks border
    pdf.setDrawColor(180);
    pdf.setLineWidth(0.2);
    pdf.rect(startX, 32, dims.width, dims.height);
    pdf.rect(startX + dims.width + 8, 32, dims.width, dims.height);
    pdf.save(`KTA-${ktaSafe}-A4.pdf`);
    return;
  }

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [dims.width, dims.height],
  });
  pdf.addImage(frontData, 'PNG', 0, 0, dims.width, dims.height);
  pdf.addPage([dims.width, dims.height], 'landscape');
  pdf.addImage(backData, 'PNG', 0, 0, dims.width, dims.height);
  pdf.save(`KTA-${ktaSafe}-${preset.toUpperCase()}.pdf`);
}
