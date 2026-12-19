import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFFont,
  type PDFPage,
  type RGB,
} from 'pdf-lib';
import type { FontFamily, PdfDocumentState, PdfElement } from '@/src/types/pdf';

export interface ExportOptions {
  filename: string;
  includePageNumbers: boolean;
  watermarkText?: string;
}

function hexToRgb(hex?: string): RGB {
  if (!hex || hex === 'transparent') {
    return rgb(0, 0, 0);
  }
  const clean = hex.replace('#', '');
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(normalized, 16);
  if (Number.isNaN(num)) {
    return rgb(0, 0, 0);
  }
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

async function resolveFont(
  pdfDoc: PDFDocument,
  cache: Map<string, PDFFont>,
  family: FontFamily = 'Helvetica',
  weight: 'normal' | 'bold' = 'normal',
  style: 'normal' | 'italic' = 'normal'
): Promise<PDFFont> {
  const key = `${family}_${weight}_${style}`;
  const existing = cache.get(key);
  if (existing) return existing;

  let fontName = StandardFonts.Helvetica;
  if (family === 'Helvetica') {
    if (weight === 'bold' && style === 'italic') fontName = StandardFonts.HelveticaBoldOblique;
    else if (weight === 'bold') fontName = StandardFonts.HelveticaBold;
    else if (style === 'italic') fontName = StandardFonts.HelveticaOblique;
    else fontName = StandardFonts.Helvetica;
  } else if (family === 'TimesRoman') {
    if (weight === 'bold' && style === 'italic') fontName = StandardFonts.TimesRomanBoldItalic;
    else if (weight === 'bold') fontName = StandardFonts.TimesRomanBold;
    else if (style === 'italic') fontName = StandardFonts.TimesRomanItalic;
    else fontName = StandardFonts.TimesRoman;
  } else if (family === 'Courier') {
    if (weight === 'bold' && style === 'italic') fontName = StandardFonts.CourierBoldOblique;
    else if (weight === 'bold') fontName = StandardFonts.CourierBold;
    else if (style === 'italic') fontName = StandardFonts.CourierOblique;
    else fontName = StandardFonts.Courier;
  }

  const embedded = await pdfDoc.embedFont(fontName);
  cache.set(key, embedded);
  return embedded;
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const result: string[] = [];
  const safeMaxWidth = Math.max(10, maxWidth);

  for (const para of paragraphs) {
    if (para === '') {
      result.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      let width = 0;
      try {
        width = font.widthOfTextAtSize(candidate, fontSize);
      } catch {
        width = candidate.length * fontSize * 0.52;
      }

      if (width <= safeMaxWidth || !currentLine) {
        currentLine = candidate;
      } else {
        result.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }
  return result;
}

async function dataUrlToPngBytes(dataUrl: string): Promise<Uint8Array> {
  // Convert any image dataUrl (including webp/svg/png/jpg) to clean PNG bytes if needed
  if (dataUrl.startsWith('data:image/png;base64,')) {
    const base64 = dataUrl.split(',')[1];
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 400;
      canvas.height = img.naturalHeight || 200;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal memproses gambar'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Gagal konversi gambar ke PNG'));
          return;
        }
        blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Gambar tidak dapat dimuat saat ekspor'));
    img.src = dataUrl;
  });
}

function sanitizeWinAnsi(text: string): string {
  // Standard PDF fonts (WinAnsi) don't support some Unicode symbols; replace common ones gracefully
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2022/g, '*')
    .replace(/[^\x00-\xFF]/g, '?');
}

async function drawElementOnPage(
  pdfDoc: PDFDocument,
  page: PDFPage,
  pageHeight: number,
  el: PdfElement,
  fontCache: Map<string, PDFFont>,
  imageCache: Map<string, Awaited<ReturnType<PDFDocument['embedPng']>>>
): Promise<void> {
  const opacity = el.opacity ?? 1;
  const pdfX = el.x;
  const pdfY = pageHeight - el.y - el.height;

  if (el.type === 'whiteout') {
    page.drawRectangle({
      x: pdfX,
      y: pdfY,
      width: el.width,
      height: el.height,
      color: hexToRgb(el.fillColor || '#FFFFFF'),
      opacity,
    });
    return;
  }

  if (el.type === 'highlight') {
    page.drawRectangle({
      x: pdfX,
      y: pdfY,
      width: el.width,
      height: el.height,
      color: hexToRgb(el.fillColor || '#FDE047'),
      opacity: el.opacity ?? 0.38,
    });
    return;
  }

  if (el.type === 'rect') {
    const hasFill = el.fillColor && el.fillColor !== 'transparent';
    const hasStroke = el.strokeColor && el.strokeColor !== 'transparent' && (el.strokeWidth ?? 0) > 0;
    page.drawRectangle({
      x: pdfX,
      y: pdfY,
      width: el.width,
      height: el.height,
      color: hasFill ? hexToRgb(el.fillColor) : undefined,
      borderColor: hasStroke ? hexToRgb(el.strokeColor) : undefined,
      borderWidth: hasStroke ? el.strokeWidth : 0,
      opacity,
      borderOpacity: opacity,
    });
    return;
  }

  if (el.type === 'circle') {
    const hasFill = el.fillColor && el.fillColor !== 'transparent';
    const hasStroke = el.strokeColor && el.strokeColor !== 'transparent' && (el.strokeWidth ?? 0) > 0;
    page.drawEllipse({
      x: pdfX + el.width / 2,
      y: pdfY + el.height / 2,
      xScale: el.width / 2,
      yScale: el.height / 2,
      color: hasFill ? hexToRgb(el.fillColor) : undefined,
      borderColor: hasStroke ? hexToRgb(el.strokeColor) : undefined,
      borderWidth: hasStroke ? el.strokeWidth : 0,
      opacity,
      borderOpacity: opacity,
    });
    return;
  }

  if (el.type === 'line') {
    const centerY = pageHeight - (el.y + el.height / 2);
    page.drawLine({
      start: { x: el.x, y: centerY },
      end: { x: el.x + el.width, y: centerY },
      thickness: el.strokeWidth || 2,
      color: hexToRgb(el.strokeColor || '#0F172A'),
      opacity,
    });
    return;
  }

  if ((el.type === 'image' || el.type === 'signature') && el.dataUrl) {
    let embeddedImg = imageCache.get(el.dataUrl);
    if (!embeddedImg) {
      const pngBytes = await dataUrlToPngBytes(el.dataUrl);
      embeddedImg = await pdfDoc.embedPng(pngBytes);
      imageCache.set(el.dataUrl, embeddedImg);
    }
    page.drawImage(embeddedImg, {
      x: pdfX,
      y: pdfY,
      width: el.width,
      height: el.height,
      opacity,
    });
    return;
  }

  if (el.type === 'text') {
    if (el.backgroundColor && el.backgroundColor !== 'transparent') {
      page.drawRectangle({
        x: pdfX,
        y: pdfY,
        width: el.width,
        height: el.height,
        color: hexToRgb(el.backgroundColor),
        opacity,
      });
    }

    const rawText = el.text ?? '';
    if (!rawText.trim()) return;

    const fontSize = el.fontSize || 12;
    const lineHeight = fontSize * 1.35;
    const padX = 4;
    const padY = 4;
    const font = await resolveFont(
      pdfDoc,
      fontCache,
      el.fontFamily || 'Helvetica',
      el.fontWeight || 'normal',
      el.fontStyle || 'normal'
    );

    const safeText = sanitizeWinAnsi(rawText);
    const lines = wrapTextLines(safeText, font, fontSize, el.width - padX * 2);
    const textColor = hexToRgb(el.color || '#0F172A');

    lines.forEach((line, idx) => {
      const baselineY = pageHeight - el.y - padY - fontSize * 0.88 - idx * lineHeight;
      if (baselineY < pdfY - fontSize * 0.25) return;

      let textX = el.x + padX;
      if (el.align === 'center' || el.align === 'right') {
        let lineWidth = 0;
        try {
          lineWidth = font.widthOfTextAtSize(line, fontSize);
        } catch {
          lineWidth = line.length * fontSize * 0.5;
        }
        if (el.align === 'center') {
          textX = el.x + (el.width - lineWidth) / 2;
        } else {
          textX = el.x + el.width - padX - lineWidth;
        }
      }

      page.drawText(line, {
        x: textX,
        y: baselineY,
        size: fontSize,
        font,
        color: textColor,
        opacity,
      });
    });
  }
}

export async function exportDocumentToPdfBytes(
  docState: PdfDocumentState,
  sourceRegistry: Map<string, Uint8Array>,
  options: ExportOptions
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  outDoc.setTitle(docState.title || 'Dokumen PDFBuilder');
  if (docState.author) {
    outDoc.setAuthor(docState.author);
  }
  outDoc.setCreator('PDFBuilder');
  outDoc.setProducer('PDFBuilder');

  const loadedSourceCache = new Map<string, PDFDocument>();
  const fontCache = new Map<string, PDFFont>();
  const imageCache = new Map<string, Awaited<ReturnType<PDFDocument['embedPng']>>>();

  const totalPages = docState.pages.length;

  for (let i = 0; i < totalPages; i++) {
    const pageModel = docState.pages[i];
    let targetPage: PDFPage;

    if (
      pageModel.sourceType === 'imported' &&
      pageModel.sourcePdfId &&
      pageModel.sourcePageIndex !== undefined
    ) {
      const rawBytes = sourceRegistry.get(pageModel.sourcePdfId);
      if (!rawBytes) {
        targetPage = outDoc.addPage([pageModel.width, pageModel.height]);
      } else {
        let srcDoc = loadedSourceCache.get(pageModel.sourcePdfId);
        if (!srcDoc) {
          srcDoc = await PDFDocument.load(rawBytes.slice());
          loadedSourceCache.set(pageModel.sourcePdfId, srcDoc);
        }

        const srcPage = srcDoc.getPage(pageModel.sourcePageIndex);
        const totalRot = ((pageModel.intrinsicRotation || 0) + pageModel.rotation) % 360;

        if (totalRot === 0) {
          const [copied] = await outDoc.copyPages(srcDoc, [pageModel.sourcePageIndex]);
          targetPage = outDoc.addPage(copied);
        } else {
          // Embed onto a fresh page with normalized 0-degree rotation so overlays match 1:1
          const embedded = await outDoc.embedPage(srcPage);
          targetPage = outDoc.addPage([pageModel.width, pageModel.height]);

          const srcSize = srcPage.getSize();
          let drawX = 0;
          let drawY = 0;
          if (totalRot === 90) {
            drawX = 0;
            drawY = pageModel.height;
          } else if (totalRot === 180) {
            drawX = pageModel.width;
            drawY = pageModel.height;
          } else if (totalRot === 270) {
            drawX = pageModel.width;
            drawY = 0;
          }

          targetPage.drawPage(embedded, {
            x: drawX,
            y: drawY,
            width: srcSize.width,
            height: srcSize.height,
            rotate: degrees(-totalRot),
          });
        }
      }
    } else {
      targetPage = outDoc.addPage([pageModel.width, pageModel.height]);
      if (pageModel.backgroundColor && pageModel.backgroundColor.toUpperCase() !== '#FFFFFF') {
        targetPage.drawRectangle({
          x: 0,
          y: 0,
          width: pageModel.width,
          height: pageModel.height,
          color: hexToRgb(pageModel.backgroundColor),
        });
      }
    }

    const { width: actualW, height: actualH } = targetPage.getSize();

    for (const el of pageModel.elements) {
      await drawElementOnPage(outDoc, targetPage, actualH, el, fontCache, imageCache);
    }

    if (options.watermarkText && options.watermarkText.trim()) {
      const wmFont = await resolveFont(outDoc, fontCache, 'Helvetica', 'bold', 'normal');
      const wmText = sanitizeWinAnsi(options.watermarkText.trim());
      const wmSize = Math.min(48, Math.max(24, actualW / 12));
      const wmWidth = wmFont.widthOfTextAtSize(wmText, wmSize);
      targetPage.drawText(wmText, {
        x: (actualW - wmWidth * 0.7) / 2,
        y: actualH / 2 - wmSize / 2,
        size: wmSize,
        font: wmFont,
        color: rgb(0.55, 0.58, 0.65),
        opacity: 0.16,
        rotate: degrees(35),
      });
    }

    if (options.includePageNumbers) {
      const numFont = await resolveFont(outDoc, fontCache, 'Helvetica', 'normal', 'normal');
      const label = `Halaman ${i + 1} dari ${totalPages}`;
      const size = 9;
      const textWidth = numFont.widthOfTextAtSize(label, size);
      targetPage.drawText(label, {
        x: (actualW - textWidth) / 2,
        y: 18,
        size,
        font: numFont,
        color: rgb(0.39, 0.45, 0.55),
      });
    }
  }

  return await outDoc.save();
}

export async function mergePdfFiles(
  items: Array<{
    bytes: Uint8Array;
    pageRange: string;
  }>
): Promise<Uint8Array> {
  const merged = await PDFDocument.create();

  for (const item of items) {
    const src = await PDFDocument.load(item.bytes.slice());
    const total = src.getPageCount();
    const indices = parsePageRange(item.pageRange, total);
    if (indices.length === 0) continue;
    const copied = await merged.copyPages(src, indices);
    for (const p of copied) {
      merged.addPage(p);
    }
  }

  return await merged.save();
}

export function parsePageRange(rangeStr: string, totalPages: number): number[] {
  const trimmed = rangeStr.trim().toLowerCase();
  if (!trimmed || trimmed === 'all' || trimmed === 'semua') {
    return Array.from({ length: totalPages }, (_, i) => i);
  }

  const result: number[] = [];
  const seen = new Set<number>();
  const parts = trimmed.split(',');

  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    if (p.includes('-')) {
      const [startStr, endStr] = p.split('-');
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        const low = Math.max(1, Math.min(start, end));
        const high = Math.min(totalPages, Math.max(start, end));
        for (let num = low; num <= high; num++) {
          if (!seen.has(num - 1)) {
            seen.add(num - 1);
            result.push(num - 1);
          }
        }
      }
    } else {
      const single = parseInt(p, 10);
      if (!Number.isNaN(single) && single >= 1 && single <= totalPages) {
        if (!seen.has(single - 1)) {
          seen.add(single - 1);
          result.push(single - 1);
        }
      }
    }
  }

  return result;
}
