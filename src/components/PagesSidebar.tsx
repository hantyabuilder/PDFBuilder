import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FilePlus2,
  FileUp,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type { PdfPage } from '@/src/types/pdf';

interface PagesSidebarProps {
  pages: PdfPage[];
  activePageIndex: number;
  onSelectPage: (index: number) => void;
  onAddBlankPage: () => void;
  onInsertPdfClick: () => void;
  onDuplicatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onMovePage: (index: number, direction: -1 | 1) => void;
  onRotatePage: (index: number) => void;
}

export const PagesSidebar: React.FC<PagesSidebarProps> = ({
  pages,
  activePageIndex,
  onSelectPage,
  onAddBlankPage,
  onInsertPdfClick,
  onDuplicatePage,
  onDeletePage,
  onMovePage,
  onRotatePage,
}) => {
  return (
    <aside className="w-56 lg:w-60 bg-white border-r border-slate-200 flex flex-col shrink-0 h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">Halaman</span>
        <span className="text-xs text-slate-500 tabular-nums">{pages.length} hal</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {pages.map((page, index) => {
          const isActive = index === activePageIndex;
          const aspectRatio = page.width / page.height;
          const thumbWidth = 136;
          const thumbHeight = Math.max(70, Math.min(210, Math.round(thumbWidth / aspectRatio)));

          return (
            <div
              key={page.id}
              className={`group rounded-lg border p-2 transition-colors ${
                isActive
                  ? 'border-red-600 bg-red-50/40'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPage(index)}
                className="w-full flex flex-col items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-red-600 rounded"
              >
                <div
                  className="relative bg-white border border-slate-200 shadow-xs overflow-hidden flex items-center justify-center"
                  style={{
                    width: `${thumbWidth}px`,
                    height: `${thumbHeight}px`,
                    backgroundColor: page.sourceType === 'blank' ? page.backgroundColor : '#FFFFFF',
                  }}
                >
                  {page.renderedImageUrl ? (
                    <img
                      src={page.renderedImageUrl}
                      alt={`Pratinjau Halaman ${index + 1}`}
                      className="w-full h-full object-contain pointer-events-none select-none"
                    />
                  ) : null}

                  {/* Miniature vector preview for elements */}
                  <div className="absolute inset-0 pointer-events-none">
                    {page.elements.map((el) => {
                      const leftPct = (el.x / page.width) * 100;
                      const topPct = (el.y / page.height) * 100;
                      const widthPct = (el.width / page.width) * 100;
                      const heightPct = (el.height / page.height) * 100;

                      if (el.type === 'text') {
                        return (
                          <div
                            key={el.id}
                            style={{
                              position: 'absolute',
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                              fontSize: `${Math.max(2, (el.fontSize || 12) * (thumbWidth / page.width))}px`,
                              color: el.color || '#0F172A',
                              overflow: 'hidden',
                              lineHeight: 1.2,
                              textAlign: el.align || 'left',
                              fontWeight: el.fontWeight || 'normal',
                              backgroundColor: el.backgroundColor && el.backgroundColor !== 'transparent' ? el.backgroundColor : undefined,
                            }}
                          >
                            {el.text}
                          </div>
                        );
                      }

                      if (el.type === 'image' || el.type === 'signature') {
                        return el.dataUrl ? (
                          <img
                            key={el.id}
                            src={el.dataUrl}
                            alt=""
                            style={{
                              position: 'absolute',
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                              objectFit: 'contain',
                            }}
                          />
                        ) : null;
                      }

                      if (el.type === 'line') {
                        return (
                          <div
                            key={el.id}
                            style={{
                              position: 'absolute',
                              left: `${leftPct}%`,
                              top: `${topPct + heightPct / 2}%`,
                              width: `${widthPct}%`,
                              height: '1px',
                              backgroundColor: el.strokeColor || '#0F172A',
                            }}
                          />
                        );
                      }

                      return (
                        <div
                          key={el.id}
                          style={{
                            position: 'absolute',
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${widthPct}%`,
                            height: `${heightPct}%`,
                            backgroundColor:
                              el.type === 'whiteout'
                                ? el.fillColor || '#FFFFFF'
                                : el.type === 'highlight'
                                  ? el.fillColor || '#FDE047'
                                  : el.fillColor && el.fillColor !== 'transparent'
                                    ? el.fillColor
                                    : undefined,
                            opacity: el.opacity ?? 1,
                            borderRadius: el.type === 'circle' ? '9999px' : undefined,
                            border:
                              el.strokeColor && el.strokeColor !== 'transparent' && (el.strokeWidth ?? 0) > 0
                                ? `1px solid ${el.strokeColor}`
                                : undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </button>

              <div className="mt-2 flex items-center justify-between px-0.5">
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  {index + 1}
                </span>

                <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => onMovePage(index, -1)}
                    disabled={index === 0}
                    title="Pindah ke Atas"
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMovePage(index, 1)}
                    disabled={index === pages.length - 1}
                    title="Pindah ke Bawah"
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotatePage(index)}
                    title="Putar 90°"
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicatePage(index)}
                    title="Duplikat Halaman"
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePage(index)}
                    disabled={pages.length <= 1}
                    title="Hapus Halaman"
                    className="p-1 rounded hover:bg-red-100 text-slate-600 hover:text-red-600 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-slate-200 space-y-2 bg-white">
        <button
          type="button"
          onClick={onAddBlankPage}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span>Tambah Halaman</span>
        </button>
        <button
          type="button"
          onClick={onInsertPdfClick}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <FileUp className="w-3.5 h-3.5" />
          <span>Sisipkan PDF</span>
        </button>
      </div>
    </aside>
  );
};
