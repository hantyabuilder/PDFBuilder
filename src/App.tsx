import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AiAssistantPanel, type AiPanelTab } from '@/src/components/AiAssistantPanel';
import { EditorToolbar } from '@/src/components/EditorToolbar';
import { ExportModal } from '@/src/components/ExportModal';
import { InspectorPanel } from '@/src/components/InspectorPanel';
import { MergePdfView } from '@/src/components/MergePdfView';
import { PagesSidebar } from '@/src/components/PagesSidebar';
import { PdfCanvas } from '@/src/components/PdfCanvas';
import { SavedDraftsView } from '@/src/components/SavedDraftsView';
import { SignatureModal } from '@/src/components/SignatureModal';
import { TemplatesView } from '@/src/components/TemplatesView';
import { TopBar } from '@/src/components/TopBar';
import {
  DEFAULT_AI_CONFIG,
  type AiProviderConfig,
  type AppTab,
  type PdfDocumentState,
  type PdfElement,
  type PdfPage,
  type SavedDraftSummary,
  type SavedSignature,
  type ToolMode,
} from '@/src/types/pdf';
import { exportDocumentToPdfBytes } from '@/src/utils/pdfExporter';
import {
  base64ToUint8Array,
  createId,
  renderPdfBytesToPages,
  rotateDataUrl90CW,
  uint8ArrayToBase64,
} from '@/src/utils/pdfRenderer';
import { createBlankDocument, createBlankPage } from '@/src/utils/templates';

const DRAFTS_STORAGE_KEY = 'pdfbuilder_saved_drafts_v1';
const SIGNATURES_STORAGE_KEY = 'pdfbuilder_saved_signatures_v1';
const AI_CONFIG_STORAGE_KEY = 'pdfbuilder_ai_config_v1';

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('editor');

  // Document & History
  const [docState, setDocState] = useState<PdfDocumentState>(() =>
    createBlankDocument('A4', 'portrait', 'Dokumen Baru')
  );
  const [history, setHistory] = useState<PdfDocumentState[]>(() => [docState]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // Editor Workspace State
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<ToolMode>('select');
  const [zoom, setZoom] = useState(1);

  // Modals & Async Status
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [aiInitialTab, setAiInitialTab] = useState<AiPanelTab>('analyze');
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Persisted libraries
  const [savedDrafts, setSavedDrafts] = useState<SavedDraftSummary[]>(() =>
    readStorageJson<SavedDraftSummary[]>(DRAFTS_STORAGE_KEY, [])
  );
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>(() =>
    readStorageJson<SavedSignature[]>(SIGNATURES_STORAGE_KEY, [])
  );
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(() => ({
    ...DEFAULT_AI_CONFIG,
    ...readStorageJson<Partial<AiProviderConfig>>(AI_CONFIG_STORAGE_KEY, {}),
  }));

  const handleUpdateAiConfig = useCallback((patch: Partial<AiProviderConfig>) => {
    setAiConfig((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Binary PDF source registry (maps sourcePdfId -> original Uint8Array bytes)
  const sourceRegistryRef = useRef<Map<string, Uint8Array>>(new Map());

  // File input refs
  const openPdfInputRef = useRef<HTMLInputElement | null>(null);
  const insertPdfInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const commitDocument = useCallback(
    (nextDoc: PdfDocumentState, pushHistory = true) => {
      const updated = { ...nextDoc, updatedAt: Date.now() };
      setDocState(updated);
      if (pushHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIndex + 1);
          const nextHist = [...sliced, updated].slice(-40);
          setHistoryIndex(nextHist.length - 1);
          return nextHist;
        });
      }
    },
    [historyIndex]
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setDocState(history[nextIdx]);
    setSelectedElementId(null);
    setActivePageIndex((prev) => Math.min(prev, history[nextIdx].pages.length - 1));
  }, [history, historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setDocState(history[nextIdx]);
    setSelectedElementId(null);
    setActivePageIndex((prev) => Math.min(prev, history[nextIdx].pages.length - 1));
  }, [history, historyIndex]);

  const safePageIndex = Math.min(activePageIndex, Math.max(0, docState.pages.length - 1));
  const activePage = docState.pages[safePageIndex] || docState.pages[0];
  const selectedElement =
    activePage?.elements.find((el) => el.id === selectedElementId) ?? null;

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'editor') return;
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isInputFocused) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
        e.preventDefault();
        const nextPages = docState.pages.map((p, idx) =>
          idx === safePageIndex
            ? { ...p, elements: p.elements.filter((el) => el.id !== selectedElementId) }
            : p
        );
        commitDocument({ ...docState, pages: nextPages });
        setSelectedElementId(null);
      }

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
        selectedElementId
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const nextPages = docState.pages.map((p, idx) =>
          idx === safePageIndex
            ? {
                ...p,
                elements: p.elements.map((el) =>
                  el.id === selectedElementId ? { ...el, x: el.x + dx, y: el.y + dy } : el
                ),
              }
            : p
        );
        commitDocument({ ...docState, pages: nextPages });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    docState,
    safePageIndex,
    selectedElementId,
    commitDocument,
    handleUndo,
    handleRedo,
  ]);

  // Open an existing PDF file (replaces current workspace)
  const loadPdfBytesIntoEditor = async (bytes: Uint8Array, title: string) => {
    setLoadingMessage('Memuat halaman PDF...');
    try {
      const sourceId = createId('src');
      sourceRegistryRef.current.set(sourceId, bytes);
      const { pages } = await renderPdfBytesToPages(bytes, sourceId, 2);

      if (pages.length === 0) {
        throw new Error('File PDF tidak memiliki halaman.');
      }

      const nextDoc: PdfDocumentState = {
        id: createId('doc'),
        title: title.replace(/\.pdf$/i, '') || 'Dokumen PDF',
        author: '',
        pages,
        updatedAt: Date.now(),
      };

      setDocState(nextDoc);
      setHistory([nextDoc]);
      setHistoryIndex(0);
      setActivePageIndex(0);
      setSelectedElementId(null);
      setActiveTab('editor');
      showToast(`Berhasil membuka ${pages.length} halaman PDF.`);
    } catch {
      showToast(
        'Gagal membaca file PDF. Pastikan file valid dan tidak terkunci kata sandi.',
        'error'
      );
    } finally {
      setLoadingMessage(null);
    }
  };

  const handleOpenPdfFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    await loadPdfBytesIntoEditor(new Uint8Array(buffer), file.name);
  };

  // Insert pages from another PDF into the current document
  const handleInsertPdfFile = async (file: File) => {
    setLoadingMessage('Menyisipkan halaman PDF...');
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const sourceId = createId('src');
      sourceRegistryRef.current.set(sourceId, bytes);
      const { pages: insertedPages } = await renderPdfBytesToPages(bytes, sourceId, 2);

      const nextPages = [...docState.pages];
      nextPages.splice(safePageIndex + 1, 0, ...insertedPages);
      commitDocument({ ...docState, pages: nextPages });
      setActivePageIndex(safePageIndex + 1);
      setSelectedElementId(null);
      showToast(`${insertedPages.length} halaman PDF berhasil disisipkan.`);
    } catch {
      showToast('Gagal menyisipkan file PDF.', 'error');
    } finally {
      setLoadingMessage(null);
    }
  };

  // Upload image and add onto active page
  const handleImageFileSelected = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxW = Math.min(240, activePage.width * 0.55);
        const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
        const w = Math.round(maxW);
        const h = Math.round(maxW * ratio);
        const newEl: PdfElement = {
          id: createId('el'),
          type: 'image',
          x: Math.round((activePage.width - w) / 2),
          y: Math.round((activePage.height - h) / 2),
          width: w,
          height: h,
          opacity: 1,
          dataUrl,
        };
        handleAddElement(newEl);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Element handlers
  const handleAddElement = (element: PdfElement) => {
    const nextPages = docState.pages.map((p, idx) =>
      idx === safePageIndex ? { ...p, elements: [...p.elements, element] } : p
    );
    commitDocument({ ...docState, pages: nextPages });
    setSelectedElementId(element.id);
  };

  const handleUpdateElement = (
    id: string,
    patch: Partial<PdfElement>,
    commitToHistory = true
  ) => {
    const nextPages = docState.pages.map((p, idx) =>
      idx === safePageIndex
        ? {
            ...p,
            elements: p.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
          }
        : p
    );
    commitDocument({ ...docState, pages: nextPages }, commitToHistory);
  };

  const handleDeleteElement = (id: string) => {
    const nextPages = docState.pages.map((p, idx) =>
      idx === safePageIndex
        ? { ...p, elements: p.elements.filter((el) => el.id !== id) }
        : p
    );
    commitDocument({ ...docState, pages: nextPages });
    if (selectedElementId === id) setSelectedElementId(null);
  };

  const handleDuplicateElement = (id: string) => {
    const target = activePage.elements.find((el) => el.id === id);
    if (!target) return;
    const clone: PdfElement = {
      ...target,
      id: createId('el'),
      x: target.x + 14,
      y: target.y + 14,
    };
    handleAddElement(clone);
  };

  const handleReorderElement = (id: string, direction: 'front' | 'back') => {
    const list = [...activePage.elements];
    const idx = list.findIndex((el) => el.id === id);
    if (idx === -1) return;
    const [item] = list.splice(idx, 1);
    if (direction === 'front') list.push(item);
    else list.unshift(item);

    const nextPages = docState.pages.map((p, pIdx) =>
      pIdx === safePageIndex ? { ...p, elements: list } : p
    );
    commitDocument({ ...docState, pages: nextPages });
  };

  // Page handlers
  const handleAddBlankPage = () => {
    const orientation = activePage.width > activePage.height ? 'landscape' : 'portrait';
    const newPage = createBlankPage('A4', orientation);
    newPage.width = activePage.width;
    newPage.height = activePage.height;
    const nextPages = [...docState.pages];
    nextPages.splice(safePageIndex + 1, 0, newPage);
    commitDocument({ ...docState, pages: nextPages });
    setActivePageIndex(safePageIndex + 1);
    setSelectedElementId(null);
  };

  const handleDuplicatePage = (index: number) => {
    const src = docState.pages[index];
    if (!src) return;
    const clone: PdfPage = {
      ...src,
      id: createId('page'),
      elements: src.elements.map((el) => ({ ...el, id: createId('el') })),
    };
    const nextPages = [...docState.pages];
    nextPages.splice(index + 1, 0, clone);
    commitDocument({ ...docState, pages: nextPages });
    setActivePageIndex(index + 1);
    setSelectedElementId(null);
  };

  const handleDeletePage = (index: number) => {
    if (docState.pages.length <= 1) return;
    const nextPages = docState.pages.filter((_, idx) => idx !== index);
    commitDocument({ ...docState, pages: nextPages });
    setActivePageIndex((prev) => Math.max(0, Math.min(prev, nextPages.length - 1)));
    setSelectedElementId(null);
  };

  const handleMovePage = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= docState.pages.length) return;
    const nextPages = [...docState.pages];
    const [moved] = nextPages.splice(index, 1);
    nextPages.splice(nextIndex, 0, moved);
    commitDocument({ ...docState, pages: nextPages });
    setActivePageIndex(nextIndex);
  };

  const handleRotatePage = async (index: number) => {
    const target = docState.pages[index];
    if (!target) return;

    const oldW = target.width;
    const oldH = target.height;
    const rotatedPreview = target.renderedImageUrl
      ? await rotateDataUrl90CW(target.renderedImageUrl)
      : undefined;

    const rotatedElements = target.elements.map((el) => ({
      ...el,
      x: Math.round((oldH - (el.y + el.height)) * 10) / 10,
      y: Math.round(el.x * 10) / 10,
      width: el.height,
      height: el.width,
    }));

    const nextPages = docState.pages.map((p, idx) =>
      idx === index
        ? {
            ...p,
            width: oldH,
            height: oldW,
            rotation: (((p.rotation || 0) + 90) % 360) as PdfPage['rotation'],
            renderedImageUrl: rotatedPreview,
            elements: rotatedElements,
          }
        : p
    );
    commitDocument({ ...docState, pages: nextPages });
  };

  // Signature insertion
  const handleInsertSignature = (dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 160;
      const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
      const targetH = Math.max(24, Math.round(targetW * ratio));
      const newEl: PdfElement = {
        id: createId('el'),
        type: 'signature',
        x: Math.round((activePage.width - targetW) / 2),
        y: Math.round(activePage.height * 0.65),
        width: targetW,
        height: targetH,
        opacity: 1,
        dataUrl,
      };
      handleAddElement(newEl);
    };
    img.src = dataUrl;
  };

  const handleSaveSignature = (sig: SavedSignature) => {
    const next = [sig, ...savedSignatures];
    setSavedSignatures(next);
    try {
      localStorage.setItem(SIGNATURES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues for signatures
    }
  };

  const handleDeleteSavedSignature = (id: string) => {
    const next = savedSignatures.filter((s) => s.id !== id);
    setSavedSignatures(next);
    try {
      localStorage.setItem(SIGNATURES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  // Save & Load Drafts
  const handleSaveDraft = () => {
    const usedSourceIds = new Set<string>();
    docState.pages.forEach((p) => {
      if (p.sourceType === 'imported' && p.sourcePdfId) {
        usedSourceIds.add(p.sourcePdfId);
      }
    });

    const embeddedSources: Record<string, string> = {};
    let totalBytes = 0;
    usedSourceIds.forEach((srcId) => {
      const bytes = sourceRegistryRef.current.get(srcId);
      if (bytes) {
        totalBytes += bytes.byteLength;
        if (bytes.byteLength <= 1_800_000) {
          embeddedSources[srcId] = uint8ArrayToBase64(bytes);
        }
      }
    });

    if (totalBytes > 1_800_000) {
      showToast(
        'PDF sumber terlalu besar untuk disimpan di browser. Simpan elemen saja atau langsung Unduh PDF.',
        'error'
      );
      return;
    }

    const summary: SavedDraftSummary = {
      id: docState.id,
      title: docState.title || 'Dokumen Tanpa Judul',
      author: docState.author,
      pageCount: docState.pages.length,
      updatedAt: Date.now(),
      hasImportedPdf: usedSourceIds.size > 0,
      document: docState,
      embeddedSources,
    };

    const nextDrafts = [summary, ...savedDrafts.filter((d) => d.id !== docState.id)].slice(0, 15);
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(nextDrafts));
      setSavedDrafts(nextDrafts);
      setSaveFeedback('Tersimpan');
      window.setTimeout(() => setSaveFeedback(null), 2000);
      showToast('Draft dokumen disimpan ke browser.');
    } catch {
      showToast('Penyimpanan browser penuh. Hapus beberapa draft lama terlebih dahulu.', 'error');
    }
  };

  const handleLoadDraft = (draft: SavedDraftSummary) => {
    if (draft.embeddedSources) {
      Object.entries(draft.embeddedSources).forEach(([srcId, b64]) => {
        sourceRegistryRef.current.set(srcId, base64ToUint8Array(b64));
      });
    }
    setDocState(draft.document);
    setHistory([draft.document]);
    setHistoryIndex(0);
    setActivePageIndex(0);
    setSelectedElementId(null);
    setActiveTab('editor');
  };

  const handleDeleteDraft = (id: string) => {
    const next = savedDrafts.filter((d) => d.id !== id);
    setSavedDrafts(next);
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  // Export PDF
  const handleConfirmExport = async (options: {
    filename: string;
    includePageNumbers: boolean;
    watermarkText: string;
  }) => {
    setIsExporting(true);
    try {
      const pdfBytes = await exportDocumentToPdfBytes(
        docState,
        sourceRegistryRef.current,
        options
      );
      const blob = new Blob([pdfBytes.slice()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${options.filename}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExportOpen(false);
      showToast(`File "${options.filename}.pdf" berhasil diunduh.`);
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan saat mengekspor PDF.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleUseTemplateDoc = (newDoc: PdfDocumentState) => {
    setDocState(newDoc);
    setHistory([newDoc]);
    setHistoryIndex(0);
    setActivePageIndex(0);
    setSelectedElementId(null);
    setActiveTab('editor');
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F4F5F7] text-slate-900">
      {/* Hidden File Inputs */}
      <input
        ref={openPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleOpenPdfFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={insertPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleInsertPdfFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFileSelected(f);
          e.target.value = '';
        }}
      />

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportClick={() => setIsExportOpen(true)}
        hasDocument={docState.pages.length > 0}
      />

      {activeTab === 'editor' && (
        <div
          className="flex-1 flex flex-col min-h-0 overflow-hidden"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            if (e.dataTransfer.files?.length) {
              const file = e.dataTransfer.files[0];
              if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
                e.preventDefault();
                handleOpenPdfFile(file);
              }
            }
          }}
        >
          <EditorToolbar
            documentTitle={docState.title}
            onTitleChange={(title) => commitDocument({ ...docState, title }, false)}
            activeTool={activeTool}
            onSelectTool={(tool) => {
              setActiveTool(tool);
              if (tool !== 'select') setSelectedElementId(null);
            }}
            onTriggerImageUpload={() => imageInputRef.current?.click()}
            onTriggerOpenPdf={() => openPdfInputRef.current?.click()}
            onOpenSignatureModal={() => setIsSignatureOpen(true)}
            onSaveDraft={handleSaveDraft}
            saveFeedback={saveFeedback}
            canUndo={historyIndex > 0}
            canRedo={historyIndex < history.length - 1}
            onUndo={handleUndo}
            onRedo={handleRedo}
            zoom={zoom}
            onZoomChange={setZoom}
            isAiOpen={isAiOpen}
            onToggleAi={() => {
              setAiInitialTab('analyze');
              setIsAiOpen((prev) => !prev);
            }}
          />

          <div className="flex-1 flex min-h-0 overflow-hidden">
            <PagesSidebar
              pages={docState.pages}
              activePageIndex={safePageIndex}
              onSelectPage={(idx) => {
                setActivePageIndex(idx);
                setSelectedElementId(null);
              }}
              onAddBlankPage={handleAddBlankPage}
              onInsertPdfClick={() => insertPdfInputRef.current?.click()}
              onDuplicatePage={handleDuplicatePage}
              onDeletePage={handleDeletePage}
              onMovePage={handleMovePage}
              onRotatePage={handleRotatePage}
            />

            <PdfCanvas
              page={activePage}
              zoom={zoom}
              activeTool={activeTool}
              selectedElementId={selectedElementId}
              onSelectElement={setSelectedElementId}
              onAddElement={handleAddElement}
              onUpdateElement={handleUpdateElement}
              onSetTool={setActiveTool}
            />

            {isAiOpen ? (
              <AiAssistantPanel
                isOpen={isAiOpen}
                initialTab={aiInitialTab}
                aiConfig={aiConfig}
                onUpdateAiConfig={handleUpdateAiConfig}
                activePage={activePage}
                activePageIndex={safePageIndex}
                selectedElement={selectedElement}
                onClose={() => setIsAiOpen(false)}
                onLoadGeneratedDocument={(newDoc) => {
                  handleUseTemplateDoc(newDoc);
                  showToast('Dokumen AI berhasil dibuat.');
                }}
                onInsertTextToPage={(text) => {
                  const newEl: PdfElement = {
                    id: createId('el'),
                    type: 'text',
                    x: 44,
                    y: 44,
                    width: Math.min(507, activePage.width - 88),
                    height: Math.min(340, Math.max(80, Math.ceil(text.length / 60) * 20)),
                    opacity: 1,
                    text,
                    fontFamily: 'Helvetica',
                    fontSize: 10.5,
                    fontWeight: 'normal',
                    fontStyle: 'normal',
                    color: '#0F172A',
                    align: 'left',
                    backgroundColor: '#FFFFFF',
                  };
                  handleAddElement(newEl);
                  showToast('Hasil AI disisipkan ke halaman.');
                }}
                onCreatePageWithText={(text) => {
                  const orientation = activePage.width > activePage.height ? 'landscape' : 'portrait';
                  const newPage = createBlankPage('A4', orientation);
                  newPage.width = activePage.width;
                  newPage.height = activePage.height;
                  newPage.elements = [
                    {
                      id: createId('el'),
                      type: 'text',
                      x: 44,
                      y: 44,
                      width: newPage.width - 88,
                      height: newPage.height - 88,
                      opacity: 1,
                      text,
                      fontFamily: 'Helvetica',
                      fontSize: 11,
                      fontWeight: 'normal',
                      fontStyle: 'normal',
                      color: '#0F172A',
                      align: 'left',
                      backgroundColor: 'transparent',
                    },
                  ];
                  const nextPages = [...docState.pages];
                  nextPages.splice(safePageIndex + 1, 0, newPage);
                  commitDocument({ ...docState, pages: nextPages });
                  setActivePageIndex(safePageIndex + 1);
                  setSelectedElementId(null);
                  showToast('Halaman baru berisi hasil AI ditambahkan.');
                }}
                onReplaceSelectedText={(newText) => {
                  if (!selectedElementId) return;
                  handleUpdateElement(selectedElementId, { text: newText }, true);
                  showToast('Teks elemen diperbarui oleh AI.');
                }}
              />
            ) : (
              <InspectorPanel
                documentState={docState}
                activePage={activePage}
                activePageIndex={safePageIndex}
                selectedElement={selectedElement}
                onUpdateDocumentMeta={(patch) => commitDocument({ ...docState, ...patch })}
                onUpdatePage={(patch) => {
                  const nextPages = docState.pages.map((p, idx) =>
                    idx === safePageIndex ? { ...p, ...patch } : p
                  );
                  commitDocument({ ...docState, pages: nextPages });
                }}
                onRotateCurrentPage={() => handleRotatePage(safePageIndex)}
                onDuplicateCurrentPage={() => handleDuplicatePage(safePageIndex)}
                onDeleteCurrentPage={() => handleDeletePage(safePageIndex)}
                onUpdateElement={handleUpdateElement}
                onDeleteElement={handleDeleteElement}
                onDuplicateElement={handleDuplicateElement}
                onReorderElement={handleReorderElement}
                onOpenAiForText={() => {
                  setAiInitialTab('rewrite');
                  setIsAiOpen(true);
                }}
              />
            )}
          </div>
        </div>
      )}

      {activeTab === 'templates' && (
        <TemplatesView
          aiConfig={aiConfig}
          onUpdateAiConfig={handleUpdateAiConfig}
          onUseDocument={handleUseTemplateDoc}
          onUploadPdfFile={handleOpenPdfFile}
        />
      )}

      {activeTab === 'merge' && (
        <MergePdfView
          onOpenMergedInEditor={async (bytes, title) => {
            await loadPdfBytesIntoEditor(bytes, title);
          }}
        />
      )}

      {activeTab === 'saved' && (
        <SavedDraftsView
          drafts={savedDrafts}
          onLoadDraft={handleLoadDraft}
          onDeleteDraft={handleDeleteDraft}
          onGoToTemplates={() => setActiveTab('templates')}
        />
      )}

      {/* Modals */}
      <SignatureModal
        isOpen={isSignatureOpen}
        savedSignatures={savedSignatures}
        onClose={() => setIsSignatureOpen(false)}
        onInsertSignature={handleInsertSignature}
        onSaveSignature={handleSaveSignature}
        onDeleteSavedSignature={handleDeleteSavedSignature}
      />

      <ExportModal
        isOpen={isExportOpen}
        documentState={docState}
        isExporting={isExporting}
        onClose={() => setIsExportOpen(false)}
        onConfirmExport={handleConfirmExport}
      />

      {/* Loading overlay */}
      {loadingMessage && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 shadow-lg flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-red-600 animate-spin" />
            <span className="text-sm font-medium text-slate-800">{loadingMessage}</span>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg shadow-lg border text-xs font-medium ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
