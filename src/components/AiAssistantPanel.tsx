import React, { useState } from 'react';
import {
  Check,
  Copy,
  FilePlus2,
  FileText,
  Languages,
  Loader2,
  ScanText,
  Send,
  Settings2,
  Wand2,
  X,
} from 'lucide-react';
import type { AiProviderConfig, PdfDocumentState, PdfElement, PdfPage } from '@/src/types/pdf';
import {
  analyzePdfPageWithAi,
  capturePageSnapshotBase64,
  checkLocalAiStatus,
  collectPageText,
  generatePdfDocumentWithAi,
  rewriteTextWithAi,
} from '@/src/utils/aiClient';

export type AiPanelTab = 'analyze' | 'generate' | 'rewrite';

interface AiAssistantPanelProps {
  isOpen: boolean;
  initialTab?: AiPanelTab;
  aiConfig: AiProviderConfig;
  onUpdateAiConfig: (patch: Partial<AiProviderConfig>) => void;
  activePage: PdfPage;
  activePageIndex: number;
  selectedElement: PdfElement | null;
  onClose: () => void;
  onLoadGeneratedDocument: (doc: PdfDocumentState) => void;
  onInsertTextToPage: (text: string) => void;
  onCreatePageWithText: (text: string) => void;
  onReplaceSelectedText: (newText: string) => void;
}

const GENERATE_PRESETS = [
  {
    label: 'Surat Perjanjian Sewa',
    prompt:
      'Buatkan surat perjanjian sewa menyewa ruko komersial selama 1 tahun antara Pihak Pertama (Budi Santoso) dan Pihak Kedua (Andi Wijaya) dengan nilai sewa Rp 45.000.000, lengkap dengan pasal hak & kewajiban dan kolom tanda tangan.',
  },
  {
    label: 'Invoice Jasa Web',
    prompt:
      'Buatkan invoice penagihan profesional dari Studio Digital Nusantara untuk jasa pengembangan website perusahaan, terdiri dari 3 item layanan, PPN 11%, total Rp 24.420.000, dan info rekening pembayaran.',
  },
  {
    label: 'Laporan Proyek Ringkas',
    prompt:
      'Buatkan laporan ringkas progres proyek digitalisasi arsip Q1 dengan ringkasan eksekutif, 3 pencapaian utama, kendala, dan rencana tindak lanjut bulan depan.',
  },
  {
    label: 'CV Software Engineer',
    prompt:
      'Buatkan CV profesional 1 halaman untuk Full-Stack Software Engineer berpengalaman 4 tahun di React, Node.js, dan PostgreSQL lengkap dengan pengalaman kerja, pendidikan, dan keahlian.',
  },
];

const LOCAL_ENDPOINT_PRESETS = [
  { label: 'llama.cpp', url: 'http://127.0.0.1:8080' },
  { label: 'Ollama', url: 'http://127.0.0.1:11434' },
  { label: 'LM Studio', url: 'http://127.0.0.1:1234' },
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  isOpen,
  initialTab = 'analyze',
  aiConfig,
  onUpdateAiConfig,
  activePage,
  activePageIndex,
  selectedElement,
  onClose,
  onLoadGeneratedDocument,
  onInsertTextToPage,
  onCreatePageWithText,
  onReplaceSelectedText,
}) => {
  const [tab, setTab] = useState<AiPanelTab>(initialTab);
  const [showLocalSettings, setShowLocalSettings] = useState(aiConfig.provider === 'local');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Local server status check
  const [isCheckingLocal, setIsCheckingLocal] = useState(false);
  const [localStatusMsg, setLocalStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);

  // Analyze state
  const [question, setQuestion] = useState('');
  const [targetLang, setTargetLang] = useState('Inggris');
  const [analysisOutput, setAnalysisOutput] = useState('');
  const [copied, setCopied] = useState(false);

  // Generate document state
  const [docPrompt, setDocPrompt] = useState('');

  // Rewrite state
  const [rewriteInstruction, setRewriteInstruction] = useState('');
  const [rewriteOutput, setRewriteOutput] = useState('');

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  if (!isOpen) return null;

  const pageText = collectPageText(activePage);

  const handleCheckLocalConnection = async () => {
    setIsCheckingLocal(true);
    setLocalStatusMsg(null);
    const result = await checkLocalAiStatus(aiConfig.localBaseUrl, aiConfig.localDirectBrowser);
    setIsCheckingLocal(false);
    if (result.ok) {
      setDiscoveredModels(result.models);
      if (result.models.length > 0 && (!aiConfig.localModel || aiConfig.localModel === 'local-model')) {
        onUpdateAiConfig({ localModel: result.models[0] });
      }
      setLocalStatusMsg({
        ok: true,
        text:
          result.models.length > 0
            ? `Terhubung (${result.models.length} model ditemukan)`
            : 'Terhubung ke server AI lokal.',
      });
    } else {
      setLocalStatusMsg({
        ok: false,
        text: result.error || 'Gagal terhubung ke server AI lokal.',
      });
    }
  };

  const runAnalyzeTask = async (
    task: 'summarize' | 'ocr' | 'translate' | 'qa',
    customQ?: string
  ) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const shouldCaptureImage =
        aiConfig.provider === 'gemini' || (aiConfig.provider === 'local' && aiConfig.localSupportsVision);
      const imageBase64 = shouldCaptureImage ? await capturePageSnapshotBase64(activePage) : '';

      const result = await analyzePdfPageWithAi({
        task,
        question: customQ ?? question,
        pageText,
        targetLanguage: targetLang,
        imageBase64,
        aiConfig,
      });
      setAnalysisOutput(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses permintaan AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const runGenerateDocument = async (promptToUse: string) => {
    if (!promptToUse.trim()) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const doc = await generatePdfDocumentWithAi(promptToUse.trim(), aiConfig);
      onLoadGeneratedDocument(doc);
      setDocPrompt('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat dokumen PDF dengan AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const runRewrite = async (instruction: string) => {
    const sourceText =
      selectedElement?.type === 'text' ? selectedElement.text || '' : pageText;
    if (!sourceText.trim() && !instruction.trim()) {
      setErrorMsg('Pilih kotak teks terlebih dahulu atau pastikan halaman berisi teks.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await rewriteTextWithAi({
        text: sourceText,
        instruction,
        aiConfig,
      });
      setRewriteOutput(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyunting teks.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (txt: string) => {
    navigator.clipboard?.writeText(txt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <aside className="w-80 lg:w-96 bg-white border-l border-slate-200 flex flex-col shrink-0 h-full overflow-hidden z-20">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-red-600" />
          <h2 className="text-xs font-semibold text-slate-900">Asisten AI Dokumen</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-slate-500 hover:bg-slate-100 cursor-pointer"
          title="Tutup Panel AI"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* AI Provider Switcher (Gemini Cloud vs Local llama.cpp) */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/80 rounded-lg flex-1">
            <button
              type="button"
              onClick={() => {
                onUpdateAiConfig({ provider: 'gemini' });
                setShowLocalSettings(false);
                setErrorMsg(null);
              }}
              className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                aiConfig.provider === 'gemini'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gemini AI
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateAiConfig({ provider: 'local' });
                setShowLocalSettings(true);
                setErrorMsg(null);
              }}
              className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                aiConfig.provider === 'local'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lokal (llama.cpp)
            </button>
          </div>

          {aiConfig.provider === 'local' && (
            <button
              type="button"
              onClick={() => setShowLocalSettings((v) => !v)}
              title="Pengaturan Server Lokal"
              className={`p-1.5 rounded-md border cursor-pointer ${
                showLocalSettings
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {aiConfig.provider === 'local' && showLocalSettings && (
          <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Endpoint Server Lokal</span>
              <div className="flex items-center gap-1">
                {LOCAL_ENDPOINT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => onUpdateAiConfig({ localBaseUrl: p.url })}
                    className={`px-1.5 py-0.5 text-[11px] rounded border cursor-pointer ${
                      aiConfig.localBaseUrl === p.url
                        ? 'border-red-600 text-red-700 bg-red-50'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="url"
              value={aiConfig.localBaseUrl}
              onChange={(e) => onUpdateAiConfig({ localBaseUrl: e.target.value })}
              placeholder="http://127.0.0.1:8080"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
            />

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-600">Nama Model</label>
              {discoveredModels.length > 0 ? (
                <select
                  value={aiConfig.localModel}
                  onChange={(e) => onUpdateAiConfig({ localModel: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
                >
                  {discoveredModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={aiConfig.localModel}
                  onChange={(e) => onUpdateAiConfig({ localModel: e.target.value })}
                  placeholder="local-model / qwen2.5-7b-instruct"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
                />
              )}
            </div>

            <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={aiConfig.localSupportsVision}
                onChange={(e) => onUpdateAiConfig({ localSupportsVision: e.target.checked })}
                className="w-3.5 h-3.5 accent-red-600 rounded"
              />
              <span>Model mendukung Vision / gambar (--mmproj)</span>
            </label>

            <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={aiConfig.localDirectBrowser}
                onChange={(e) => onUpdateAiConfig({ localDirectBrowser: e.target.checked })}
                className="w-3.5 h-3.5 accent-red-600 rounded"
              />
              <span>Akses langsung dari browser (untuk localhost lokal + CORS)</span>
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={isCheckingLocal}
                onClick={handleCheckLocalConnection}
                className="px-2.5 py-1.5 text-[11px] font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
              >
                {isCheckingLocal ? 'Memeriksa...' : 'Cek Koneksi & Model'}
              </button>
              {localStatusMsg && (
                <span
                  className={`text-[11px] truncate ${
                    localStatusMsg.ok ? 'text-emerald-700' : 'text-red-600'
                  }`}
                  title={localStatusMsg.text}
                >
                  {localStatusMsg.text}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="px-4 py-2 border-b border-slate-200 bg-white">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('analyze');
              setErrorMsg(null);
            }}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'analyze' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Analisis PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('generate');
              setErrorMsg(null);
            }}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'generate' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Buat PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('rewrite');
              setErrorMsg(null);
            }}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'rewrite' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Olahan Teks
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: ANALYZE / OCR / SUMMARIZE / TRANSLATE ACTIVE PAGE */}
        {tab === 'analyze' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Analisis <strong className="text-slate-900">Halaman {activePageIndex + 1}</strong> menggunakan{' '}
              <span className="font-medium text-slate-800">
                {aiConfig.provider === 'local'
                  ? `AI Lokal (${aiConfig.localModel || 'llama.cpp'})`
                  : 'Gemini AI'}
              </span>
              .
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runAnalyzeTask('summarize')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Ringkas Halaman</span>
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runAnalyzeTask('ocr')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <ScanText className="w-3.5 h-3.5" />
                <span>Ekstrak Teks</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-red-500"
              >
                <option value="Inggris">Terjemahkan ke Inggris</option>
                <option value="Indonesia">Terjemahkan ke Indonesia</option>
                <option value="Jepang">Terjemahkan ke Jepang</option>
                <option value="Arab">Terjemahkan ke Arab</option>
              </select>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runAnalyzeTask('translate')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-100 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>Terjemah</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!question.trim()) return;
                runAnalyzeTask('qa', question);
              }}
              className="space-y-2"
            >
              <label className="block text-xs font-medium text-slate-700">
                Tanya AI tentang Halaman Ini
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Contoh: Apa poin kewajiban utama di halaman ini?"
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-red-500 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={isLoading || !question.trim()}
                  className="px-3 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white rounded-lg cursor-pointer"
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </form>

            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-600 py-3">
                <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
                <span>Memproses permintaan AI...</span>
              </div>
            )}

            {analysisOutput && !isLoading && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Hasil AI</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(analysisOutput)}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                  {analysisOutput}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onInsertTextToPage(analysisOutput)}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Sisipkan ke Halaman</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreatePageWithText(analysisOutput)}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Jadi Halaman Baru</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: GENERATE FULL EDITABLE PDF FROM PROMPT */}
        {tab === 'generate' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Jelaskan dokumen yang ingin dibuat.{' '}
              <span className="font-medium text-slate-800">
                {aiConfig.provider === 'local' ? 'Server AI lokal' : 'Gemini AI'}
              </span>{' '}
              akan menyusun tata letak PDF lengkap yang bisa langsung diedit.
            </p>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Deskripsi Dokumen
              </label>
              <textarea
                rows={4}
                value={docPrompt}
                onChange={(e) => setDocPrompt(e.target.value)}
                placeholder="Contoh: Buatkan surat penawaran kerja sama pengadaan perangkat IT untuk PT Maju Jaya dengan daftar harga 3 item..."
                className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-red-500 focus:bg-white"
              />
              <button
                type="button"
                disabled={isLoading || !docPrompt.trim()}
                onClick={() => runGenerateDocument(docPrompt)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                <span>{isLoading ? 'Menyusun Dokumen PDF...' : 'Buat Dokumen PDF dengan AI'}</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <p className="text-xs font-medium text-slate-600">Contoh Cepat</p>
              <div className="space-y-1.5">
                {GENERATE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setDocPrompt(preset.prompt)}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: REWRITE / POLISH SELECTED TEXT */}
        {tab === 'rewrite' && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <p className="text-[11px] font-medium text-slate-500">
                {selectedElement?.type === 'text'
                  ? 'Teks Elemen Terpilih'
                  : 'Seluruh Teks pada Halaman (Pilih kotak teks untuk olah spesifik)'}
              </p>
              <p className="text-xs text-slate-800 line-clamp-4 whitespace-pre-wrap">
                {(selectedElement?.type === 'text' ? selectedElement.text : pageText) ||
                  'Belum ada teks pada elemen atau halaman ini.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() =>
                  runRewrite('Perbaiki ejaan, tanda baca, dan tata bahasa agar rapi dan profesional.')
                }
                className="px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Perbaiki Ejaan
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runRewrite('Ubah menjadi gaya bahasa resmi dan formal.')}
                className="px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Buat Lebih Formal
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runRewrite('Padatkan teks ini agar lebih ringkas tanpa mengurangi inti.')}
                className="px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Persingkat Teks
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runRewrite('Terjemahkan teks ini ke bahasa Inggris profesional.')}
                className="px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Inggris Profesional
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rewriteInstruction.trim()) return;
                runRewrite(rewriteInstruction);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={rewriteInstruction}
                onChange={(e) => setRewriteInstruction(e.target.value)}
                placeholder="Instruksi khusus (mis. tambahkan paragraf penutup)..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-red-500"
              />
              <button
                type="submit"
                disabled={isLoading || !rewriteInstruction.trim()}
                className="px-3 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white rounded-lg cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </form>

            {rewriteOutput && !isLoading && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <span className="text-xs font-semibold text-slate-800">Hasil Suntingan AI</span>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-52 overflow-y-auto">
                  {rewriteOutput}
                </div>
                {selectedElement?.type === 'text' ? (
                  <button
                    type="button"
                    onClick={() => onReplaceSelectedText(rewriteOutput)}
                    className="w-full px-3 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                  >
                    Terapkan ke Kotak Teks Terpilih
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInsertTextToPage(rewriteOutput)}
                    className="w-full px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Sisipkan sebagai Teks Baru
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
