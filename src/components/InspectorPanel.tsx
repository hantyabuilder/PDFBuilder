import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Copy,
  Italic,
  RotateCw,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { FontFamily, PdfDocumentState, PdfElement, PdfPage } from '@/src/types/pdf';

interface InspectorPanelProps {
  documentState: PdfDocumentState;
  activePage: PdfPage;
  activePageIndex: number;
  selectedElement: PdfElement | null;
  onUpdateDocumentMeta: (patch: Partial<Pick<PdfDocumentState, 'title' | 'author'>>) => void;
  onUpdatePage: (patch: Partial<PdfPage>) => void;
  onRotateCurrentPage: () => void;
  onDuplicateCurrentPage: () => void;
  onDeleteCurrentPage: () => void;
  onUpdateElement: (id: string, patch: Partial<PdfElement>, commitHistory?: boolean) => void;
  onDeleteElement: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onReorderElement: (id: string, direction: 'front' | 'back') => void;
  onOpenAiForText: () => void;
}

const COLOR_SWATCHES = ['#0F172A', '#334155', '#DC2626', '#2563EB', '#16A34A', '#D97706', '#FFFFFF'];
const HIGHLIGHT_SWATCHES = ['#FDE047', '#86EFAC', '#93C5FD', '#F9A8D4', '#FDBA74'];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  documentState,
  activePage,
  activePageIndex,
  selectedElement,
  onUpdateDocumentMeta,
  onUpdatePage,
  onRotateCurrentPage,
  onDuplicateCurrentPage,
  onDeleteCurrentPage,
  onUpdateElement,
  onDeleteElement,
  onDuplicateElement,
  onReorderElement,
  onOpenAiForText,
}) => {
  if (!selectedElement) {
    return (
      <aside className="w-64 lg:w-72 bg-white border-l border-slate-200 flex flex-col shrink-0 h-full overflow-y-auto">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-xs font-semibold text-slate-800">Properti Dokumen & Halaman</h2>
        </div>

        <div className="p-4 space-y-5">
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-500">Metadata PDF</p>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Judul Dokumen</label>
              <input
                type="text"
                value={documentState.title}
                onChange={(e) => onUpdateDocumentMeta({ title: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-red-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Penulis</label>
              <input
                type="text"
                value={documentState.author}
                onChange={(e) => onUpdateDocumentMeta({ author: e.target.value })}
                placeholder="Opsional"
                className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-red-500 focus:bg-white"
              />
            </div>
          </div>

          <hr className="border-slate-200" />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">
                Halaman {activePageIndex + 1} dari {documentState.pages.length}
              </p>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {Math.round(activePage.width)} × {Math.round(activePage.height)} pt
              </span>
            </div>

            {activePage.sourceType === 'blank' && (
              <div>
                <label className="block text-xs text-slate-600 mb-1.5">Warna Kertas</label>
                <div className="flex items-center gap-2">
                  {['#FFFFFF', '#F8FAFC', '#FEFCE8', '#F1F5F9'].map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => onUpdatePage({ backgroundColor: bg })}
                      className={`w-6 h-6 rounded border cursor-pointer ${
                        activePage.backgroundColor === bg
                          ? 'border-red-600 ring-1 ring-red-600'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: bg }}
                      title={bg}
                    />
                  ))}
                  <input
                    type="color"
                    value={activePage.backgroundColor}
                    onChange={(e) => onUpdatePage({ backgroundColor: e.target.value })}
                    className="w-6 h-6 p-0 border border-slate-200 rounded cursor-pointer"
                    title="Pilih Warna Kertas"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onRotateCurrentPage}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Putar 90°</span>
              </button>
              <button
                type="button"
                onClick={onDuplicateCurrentPage}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplikat</span>
              </button>
            </div>

            {documentState.pages.length > 1 && (
              <button
                type="button"
                onClick={onDeleteCurrentPage}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Halaman Ini</span>
              </button>
            )}
          </div>

          <hr className="border-slate-200" />

          <div className="text-xs text-slate-500 leading-relaxed space-y-1.5">
            <p className="font-medium text-slate-700">Pintasan Cepat</p>
            <p>Klik dua kali kotak teks pada kanvas untuk mengetik langsung.</p>
            <p>Gunakan alat Tutupi untuk menutup bagian teks PDF lama sebelum menulis teks baru.</p>
          </div>
        </div>
      </aside>
    );
  }

  const el = selectedElement;

  return (
    <aside className="w-64 lg:w-72 bg-white border-l border-slate-200 flex flex-col shrink-0 h-full overflow-y-auto">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <h2 className="text-xs font-semibold text-slate-800">
          Properti Elemen
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDuplicateElement(el.id)}
            title="Duplikat Elemen"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteElement(el.id)}
            title="Hapus Elemen"
            className="p-1.5 rounded text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* Geometry */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-slate-500">Posisi & Ukuran (pt)</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">X</label>
              <input
                type="number"
                value={Math.round(el.x)}
                onChange={(e) => onUpdateElement(el.id, { x: Number(e.target.value) || 0 }, true)}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Y</label>
              <input
                type="number"
                value={Math.round(el.y)}
                onChange={(e) => onUpdateElement(el.id, { y: Number(e.target.value) || 0 }, true)}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Lebar</label>
              <input
                type="number"
                min={10}
                value={Math.round(el.width)}
                onChange={(e) =>
                  onUpdateElement(el.id, { width: Math.max(10, Number(e.target.value) || 10) }, true)
                }
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Tinggi</label>
              <input
                type="number"
                min={8}
                value={Math.round(el.height)}
                onChange={(e) =>
                  onUpdateElement(el.id, { height: Math.max(8, Number(e.target.value) || 8) }, true)
                }
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
              />
            </div>
          </div>
        </div>

        {/* Text-specific controls */}
        {el.type === 'text' && (
          <>
            <hr className="border-slate-200" />
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-500">Tipografi</p>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] text-slate-500">Isi Teks</label>
                  <button
                    type="button"
                    onClick={onOpenAiForText}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Olah dengan AI</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={el.text ?? ''}
                  onChange={(e) => onUpdateElement(el.id, { text: e.target.value }, true)}
                  className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Font</label>
                  <select
                    value={el.fontFamily || 'Helvetica'}
                    onChange={(e) =>
                      onUpdateElement(el.id, { fontFamily: e.target.value as FontFamily }, true)
                    }
                    className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
                  >
                    <option value="Helvetica">Helvetica (Sans)</option>
                    <option value="TimesRoman">Times (Serif)</option>
                    <option value="Courier">Courier (Mono)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Ukuran (pt)</label>
                  <input
                    type="number"
                    min={6}
                    max={96}
                    value={el.fontSize || 12}
                    onChange={(e) =>
                      onUpdateElement(
                        el.id,
                        { fontSize: Math.max(6, Math.min(96, Number(e.target.value) || 12)) },
                        true
                      )
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateElement(
                        el.id,
                        { fontWeight: el.fontWeight === 'bold' ? 'normal' : 'bold' },
                        true
                      )
                    }
                    className={`p-1.5 rounded cursor-pointer ${
                      el.fontWeight === 'bold' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                    title="Tebal"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateElement(
                        el.id,
                        { fontStyle: el.fontStyle === 'italic' ? 'normal' : 'italic' },
                        true
                      )
                    }
                    className={`p-1.5 rounded cursor-pointer ${
                      el.fontStyle === 'italic' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                    title="Miring"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
                  {(
                    [
                      { id: 'left', icon: AlignLeft },
                      { id: 'center', icon: AlignCenter },
                      { id: 'right', icon: AlignRight },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onUpdateElement(el.id, { align: item.id }, true)}
                        className={`p-1.5 rounded cursor-pointer ${
                          (el.align || 'left') === item.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1.5">Warna Teks</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateElement(el.id, { color: hex }, true)}
                      className={`w-5 h-5 rounded border cursor-pointer ${
                        el.color === hex ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={el.color || '#0F172A'}
                    onChange={(e) => onUpdateElement(el.id, { color: e.target.value }, true)}
                    className="w-6 h-5 p-0 border border-slate-200 rounded cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1.5">Latar Kotak Teks</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateElement(el.id, { backgroundColor: 'transparent' }, true)}
                    className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                      !el.backgroundColor || el.backgroundColor === 'transparent'
                        ? 'border-red-600 text-red-700 bg-red-50'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Transparan
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateElement(el.id, { backgroundColor: '#FFFFFF' }, true)}
                    className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                      el.backgroundColor === '#FFFFFF'
                        ? 'border-red-600 text-red-700 bg-red-50'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Putih
                  </button>
                  <input
                    type="color"
                    value={
                      el.backgroundColor && el.backgroundColor !== 'transparent'
                        ? el.backgroundColor
                        : '#FFFFFF'
                    }
                    onChange={(e) =>
                      onUpdateElement(el.id, { backgroundColor: e.target.value }, true)
                    }
                    className="w-6 h-6 p-0 border border-slate-200 rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* Shape / Highlight / Whiteout controls */}
        {(el.type === 'rect' || el.type === 'circle' || el.type === 'highlight' || el.type === 'whiteout') && (
          <>
            <hr className="border-slate-200" />
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-500">Tampilan Bentuk</p>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1.5">Warna Isi</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(el.type === 'rect' || el.type === 'circle') && (
                    <button
                      type="button"
                      onClick={() => onUpdateElement(el.id, { fillColor: 'transparent' }, true)}
                      className={`px-2 py-0.5 text-[11px] rounded border cursor-pointer ${
                        !el.fillColor || el.fillColor === 'transparent'
                          ? 'border-red-600 text-red-700 bg-red-50'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Kosong
                    </button>
                  )}
                  {(el.type === 'highlight' ? HIGHLIGHT_SWATCHES : COLOR_SWATCHES).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateElement(el.id, { fillColor: hex }, true)}
                      className={`w-5 h-5 rounded border cursor-pointer ${
                        el.fillColor === hex ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              {(el.type === 'rect' || el.type === 'circle') && (
                <>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1.5">Warna Garis Tepi</label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateElement(el.id, { strokeColor: hex }, true)}
                          className={`w-5 h-5 rounded border cursor-pointer ${
                            el.strokeColor === hex
                              ? 'border-red-600 ring-1 ring-red-600'
                              : 'border-slate-300'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Ketebalan Garis ({el.strokeWidth ?? 1} pt)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={el.strokeWidth ?? 1}
                      onChange={(e) =>
                        onUpdateElement(el.id, { strokeWidth: Number(e.target.value) }, true)
                      }
                      className="w-full accent-red-600"
                    />
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {el.type === 'line' && (
          <>
            <hr className="border-slate-200" />
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-500">Gaya Garis</p>
              <div className="flex items-center gap-1.5 flex-wrap">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateElement(el.id, { strokeColor: hex }, true)}
                    className={`w-5 h-5 rounded border cursor-pointer ${
                      el.strokeColor === hex ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Ketebalan ({el.strokeWidth ?? 2} pt)
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={el.strokeWidth ?? 2}
                  onChange={(e) =>
                    onUpdateElement(el.id, { strokeWidth: Number(e.target.value) }, true)
                  }
                  className="w-full accent-red-600"
                />
              </div>
            </div>
          </>
        )}

        <hr className="border-slate-200" />

        {/* Opacity & Layer Order */}
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-[11px] text-slate-500 mb-1">
              <span>Opasitas</span>
              <span className="font-mono tabular-nums">{Math.round((el.opacity ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={el.opacity ?? 1}
              onChange={(e) => onUpdateElement(el.id, { opacity: Number(e.target.value) }, true)}
              className="w-full accent-red-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onReorderElement(el.id, 'front')}
              className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
            >
              <ArrowUpToLine className="w-3.5 h-3.5" />
              <span>Ke Depan</span>
            </button>
            <button
              type="button"
              onClick={() => onReorderElement(el.id, 'back')}
              className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Ke Belakang</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
