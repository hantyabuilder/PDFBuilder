import {
  DEFAULT_AI_CONFIG,
  type AiProviderConfig,
  type FontFamily,
  type PdfDocumentState,
  type PdfElement,
  type PdfPage,
  type TextAlign,
} from '@/src/types/pdf';
import { createId } from '@/src/utils/pdfRenderer';

interface RawAiElement {
  type?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  color?: string;
  align?: string;
  backgroundColor?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

interface RawAiDocument {
  title?: string;
  author?: string;
  pages?: Array<{
    backgroundColor?: string;
    elements?: RawAiElement[];
  }>;
}

function normalizeFontFamily(val?: string): FontFamily {
  if (val === 'TimesRoman' || val === 'Courier' || val === 'Helvetica') return val;
  return 'Helvetica';
}

function normalizeAlign(val?: string): TextAlign {
  if (val === 'center' || val === 'right' || val === 'left') return val;
  return 'left';
}

function normalizeRawDocument(raw: RawAiDocument): PdfDocumentState {
  const pageWidth = 595.28;
  const pageHeight = 841.89;

  const pages: PdfPage[] = (raw.pages && raw.pages.length > 0 ? raw.pages : [{ elements: [] }]).map(
    (p) => {
      const elements: PdfElement[] = (p.elements || []).map((el) => {
        const x = Math.max(0, Math.min(pageWidth - 20, Number(el.x) || 44));
        const y = Math.max(0, Math.min(pageHeight - 20, Number(el.y) || 44));
        const width = Math.max(20, Math.min(pageWidth - x, Number(el.width) || 507));
        const height = Math.max(8, Math.min(pageHeight - y, Number(el.height) || 36));

        if (el.type === 'line') {
          return {
            id: createId('el'),
            type: 'line',
            x,
            y,
            width,
            height: Math.max(8, Math.min(20, height)),
            opacity: 1,
            strokeColor: el.strokeColor || '#CBD5E1',
            strokeWidth: Number(el.strokeWidth) || 1.5,
          };
        }

        if (el.type === 'rect') {
          return {
            id: createId('el'),
            type: 'rect',
            x,
            y,
            width,
            height,
            opacity: 1,
            fillColor: el.fillColor || '#F8FAFC',
            strokeColor: el.strokeColor || '#E2E8F0',
            strokeWidth: Number(el.strokeWidth) ?? 1,
          };
        }

        return {
          id: createId('el'),
          type: 'text',
          x,
          y,
          width,
          height,
          opacity: 1,
          text: el.text || '',
          fontFamily: normalizeFontFamily(el.fontFamily),
          fontSize: Math.max(7, Math.min(48, Number(el.fontSize) || 11)),
          fontWeight: el.fontWeight === 'bold' ? 'bold' : 'normal',
          fontStyle: el.fontStyle === 'italic' ? 'italic' : 'normal',
          color: el.color || '#0F172A',
          align: normalizeAlign(el.align),
          backgroundColor: el.backgroundColor || 'transparent',
        };
      });

      return {
        id: createId('page'),
        width: pageWidth,
        height: pageHeight,
        rotation: 0,
        backgroundColor: p.backgroundColor || '#FFFFFF',
        sourceType: 'blank',
        elements,
      };
    }
  );

  return {
    id: createId('doc'),
    title: raw.title || 'Dokumen AI',
    author: raw.author || '',
    pages,
    updatedAt: Date.now(),
  };
}

function extractJsonObjectClient(raw: string): RawAiDocument {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  if (first !== -1 && last > first) {
    return JSON.parse(candidate.slice(first, last + 1)) as RawAiDocument;
  }
  return JSON.parse(candidate) as RawAiDocument;
}

async function callLocalDirectBrowser(params: {
  baseUrl: string;
  model: string;
  systemInstruction: string;
  userContent:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      >;
  expectJson?: boolean;
}): Promise<string> {
  const cleanUrl = params.baseUrl.replace(/\/+$/, '');
  const endpoint = `${cleanUrl}/v1/chat/completions`;
  const messages = [
    { role: 'system', content: params.systemInstruction },
    { role: 'user', content: params.userContent },
  ];

  const runFetch = async (withJson: boolean) => {
    const body: Record<string, unknown> = {
      model: params.model || 'local-model',
      messages,
      temperature: withJson ? 0.3 : 0.4,
      stream: false,
    };
    if (withJson) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errText || res.statusText}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content?.trim() || '';
  };

  try {
    return await runFetch(Boolean(params.expectJson));
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (params.expectJson && msg.includes('HTTP 400')) {
      return await runFetch(false);
    }
    throw new Error(
      `Gagal terhubung langsung ke ${cleanUrl}. Pastikan llama-server berjalan dan mengizinkan CORS (--cors-allow-origin "*").`
    );
  }
}

export async function checkLocalAiStatus(
  baseUrl: string,
  directBrowser: boolean
): Promise<{ ok: boolean; models: string[]; error?: string }> {
  const cleanUrl = (baseUrl || DEFAULT_AI_CONFIG.localBaseUrl).trim().replace(/\/+$/, '');
  if (directBrowser) {
    try {
      const res = await fetch(`${cleanUrl}/v1/models`);
      if (!res.ok) {
        return { ok: false, models: [], error: `Server lokal merespons HTTP ${res.status}.` };
      }
      const data = (await res.json()) as {
        data?: Array<{ id?: string }>;
        models?: Array<{ name?: string; model?: string }>;
      };
      const models =
        data.data?.map((m) => m.id).filter((id): id is string => Boolean(id)) ||
        data.models?.map((m) => m.model || m.name).filter((id): id is string => Boolean(id)) ||
        [];
      return { ok: true, models };
    } catch {
      return {
        ok: false,
        models: [],
        error: `Tidak dapat menjangkau ${cleanUrl} dari browser. Periksa server atau izin CORS.`,
      };
    }
  }

  const res = await fetch(`/api/ai/local/status?baseUrl=${encodeURIComponent(cleanUrl)}`);
  const data = (await res.json()) as { ok?: boolean; models?: string[]; error?: string };
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      models: [],
      error: data.error || 'Server lokal tidak merespons.',
    };
  }
  return { ok: true, models: data.models || [] };
}

export function collectPageText(page: PdfPage): string {
  const overlayText = page.elements
    .filter((el) => el.type === 'text' && el.text)
    .map((el) => el.text!.trim())
    .filter(Boolean)
    .join('\n\n');

  const baseText = (page.extractedText || '').trim();
  if (baseText && overlayText) {
    return `${baseText}\n\n${overlayText}`;
  }
  return baseText || overlayText;
}

export async function generatePdfDocumentWithAi(
  prompt: string,
  aiConfig: AiProviderConfig = DEFAULT_AI_CONFIG,
  docType?: string
): Promise<PdfDocumentState> {
  if (aiConfig.provider === 'local' && aiConfig.localDirectBrowser) {
    const sys =
      'Anda adalah perancang tata letak dokumen PDF profesional (ukuran A4 portrait: lebar 595 pt, tinggi 842 pt). ' +
      'Hasilkan struktur dokumen PDF dalam JSON yang rapi, margin 44 pt, lebar konten maksimal 507 pt, bebas tumpang tindih. ' +
      'Balas HANYA dengan JSON valid sesuai format: ' +
      '{"title":"Judul","author":"Penulis","pages":[{"backgroundColor":"#FFFFFF","elements":[{"type":"text","x":44,"y":44,"width":507,"height":36,"text":"Judul","fontFamily":"Helvetica","fontSize":18,"fontWeight":"bold","color":"#0F172A","align":"left"}]}]}';

    const rawText = await callLocalDirectBrowser({
      baseUrl: aiConfig.localBaseUrl,
      model: aiConfig.localModel,
      systemInstruction: sys,
      userContent: docType ? `Jenis dokumen: ${docType}\n${prompt}` : prompt,
      expectJson: true,
    });
    const parsed = extractJsonObjectClient(rawText);
    return normalizeRawDocument(parsed);
  }

  const res = await fetch('/api/ai/generate-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, docType, aiConfig }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat dokumen dengan AI.');
  }

  return normalizeRawDocument((data.document || {}) as RawAiDocument);
}

export async function analyzePdfPageWithAi(params: {
  task: 'summarize' | 'ocr' | 'translate' | 'qa';
  question?: string;
  pageText?: string;
  targetLanguage?: string;
  imageBase64?: string;
  aiConfig?: AiProviderConfig;
}): Promise<string> {
  const aiConfig = params.aiConfig || DEFAULT_AI_CONFIG;

  if (aiConfig.provider === 'local' && aiConfig.localDirectBrowser) {
    let taskPrompt = '';
    if (params.task === 'summarize') {
      taskPrompt =
        'Ringkas isi halaman dokumen PDF ini menjadi poin-poin penting yang padat, jelas, dan mudah dipahami.';
    } else if (params.task === 'ocr') {
      taskPrompt =
        'Ekstrak seluruh teks yang terlihat pada halaman PDF ini secara akurat tanpa komentar tambahan.';
    } else if (params.task === 'translate') {
      taskPrompt = `Terjemahkan seluruh isi teks pada halaman PDF ini ke dalam bahasa ${
        params.targetLanguage || 'Inggris'
      }. Kembalikan hasil terjemahannya saja.`;
    } else {
      taskPrompt =
        params.question || 'Jelaskan isi utama dari halaman PDF ini dan berikan saran jika ada.';
    }

    const contextText = params.pageText
      ? `${taskPrompt}\n\nIsi teks pada halaman:\n${params.pageText}`
      : taskPrompt;

    if (!aiConfig.localSupportsVision && !params.pageText && params.task !== 'qa') {
      throw new Error(
        "Halaman PDF ini tidak memiliki lapisan teks. Aktifkan 'Model mendukung Vision (--mmproj)' jika model lokal Anda mendukung gambar."
      );
    }

    const userContent =
      aiConfig.localSupportsVision && params.imageBase64
        ? [
            { type: 'image_url' as const, image_url: { url: params.imageBase64 } },
            { type: 'text' as const, text: contextText },
          ]
        : contextText;

    return await callLocalDirectBrowser({
      baseUrl: aiConfig.localBaseUrl,
      model: aiConfig.localModel,
      systemInstruction:
        'Anda adalah asisten dokumen PDFBuilder. Jawab dengan jelas, rapi, dan langsung pada inti.',
      userContent,
    });
  }

  const res = await fetch('/api/ai/analyze-page', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menganalisis halaman PDF.');
  }
  return data.result || '';
}

export async function rewriteTextWithAi(params: {
  text: string;
  instruction: string;
  aiConfig?: AiProviderConfig;
}): Promise<string> {
  const aiConfig = params.aiConfig || DEFAULT_AI_CONFIG;

  if (aiConfig.provider === 'local' && aiConfig.localDirectBrowser) {
    const prompt = params.text
      ? `Instruksi: ${params.instruction}\n\nTeks asli:\n${params.text}`
      : params.instruction;

    return await callLocalDirectBrowser({
      baseUrl: aiConfig.localBaseUrl,
      model: aiConfig.localModel,
      systemInstruction:
        'Anda adalah editor teks profesional untuk dokumen PDF. Berikan langsung hasil teks akhirnya saja tanpa penjelasan tambahan.',
      userContent: prompt,
    });
  }

  const res = await fetch('/api/ai/rewrite-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memproses penyuntingan teks.');
  }
  return data.result || '';
}

export async function capturePageSnapshotBase64(page: PdfPage): Promise<string> {
  const scale = 1.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(page.width * scale);
  canvas.height = Math.round(page.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = page.sourceType === 'blank' ? page.backgroundColor : '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (page.renderedImageUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = page.renderedImageUrl!;
    });
  }

  for (const el of page.elements) {
    const x = el.x * scale;
    const y = el.y * scale;
    const w = el.width * scale;
    const h = el.height * scale;

    ctx.save();
    ctx.globalAlpha = el.opacity ?? 1;

    if (el.type === 'whiteout' || el.type === 'highlight' || el.type === 'rect') {
      if (el.fillColor && el.fillColor !== 'transparent') {
        ctx.fillStyle = el.fillColor;
        ctx.fillRect(x, y, w, h);
      }
      if (el.strokeColor && el.strokeColor !== 'transparent' && (el.strokeWidth ?? 0) > 0) {
        ctx.strokeStyle = el.strokeColor;
        ctx.lineWidth = (el.strokeWidth || 1) * scale;
        ctx.strokeRect(x, y, w, h);
      }
    } else if (el.type === 'text' && el.text) {
      if (el.backgroundColor && el.backgroundColor !== 'transparent') {
        ctx.fillStyle = el.backgroundColor;
        ctx.fillRect(x, y, w, h);
      }
      const fontSize = (el.fontSize || 12) * scale;
      ctx.fillStyle = el.color || '#0F172A';
      ctx.font = `${el.fontWeight === 'bold' ? 'bold ' : ''}${fontSize}px sans-serif`;
      const lines = el.text.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, x + 4 * scale, y + fontSize + idx * fontSize * 1.35, w - 8 * scale);
      });
    }

    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
