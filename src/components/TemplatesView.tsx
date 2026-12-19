import React, { useState } from 'react';
import { FilePlus2, FileUp, Loader2, Wand2 } from 'lucide-react';
import {
  PAGE_PRESETS,
  type AiProviderConfig,
  type Orientation,
  type PageSizePreset,
  type PdfDocumentState,
} from '@/src/types/pdf';
import { generatePdfDocumentWithAi } from '@/src/utils/aiClient';
import { createBlankDocument, DOCUMENT_TEMPLATES } from '@/src/utils/templates';

interface TemplatesViewProps {
  aiConfig: AiProviderConfig;
  onUpdateAiConfig: (patch: Partial<AiProviderConfig>) => void;
  onUseDocument: (doc: PdfDocumentState) => void;
  onUploadPdfFile: (file: File) => void;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  aiConfig,
  onUpdateAiConfig,
  onUseDocument,
  onUploadPdfFile,
}) => {
  const [preset, setPreset] = useState<PageSizePreset>('A4');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [isDragging, setIsDragging] = useState(false);

  const [aiPrompt, setAiPrompt] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type === 'application/pdf') {
      onUploadPdfFile(file);
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setIsGeneratingAi(true);
    setAiError(null);
    try {
      const doc = await generatePdfDocumentWithAi(aiPrompt.trim(), aiConfig);
      onUseDocument(doc);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal membuat dokumen dengan AI.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4F5F7] p-6 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* AI Document Generator */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2">
                <Wand2 className="w-5 h-5 text-red-600" />
                <span>Buat Dokumen PDF dengan AI</span>
              </h1>
              <p className="text-sm text-slate-600">
                Tuliskan kebutuhan dokumen Anda, dan AI akan menyusun tata letak PDF yang langsung dapat Anda edit di kanvas.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => onUpdateAiConfig({ provider: 'gemini' })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  aiConfig.provider === 'gemini'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Gemini AI
              </button>
              <button
                type="button"
                onClick={() => onUpdateAiConfig({ provider: 'local' })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  aiConfig.provider === 'local'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Lokal (llama.cpp)
              </button>
            </div>
          </div>

          {aiConfig.provider === 'local' && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span>Server Lokal:</span>
              <input
                type="url"
                value={aiConfig.localBaseUrl}
                onChange={(e) => onUpdateAiConfig({ localBaseUrl: e.target.value })}
                className="px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded w-52 focus:outline-none focus:border-red-500"
                placeholder="http://127.0.0.1:8080"
              />
              <span>Model:</span>
              <input
                type="text"
                value={aiConfig.localModel}
                onChange={(e) => onUpdateAiConfig({ localModel: e.target.value })}
                className="px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded w-40 focus:outline-none focus:border-red-500"
                placeholder="local-model"
              />
              <label className="inline-flex items-center gap-1.5 cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={aiConfig.localDirectBrowser}
                  onChange={(e) => onUpdateAiConfig({ localDirectBrowser: e.target.checked })}
                  className="w-3.5 h-3.5 accent-red-600 rounded"
                />
                <span>Langsung dari browser</span>
              </label>
            </div>
          )}

          <form onSubmit={handleAiGenerate} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Contoh: Buatkan surat keterangan kerja karyawan PT Sinar Abadi untuk posisi Staff Keuangan..."
              className="flex-1 px-4 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-red-500 focus:bg-white"
            />
            <button
              type="submit"
              disabled={isGeneratingAi || !aiPrompt.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGeneratingAi ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              <span>{isGeneratingAi ? 'Menyusun PDF...' : 'Buat dengan AI'}</span>
            </button>
          </form>

          {aiError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {aiError}
            </div>
          )}
        </section>

        {/* Top Create / Open Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Create Blank Custom PDF */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900 font-display">
                Buat Dokumen Kosong
              </h2>
              <p className="text-sm text-slate-600">
                Pilih ukuran kertas dan orientasi untuk memulai kanvas PDF dari awal.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ukuran Kertas
                </label>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as PageSizePreset)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-red-500"
                >
                  {(Object.keys(PAGE_PRESETS) as PageSizePreset[]).map((key) => (
                    <option key={key} value={key}>
                      {PAGE_PRESETS[key].label} ({PAGE_PRESETS[key].detail})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Orientasi
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      orientation === 'portrait'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Portrait
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      orientation === 'landscape'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Landscape
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onUseDocument(createBlankDocument(preset, orientation, `Dokumen ${preset}`))
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Mulai Kanvas {preset}</span>
            </button>
          </div>

          {/* Upload Existing PDF */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`bg-white border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
              isDragging ? 'border-red-600 bg-red-50/40' : 'border-slate-300 hover:border-slate-400'
            }`}
          >
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadPdfFile(file);
                e.target.value = '';
              }}
            />
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mb-3">
              <FileUp className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Buka & Edit File PDF yang Ada
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-sm">
              Seret file PDF ke sini atau klik untuk memilih dari perangkat Anda. Semua proses dilakukan secara lokal di browser.
            </p>
            <span className="mt-4 inline-flex items-center px-4 py-2 text-xs font-medium text-red-700 bg-red-50 rounded-lg">
              Pilih Berkas PDF
            </span>
          </label>
        </section>

        {/* Ready-to-edit Templates */}
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">Template Siap Edit</h2>
            <p className="text-sm text-slate-600">
              Setiap teks, warna, dan tata letak pada template di bawah ini dapat diubah langsung di editor.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {DOCUMENT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{tpl.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{tpl.pageCount} halaman</span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.pageSizeLabel}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 font-display">
                    {tpl.name}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{tpl.description}</p>
                </div>

                <div className="pt-5 mt-5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onUseDocument(tpl.build())}
                    className="w-full px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Gunakan Template Ini
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
