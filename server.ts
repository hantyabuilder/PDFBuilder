import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";
const GEMINI_MODEL = "gemini-helium";
const DEFAULT_LOCAL_URL = process.env.LOCAL_AI_URL || "http://127.0.0.1:8080";
const DEFAULT_LOCAL_MODEL = process.env.LOCAL_AI_MODEL || "local-model";

interface LocalAiConfig {
  provider: "gemini" | "local";
  localBaseUrl: string;
  localModel: string;
  localSupportsVision: boolean;
}

function parseAiConfig(body: Record<string, unknown> | undefined): LocalAiConfig {
  const cfg = (body?.aiConfig as Record<string, unknown> | undefined) || {};
  const provider = cfg.provider === "local" ? "local" : "gemini";
  const rawUrl = typeof cfg.localBaseUrl === "string" ? cfg.localBaseUrl.trim() : "";
  const localBaseUrl = sanitizeLocalUrl(rawUrl || DEFAULT_LOCAL_URL);
  const localModel =
    typeof cfg.localModel === "string" && cfg.localModel.trim()
      ? cfg.localModel.trim()
      : DEFAULT_LOCAL_MODEL;
  const localSupportsVision = Boolean(cfg.localSupportsVision);

  return { provider, localBaseUrl, localModel, localSupportsVision };
}

function sanitizeLocalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("URL server lokal harus menggunakan http:// atau https://");
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    throw new Error(`URL server lokal tidak valid: "${rawUrl}"`);
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi pada server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function extractJsonFromText(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  }
  return JSON.parse(candidate) as Record<string, unknown>;
}

async function callLocalChatCompletion(params: {
  baseUrl: string;
  model: string;
  systemInstruction: string;
  userContent:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
  expectJson?: boolean;
}): Promise<string> {
  const endpoint = `${params.baseUrl}/v1/chat/completions`;
  const messages = [
    { role: "system", content: params.systemInstruction },
    { role: "user", content: params.userContent },
  ];

  const doRequest = async (withJsonFormat: boolean) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);
    try {
      const payload: Record<string, unknown> = {
        model: params.model,
        messages,
        temperature: withJsonFormat ? 0.3 : 0.4,
        stream: false,
      };
      if (withJsonFormat) {
        payload.response_format = { type: "json_object" };
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        throw new Error(`HTTP ${response.status}: ${errText || response.statusText}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content?.trim() || "";
    } finally {
      clearTimeout(timeout);
    }
  };

  try {
    return await doRequest(Boolean(params.expectJson));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (params.expectJson && msg.includes("HTTP 400")) {
      return await doRequest(false);
    }
    if (msg.includes("ECONNREFUSED") || msg.includes("fetch failed") || msg.includes("AbortError")) {
      throw new Error(
        `Tidak dapat terhubung ke server AI lokal (${params.baseUrl}). Pastikan llama-server / Ollama berjalan dan dapat diakses oleh server.`
      );
    }
    throw err;
  }
}

function handleAiError(err: unknown, res: express.Response): void {
  const message =
    err instanceof Error ? err.message : "Terjadi kesalahan saat menghubungi server AI.";
  const statusMatch = message.match(/\b(400|401|403|404|429|500|503)\b/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : 500;

  let userMessage = message;
  if (
    message.includes("API_KEY_INVALID") ||
    message.includes("PERMISSION_DENIED") ||
    statusCode === 403
  ) {
    userMessage =
      "Kunci API Gemini tidak valid atau belum memiliki izin. Periksa pengaturan di panel Settings > Secrets.";
  } else if (message.includes("RESOURCE_EXHAUSTED") || statusCode === 429) {
    userMessage =
      "Batas kuota permintaan AI tercapai sementara. Silakan tunggu beberapa saat atau periksa kuota di Settings > Secrets.";
  } else if (message.includes("GEMINI_API_KEY belum dikonfigurasi")) {
    userMessage =
      "GEMINI_API_KEY belum tersedia di server. Tambahkan kunci di Settings > Secrets atau beralih ke mode Local AI (llama.cpp).";
  }

  res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
    error: userMessage,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      localDefaultUrl: DEFAULT_LOCAL_URL,
    });
  });

  // Check local llama.cpp / OpenAI-compatible server status and list loaded models
  app.get("/api/ai/local/status", async (req, res) => {
    try {
      const rawUrl = typeof req.query.baseUrl === "string" ? req.query.baseUrl.trim() : "";
      const baseUrl = sanitizeLocalUrl(rawUrl || DEFAULT_LOCAL_URL);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const modelsRes = await fetch(`${baseUrl}/v1/models`, { signal: controller.signal });
        if (modelsRes.ok) {
          const json = (await modelsRes.json()) as {
            data?: Array<{ id?: string }>;
            models?: Array<{ name?: string; model?: string }>;
          };
          const modelIds =
            json.data?.map((m) => m.id).filter((id): id is string => Boolean(id)) ||
            json.models?.map((m) => m.model || m.name).filter((id): id is string => Boolean(id)) ||
            [];
          res.json({ ok: true, baseUrl, models: modelIds });
          return;
        }

        const healthRes = await fetch(`${baseUrl}/health`, { signal: controller.signal });
        if (healthRes.ok) {
          res.json({ ok: true, baseUrl, models: [] });
          return;
        }

        res.status(502).json({
          ok: false,
          error: `Server di ${baseUrl} merespons status HTTP ${modelsRes.status}.`,
        });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Koneksi gagal";
      res.status(502).json({
        ok: false,
        error: `Tidak dapat menjangkau server lokal: ${msg}`,
      });
    }
  });

  // 1. Generate a complete editable PDF document structure from a natural prompt
  app.post("/api/ai/generate-document", async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
      const docType = typeof req.body?.docType === "string" ? req.body.docType.trim() : "";
      const aiConfig = parseAiConfig(req.body);

      if (!prompt) {
        res.status(400).json({ error: "Deskripsi dokumen tidak boleh kosong." });
        return;
      }

      const systemInstruction =
        "Anda adalah perancang tata letak dokumen PDF profesional (ukuran A4 portrait: lebar 595 pt, tinggi 842 pt). " +
        "Hasilkan struktur dokumen PDF dalam JSON yang rapi, terbaca jelas, dan bebas tumpang tindih. " +
        "Gunakan margin kiri/kanan minimal 44 pt (lebar konten maksimal 507 pt) dan pastikan setiap elemen memiliki koordinat y dan height yang cukup agar teks tidak terpotong atau bertumpuk. " +
        "Gunakan fontFamily 'Helvetica', 'TimesRoman', atau 'Courier'. Gunakan bahasa sesuai permintaan pengguna (default Bahasa Indonesia yang baku dan profesional).";

      const userPrompt = docType
        ? `Jenis dokumen: ${docType}\nPermintaan pengguna: ${prompt}`
        : prompt;

      if (aiConfig.provider === "local") {
        const localSystem =
          systemInstruction +
          '\n\nBalas HANYA dengan JSON valid sesuai format:\n' +
          '{"title":"Judul Dokumen","author":"Penulis","pages":[{"backgroundColor":"#FFFFFF","elements":[{"type":"text","x":44,"y":44,"width":507,"height":36,"text":"Judul","fontFamily":"Helvetica","fontSize":18,"fontWeight":"bold","color":"#0F172A","align":"left"},{"type":"line","x":44,"y":86,"width":507,"height":8,"strokeColor":"#CBD5E1","strokeWidth":1.5}]}]}';

        const rawOut = await callLocalChatCompletion({
          baseUrl: aiConfig.localBaseUrl,
          model: aiConfig.localModel,
          systemInstruction: localSystem,
          userContent: userPrompt,
          expectJson: true,
        });

        const parsed = extractJsonFromText(rawOut);
        res.json({ document: parsed });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: "Judul dokumen PDF." },
              author: { type: "string", description: "Nama penulis atau instansi." },
              pages: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    backgroundColor: {
                      type: "string",
                      description: "Hex warna latar, default #FFFFFF",
                    },
                    elements: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          type: {
                            type: "string",
                            description: "Salah satu dari: text, rect, line",
                          },
                          x: { type: "number" },
                          y: { type: "number" },
                          width: { type: "number" },
                          height: { type: "number" },
                          text: { type: "string" },
                          fontFamily: { type: "string" },
                          fontSize: { type: "number" },
                          fontWeight: { type: "string" },
                          fontStyle: { type: "string" },
                          color: { type: "string" },
                          align: { type: "string" },
                          backgroundColor: { type: "string" },
                          fillColor: { type: "string" },
                          strokeColor: { type: "string" },
                          strokeWidth: { type: "number" },
                        },
                        required: ["type", "x", "y", "width", "height"],
                      },
                    },
                  },
                  required: ["elements"],
                },
              },
            },
            required: ["title", "pages"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        throw new Error("Server AI tidak mengembalikan data dokumen.");
      }

      const parsed = JSON.parse(rawJson);
      res.json({ document: parsed });
    } catch (err) {
      handleAiError(err, res);
    }
  });

  // 2. PDF page analysis: Summarize, OCR/Extract text, Translate, or Q&A
  app.post("/api/ai/analyze-page", async (req, res) => {
    try {
      const task = typeof req.body?.task === "string" ? req.body.task : "qa";
      const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
      const pageText = typeof req.body?.pageText === "string" ? req.body.pageText.trim() : "";
      const targetLanguage =
        typeof req.body?.targetLanguage === "string" ? req.body.targetLanguage : "Inggris";
      const imageBase64 =
        typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.trim() : "";
      const aiConfig = parseAiConfig(req.body);

      if (!imageBase64 && !pageText && !question) {
        res.status(400).json({ error: "Konten halaman tidak ditemukan untuk dianalisis." });
        return;
      }

      let taskPrompt = "";
      if (task === "summarize") {
        taskPrompt =
          "Ringkas isi halaman dokumen PDF ini menjadi poin-poin penting yang padat, jelas, dan mudah dipahami.";
      } else if (task === "ocr") {
        taskPrompt =
          "Ekstrak seluruh teks yang terlihat pada halaman PDF ini secara akurat, pertahankan struktur paragraf, judul, atau daftar seperti aslinya tanpa menambahkan komentar pembuka/penutup.";
      } else if (task === "translate") {
        taskPrompt = `Terjemahkan seluruh isi teks pada halaman PDF ini ke dalam bahasa ${targetLanguage} dengan gaya bahasa yang natural dan akurat. Kembalikan hasil terjemahannya saja.`;
      } else {
        taskPrompt =
          question ||
          "Jelaskan isi utama dari halaman PDF ini dan berikan saran perbaikan jika ada.";
      }

      const contextText = pageText
        ? `${taskPrompt}\n\nIsi teks pada halaman:\n${pageText}`
        : taskPrompt;

      const sysInst =
        "Anda adalah asisten dokumen PDFBuilder. Jawab dalam Bahasa Indonesia yang jelas, rapi, dan langsung pada inti (kecuali jika pengguna meminta terjemahan ke bahasa lain).";

      if (aiConfig.provider === "local") {
        if (!aiConfig.localSupportsVision && !pageText && task !== "qa") {
          res.status(400).json({
            error:
              "Halaman PDF ini tidak memiliki lapisan teks (kemungkinan hasil scan gambar). Aktifkan opsi 'Model mendukung Vision (--mmproj)' jika model llama.cpp Anda mendukung gambar.",
          });
          return;
        }

        const dataUri = imageBase64
          ? imageBase64.startsWith("data:")
            ? imageBase64
            : `data:image/png;base64,${imageBase64}`
          : "";

        const userContent =
          aiConfig.localSupportsVision && dataUri
            ? [
                { type: "image_url" as const, image_url: { url: dataUri } },
                { type: "text" as const, text: contextText },
              ]
            : contextText;

        const resultText = await callLocalChatCompletion({
          baseUrl: aiConfig.localBaseUrl,
          model: aiConfig.localModel,
          systemInstruction: sysInst,
          userContent,
        });

        res.json({ result: resultText });
        return;
      }

      const inputBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (imageBase64) {
        const cleanBase64 = imageBase64.includes(",")
          ? imageBase64.split(",")[1]
          : imageBase64;
        inputBlocks.push({
          type: "image",
          mime_type: "image/png",
          data: cleanBase64,
        });
      }

      inputBlocks.push({ type: "text", text: contextText });

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: inputBlocks,
        system_instruction: sysInst,
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const resultText = interaction.output_text?.trim() ?? "";
      res.json({ result: resultText });
    } catch (err) {
      handleAiError(err, res);
    }
  });

  // 3. Rewrite / Polish / Expand selected text element
  app.post("/api/ai/rewrite-text", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const instruction =
        typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
      const aiConfig = parseAiConfig(req.body);

      if (!text && !instruction) {
        res.status(400).json({ error: "Teks atau instruksi penyuntingan harus diisi." });
        return;
      }

      const prompt = text
        ? `Instruksi: ${instruction || "Perbaiki tata bahasa agar lebih profesional dan rapi."}\n\nTeks asli:\n${text}`
        : instruction;

      const sysInst =
        "Anda adalah editor teks profesional untuk dokumen PDF. Berikan langsung hasil teks akhirnya saja tanpa tanda kutip pembungkus atau penjelasan tambahan.";

      if (aiConfig.provider === "local") {
        const resultText = await callLocalChatCompletion({
          baseUrl: aiConfig.localBaseUrl,
          model: aiConfig.localModel,
          systemInstruction: sysInst,
          userContent: prompt,
        });
        res.json({ result: resultText });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: prompt,
        system_instruction: sysInst,
        generation_config: { thinking_level: "minimal" },
        store: false,
      });

      res.json({ result: interaction.output_text?.trim() ?? "" });
    } catch (err) {
      handleAiError(err, res);
    }
  });

  // Mount Vite in dev or serve built assets in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PDFBuilder server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
