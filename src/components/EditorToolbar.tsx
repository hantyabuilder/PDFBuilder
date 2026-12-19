import React from 'react';
import {
  Circle,
  Eraser,
  FolderOpen,
  Highlighter,
  Image as ImageIcon,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Redo2,
  Save,
  Square,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { ToolMode } from '@/src/types/pdf';

interface EditorToolbarProps {
  documentTitle: string;
  onTitleChange: (title: string) => void;
  activeTool: ToolMode;
  onSelectTool: (tool: ToolMode) => void;
  onTriggerImageUpload: () => void;
  onTriggerOpenPdf: () => void;
  onOpenSignatureModal: () => void;
  onSaveDraft: () => void;
  saveFeedback: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  isAiOpen: boolean;
  onToggleAi: () => void;
}

const TOOL_BUTTONS: Array<{
  id: ToolMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'select', label: 'Pilih', icon: MousePointer2 },
  { id: 'text', label: 'Teks', icon: Type },
  { id: 'whiteout', label: 'Tutupi', icon: Eraser },
  { id: 'highlight', label: 'Stabilo', icon: Highlighter },
  { id: 'rect', label: 'Kotak', icon: Square },
  { id: 'circle', label: 'Lingkaran', icon: Circle },
  { id: 'line', label: 'Garis', icon: Minus },
];

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  documentTitle,
  onTitleChange,
  activeTool,
  onSelectTool,
  onTriggerImageUpload,
  onTriggerOpenPdf,
  onOpenSignatureModal,
  onSaveDraft,
  saveFeedback,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomChange,
  isAiOpen,
  onToggleAi,
}) => {
  return (
    <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20">
      {/* Left: Document title + Open PDF */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onTriggerOpenPdf}
          title="Buka File PDF untuk Diedit"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Buka PDF</span>
        </button>

        <input
          type="text"
          value={documentTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Judul Dokumen"
          className="w-40 sm:w-52 px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-red-500 focus:bg-white rounded-md focus:outline-none truncate"
          placeholder="Nama Dokumen..."
        />
      </div>

      {/* Center: Core editing tools */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto">
        {TOOL_BUTTONS.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              title={tool.label}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{tool.label}</span>
            </button>
          );
        })}

        <span className="w-px h-4 bg-slate-300 mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onTriggerImageUpload}
          title="Sisipkan Gambar"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Gambar</span>
        </button>

        <button
          type="button"
          onClick={onOpenSignatureModal}
          title="Buat atau Sisipkan Tanda Tangan"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PenTool className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Tanda Tangan</span>
        </button>
      </div>

      {/* Right: Undo/Redo, Zoom, Save */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-0.5 border border-slate-200 rounded-md p-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Urungkan (Ctrl+Z)"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Ulangi (Ctrl+Y)"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-default"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 border border-slate-200 rounded-md p-0.5">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.4, Number((zoom - 0.1).toFixed(2))))}
            title="Perkecil"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(1)}
            title="Reset Zoom 100%"
            className="px-2 py-1 text-xs font-mono tabular-nums text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.2, Number((zoom + 0.1).toFixed(2))))}
            title="Perbesar"
            className="p-1.5 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onSaveDraft}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saveFeedback || 'Simpan Draft'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleAi}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isAiOpen
              ? 'bg-slate-900 text-white'
              : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>Asisten AI</span>
        </button>
      </div>
    </div>
  );
};
