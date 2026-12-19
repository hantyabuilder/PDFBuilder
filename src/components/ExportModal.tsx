import React, { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import type { PdfDocumentState } from '@/src/types/pdf';

interface ExportModalProps {
  isOpen: boolean;
  documentState: PdfDocumentState;
  isExporting: boolean;
  onClose: () => void;
  onConfirmExport: (options: {
    filename: string;
    includePageNumbers: boolean;
    watermarkText: string;
  }) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  documentState,
  isExporting,
  onClose,
  onConfirmExport,
}) => {
  const [filename, setFilename] = useState('dokumen-pdfbuilder');
  const [includePageNumbers, setIncludePageNumbers] = useState(false);
  const [watermarkText, setWatermarkText] = useState('');

  useEffect(() => {
    if (isOpen) {
      const sanitized = (documentState.title || 'dokumen-pdfbuilder')
        .replace(/[^a-zA-Z0-9-_ ]/g, '')
        .trim();
      setFilename(sanitized || 'dokumen-pdfbuilder');
    }
  }, [isOpen, documentState.title]);

  if (!isOpen) return null;

  const totalElements = documentState.pages.reduce((sum, p) => sum + p.elements.length, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmExport({
      filename: filename.trim() || 'dokumen-pdfbuilder',
      includePageNumbers,
      watermarkText,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 font-display">Ekspor File PDF</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            <span>Ringkasan Berkas</span>
            <span className="font-mono tabular-nums text-slate-900 font-medium">
              {documentState.pages.length} halaman · {totalElements} elemen
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Nama File</label>
            <div className="flex items-center">
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="flex-1 px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-l-lg focus:outline-none focus:border-red-500"
                placeholder="nama-dokumen"
              />
              <span className="px-3 py-2 text-sm font-mono text-slate-500 bg-slate-100 border border-l-0 border-slate-300 rounded-r-lg">
                .pdf
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Watermark Diagonal (Opsional)
            </label>
            <input
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              placeholder="Contoh: RAHASIA atau DRAFT"
              className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-red-500"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePageNumbers}
              onChange={(e) => setIncludePageNumbers(e.target.checked)}
              className="w-4 h-4 accent-red-600 rounded"
            />
            <span>Tambahkan nomor halaman otomatis di bagian bawah</span>
          </label>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isExporting ? 'Memproses PDF...' : 'Buat & Unduh PDF'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
