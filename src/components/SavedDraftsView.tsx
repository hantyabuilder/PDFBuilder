import React from 'react';
import { FileText, FolderOpen, Trash2 } from 'lucide-react';
import type { SavedDraftSummary } from '@/src/types/pdf';

interface SavedDraftsViewProps {
  drafts: SavedDraftSummary[];
  onLoadDraft: (draft: SavedDraftSummary) => void;
  onDeleteDraft: (id: string) => void;
  onGoToTemplates: () => void;
}

export const SavedDraftsView: React.FC<SavedDraftsViewProps> = ({
  drafts,
  onLoadDraft,
  onDeleteDraft,
  onGoToTemplates,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-[#F4F5F7] p-6 sm:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 font-display">Draft Tersimpan</h1>
          <p className="text-sm text-slate-600">
            Proyek dokumen yang Anda simpan secara lokal di browser ini.
          </p>
        </div>

        {drafts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-900">Belum Ada Draft Tersimpan</p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Saat Anda menyunting dokumen di Editor, klik tombol Simpan Draft untuk menyimpannya agar dapat dilanjutkan nanti.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToTemplates}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <span>Buat Dokumen Baru</span>
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
            {drafts.map((draft) => (
              <div
                key={draft.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 truncate">{draft.title}</h2>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
                    <span>{draft.pageCount} halaman</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Diperbarui{' '}
                      {new Date(draft.updatedAt).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadDraft(draft)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Buka di Editor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDraft(draft.id)}
                    className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    title="Hapus Draft"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
