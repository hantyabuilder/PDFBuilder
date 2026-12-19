import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileUp,
  Layers,
  Loader2,
  Trash2,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { mergePdfFiles } from '@/src/utils/pdfExporter';
import { createId } from '@/src/utils/pdfRenderer';

interface MergeItem {
  id: string;
  name: string;
  sizeBytes: number;
  pageCount: number;
  pageRange: string;
  bytes: Uint8Array;
}

interface MergePdfViewProps {
  onOpenMergedInEditor: (bytes: Uint8Array, title: string) => Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const MergePdfView: React.FC<MergePdfViewProps> = ({ onOpenMergedInEditor }) => {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [outputName, setOutputName] = useState('Dokumen Gabungan');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    const added: MergeItem[] = [];

    for (const file of Array.from(files)) {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        continue;
      }
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const pdfDoc = await PDFDocument.load(bytes.slice());
        added.push({
          id: createId('merge'),
          name: file.name,
          sizeBytes: file.size,
          pageCount: pdfDoc.getPageCount(),
          pageRange: 'semua',
          bytes,
        });
      } catch {
        setErrorMsg(`File "${file.name}" tidak dapat dibaca atau terenkripsi.`);
      }
    }

    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
    }
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    setItems(copy);
  };

  const handleMergeAndDownload = async () => {
    if (items.length === 0) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const mergedBytes = await mergePdfFiles(items);
      const blob = new Blob([mergedBytes.slice()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${outputName.trim() || 'gabungan'}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Gagal menggabungkan PDF. Pastikan rentang halaman valid.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMergeAndEdit = async () => {
    if (items.length === 0) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const mergedBytes = await mergePdfFiles(items);
      await onOpenMergedInEditor(mergedBytes, outputName.trim() || 'Dokumen Gabungan');
    } catch {
      setErrorMsg('Gagal menggabungkan PDF untuk dibuka di editor.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4F5F7] p-6 sm:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 font-display">
            Gabung & Ekstrak Halaman PDF
          </h1>
          <p className="text-sm text-slate-600">
            Tambahkan beberapa berkas PDF, atur urutannya, pilih rentang halaman tertentu (misalnya{' '}
            <span className="font-mono text-xs text-slate-800">1-3, 5</span>), lalu gabungkan.
          </p>
        </div>

        {/* Upload Dropzone */}
        <label className="block bg-white border-2 border-dashed border-slate-300 hover:border-red-500 rounded-xl p-8 text-center cursor-pointer transition-colors">
          <input
            type="file"
            multiple
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
            <FileUp className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">
            Pilih atau Tambahkan File PDF (Bisa lebih dari satu)
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Mendukung pemilihan banyak berkas sekaligus
          </p>
        </label>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-lg">
            {errorMsg}
          </div>
        )}

        {/* File List */}
        {items.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Belum ada file PDF yang ditambahkan ke antrean penggabungan.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Daftar Berkas ({items.length})</span>
              <span className="tabular-nums">
                Total sumber: {items.reduce((acc, i) => acc + i.pageCount, 0)} halaman
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 hover:bg-slate-50/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums pl-6">
                      {item.pageCount} halaman · {formatFileSize(item.sizeBytes)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-xs text-slate-600">Halaman:</label>
                    <input
                      type="text"
                      value={item.pageRange}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) =>
                          prev.map((it) => (it.id === item.id ? { ...it, pageRange: val } : it))
                        );
                      }}
                      placeholder="semua atau 1-3, 5"
                      className="w-32 px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-red-500"
                    />

                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded text-slate-600 hover:bg-slate-200 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Naikkan"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === items.length - 1}
                      className="p-1.5 rounded text-slate-600 hover:bg-slate-200 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Turunkan"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                      className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-700">Nama Hasil:</label>
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleMergeAndEdit}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Gabung & Buka di Editor</span>
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleMergeAndDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                >
                  {isProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Gabung & Unduh PDF</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
