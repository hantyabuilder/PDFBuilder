import React, { useEffect, useRef, useState } from 'react';
import type { PdfElement, PdfPage, ToolMode } from '@/src/types/pdf';
import { createId } from '@/src/utils/pdfRenderer';

interface PdfCanvasProps {
  page: PdfPage;
  zoom: number;
  activeTool: ToolMode;
  selectedElementId: string | null;
  onSelectElement: (id: string | null) => void;
  onAddElement: (element: PdfElement) => void;
  onUpdateElement: (id: string, patch: Partial<PdfElement>, commitHistory?: boolean) => void;
  onSetTool: (tool: ToolMode) => void;
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'e' | 'w' | 'n' | 's';

interface DragState {
  mode: 'move' | 'resize' | 'draw';
  elementId?: string;
  handle?: ResizeHandle;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  drawStartX?: number;
  drawStartY?: number;
}

function getCssFontFamily(family?: PdfElement['fontFamily']): string {
  if (family === 'TimesRoman') return 'Georgia, "Times New Roman", serif';
  if (family === 'Courier') return '"JetBrains Mono", "Courier New", monospace';
  return '"DM Sans", Helvetica, Arial, sans-serif';
}

export const PdfCanvas: React.FC<PdfCanvasProps> = ({
  page,
  zoom,
  activeTool,
  selectedElementId,
  onSelectElement,
  onAddElement,
  onUpdateElement,
  onSetTool,
}) => {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );
  const [snapGuides, setSnapGuides] = useState<{ xCenter: boolean; yCenter: boolean }>({
    xCenter: false,
    yCenter: false,
  });

  useEffect(() => {
    setEditingTextId(null);
  }, [page.id]);

  const toPdfPoint = (clientX: number, clientY: number) => {
    const rect = pageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
  };

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = (e.clientX - dragState.startClientX) / zoom;
      const dy = (e.clientY - dragState.startClientY) / zoom;

      if (dragState.mode === 'move' && dragState.elementId) {
        let nextX = dragState.origX + dx;
        let nextY = dragState.origY + dy;

        const elCenterX = nextX + dragState.origW / 2;
        const elCenterY = nextY + dragState.origH / 2;
        const pageCenterX = page.width / 2;
        const pageCenterY = page.height / 2;

        let xCenter = false;
        let yCenter = false;

        if (Math.abs(elCenterX - pageCenterX) < 5) {
          nextX = pageCenterX - dragState.origW / 2;
          xCenter = true;
        }
        if (Math.abs(elCenterY - pageCenterY) < 5) {
          nextY = pageCenterY - dragState.origH / 2;
          yCenter = true;
        }

        setSnapGuides({ xCenter, yCenter });
        onUpdateElement(
          dragState.elementId,
          { x: Math.round(nextX * 10) / 10, y: Math.round(nextY * 10) / 10 },
          false
        );
      } else if (dragState.mode === 'resize' && dragState.elementId && dragState.handle) {
        let nextX = dragState.origX;
        let nextY = dragState.origY;
        let nextW = dragState.origW;
        let nextH = dragState.origH;
        const minSize = 12;

        if (dragState.handle.includes('e')) {
          nextW = Math.max(minSize, dragState.origW + dx);
        }
        if (dragState.handle.includes('s')) {
          nextH = Math.max(minSize, dragState.origH + dy);
        }
        if (dragState.handle.includes('w')) {
          const delta = Math.min(dx, dragState.origW - minSize);
          nextX = dragState.origX + delta;
          nextW = dragState.origW - delta;
        }
        if (dragState.handle.includes('n')) {
          const delta = Math.min(dy, dragState.origH - minSize);
          nextY = dragState.origY + delta;
          nextH = dragState.origH - delta;
        }

        onUpdateElement(
          dragState.elementId,
          {
            x: Math.round(nextX * 10) / 10,
            y: Math.round(nextY * 10) / 10,
            width: Math.round(nextW * 10) / 10,
            height: Math.round(nextH * 10) / 10,
          },
          false
        );
      } else if (dragState.mode === 'draw' && dragState.drawStartX !== undefined && dragState.drawStartY !== undefined) {
        const pt = toPdfPoint(e.clientX, e.clientY);
        const x = Math.max(0, Math.min(dragState.drawStartX, pt.x));
        const y = Math.max(0, Math.min(dragState.drawStartY, pt.y));
        const w = Math.min(page.width - x, Math.abs(pt.x - dragState.drawStartX));
        const h = Math.min(page.height - y, Math.abs(pt.y - dragState.drawStartY));
        setDraftRect({ x, y, w, h });
      }
    };

    const handlePointerUp = () => {
      if (dragState.mode === 'move' || dragState.mode === 'resize') {
        if (dragState.elementId) {
          onUpdateElement(dragState.elementId, {}, true);
        }
      } else if (dragState.mode === 'draw') {
        const box = draftRect;
        const clickX = dragState.drawStartX ?? 60;
        const clickY = dragState.drawStartY ?? 60;
        const isTinyClick = !box || (box.w < 10 && box.h < 10);

        const finalX = isTinyClick ? Math.max(12, Math.min(page.width - 180, clickX)) : box.x;
        const finalY = isTinyClick ? Math.max(12, Math.min(page.height - 60, clickY)) : box.y;
        const finalW = isTinyClick
          ? activeTool === 'text'
            ? 190
            : activeTool === 'line'
              ? 180
              : 140
          : Math.max(20, box.w);
        const finalH = isTinyClick
          ? activeTool === 'text'
            ? 36
            : activeTool === 'highlight'
              ? 22
              : activeTool === 'line'
                ? 12
                : 70
          : activeTool === 'line'
            ? Math.max(12, box.h)
            : Math.max(16, box.h);

        let newEl: PdfElement | null = null;
        if (activeTool === 'text') {
          newEl = {
            id: createId('el'),
            type: 'text',
            x: Math.round(finalX),
            y: Math.round(finalY),
            width: Math.round(finalW),
            height: Math.round(finalH),
            opacity: 1,
            text: 'Ketik teks di sini',
            fontFamily: 'Helvetica',
            fontSize: 12,
            fontWeight: 'normal',
            fontStyle: 'normal',
            color: '#0F172A',
            align: 'left',
            backgroundColor: 'transparent',
          };
        } else if (activeTool === 'whiteout') {
          newEl = {
            id: createId('el'),
            type: 'whiteout',
            x: Math.round(finalX),
            y: Math.round(finalY),
            width: Math.round(finalW),
            height: Math.round(finalH),
            opacity: 1,
            fillColor: '#FFFFFF',
          };
        } else if (activeTool === 'highlight') {
          newEl = {
            id: createId('el'),
            type: 'highlight',
            x: Math.round(finalX),
            y: Math.round(finalY),
            width: Math.round(finalW),
            height: Math.round(finalH),
            opacity: 0.38,
            fillColor: '#FDE047',
          };
        } else if (activeTool === 'rect') {
          newEl = {
            id: createId('el'),
            type: 'rect',
            x: Math.round(finalX),
            y: Math.round(finalY),
            width: Math.round(finalW),
            height: Math.round(finalH),
            opacity: 1,
            fillColor: 'transparent',
            strokeColor: '#0F172A',
            strokeWidth: 1.5,
          };
        } else if (activeTool === 'circle') {
          newEl = {
            id: createId('el'),
            type: 'circle',
            x: Math.round(finalX),
            y: Math.round(finalY),
            width: Math.round(finalW),
            height: Math.round(finalH),
            opacity: 1,
            fillColor: 'transparent',
            strokeColor: '#0F172A',
            strokeWidth: 1.5,
          };
        } else if (activeTool === 'line') {
          newEl = {
            id: createId('el'),
            type: 'line',
            x: Math.round(finalX),
            y: Math.round(finalY),
            width: Math.round(finalW),
            height: 14,
            opacity: 1,
            strokeColor: '#0F172A',
            strokeWidth: 2,
          };
        }

        if (newEl) {
          onAddElement(newEl);
          if (newEl.type === 'text') {
            setEditingTextId(newEl.id);
          }
          onSetTool('select');
        }
      }

      setDragState(null);
      setDraftRect(null);
      setSnapGuides({ xCenter: false, yCenter: false });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, draftRect, zoom, page.width, page.height, activeTool, onAddElement, onUpdateElement, onSetTool]);

  const handlePagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== pageRef.current && (e.target as HTMLElement).dataset.canvasBg !== 'true') {
      return;
    }

    setEditingTextId(null);

    if (activeTool === 'select') {
      onSelectElement(null);
      return;
    }

    if (['text', 'whiteout', 'highlight', 'rect', 'circle', 'line'].includes(activeTool)) {
      const pt = toPdfPoint(e.clientX, e.clientY);
      setDragState({
        mode: 'draw',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: pt.x,
        origY: pt.y,
        origW: 0,
        origH: 0,
        drawStartX: pt.x,
        drawStartY: pt.y,
      });
      setDraftRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const handleElementPointerDown = (e: React.PointerEvent, el: PdfElement) => {
    e.stopPropagation();
    if (editingTextId === el.id) return;
    setEditingTextId(null);
    onSelectElement(el.id);

    setDragState({
      mode: 'move',
      elementId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    });
  };

  const handleResizePointerDown = (
    e: React.PointerEvent,
    el: PdfElement,
    handle: ResizeHandle
  ) => {
    e.stopPropagation();
    setDragState({
      mode: 'resize',
      elementId: el.id,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    });
  };

  const scaledW = page.width * zoom;
  const scaledH = page.height * zoom;
  const isDrawingTool = ['text', 'whiteout', 'highlight', 'rect', 'circle', 'line'].includes(activeTool);

  return (
    <div
      className="flex-1 overflow-auto bg-[#E8EBEF] p-8 sm:p-12 flex justify-center items-start"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          setEditingTextId(null);
          onSelectElement(null);
        }
      }}
    >
      <div
        ref={pageRef}
        onPointerDown={handlePagePointerDown}
        className={`relative bg-white shadow-[0_6px_28px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/5 shrink-0 select-none ${
          isDrawingTool ? 'cursor-crosshair' : 'cursor-default'
        }`}
        style={{
          width: `${scaledW}px`,
          height: `${scaledH}px`,
          backgroundColor: page.sourceType === 'blank' ? page.backgroundColor : '#FFFFFF',
        }}
      >
        {/* Background rendered PDF page */}
        {page.renderedImageUrl && (
          <img
            src={page.renderedImageUrl}
            alt="Halaman PDF"
            data-canvas-bg="true"
            draggable={false}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
          />
        )}

        {/* Click catcher layer */}
        <div data-canvas-bg="true" className="absolute inset-0" />

        {/* Alignment snap guides */}
        {snapGuides.xCenter && (
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1/2 w-px bg-red-500/80 pointer-events-none z-40"
          />
        )}
        {snapGuides.yCenter && (
          <div
            aria-hidden="true"
            className="absolute left-0 right-0 top-1/2 h-px bg-red-500/80 pointer-events-none z-40"
          />
        )}

        {/* Elements layer */}
        {page.elements.map((el) => {
          const isSelected = el.id === selectedElementId;
          const isEditing = el.id === editingTextId;
          const left = el.x * zoom;
          const top = el.y * zoom;
          const width = el.width * zoom;
          const height = el.height * zoom;

          return (
            <div
              key={el.id}
              onPointerDown={(e) => handleElementPointerDown(e, el)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (el.type === 'text') {
                  onSelectElement(el.id);
                  setEditingTextId(el.id);
                }
              }}
              style={{
                position: 'absolute',
                left: `${left}px`,
                top: `${top}px`,
                width: `${width}px`,
                height: `${height}px`,
              }}
              className={`group ${
                isSelected ? 'z-30' : 'z-10'
              } ${isEditing ? 'cursor-text' : 'cursor-move'}`}
            >
              {/* Element Content */}
              {el.type === 'text' && (
                <div
                  className="w-full h-full overflow-hidden"
                  style={{
                    opacity: el.opacity ?? 1,
                    backgroundColor:
                      el.backgroundColor && el.backgroundColor !== 'transparent'
                        ? el.backgroundColor
                        : undefined,
                    padding: `${4 * zoom}px`,
                  }}
                >
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={el.text ?? ''}
                      onChange={(e) => onUpdateElement(el.id, { text: e.target.value }, false)}
                      onBlur={() => {
                        setEditingTextId(null);
                        onUpdateElement(el.id, {}, true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingTextId(null);
                          onUpdateElement(el.id, {}, true);
                        }
                      }}
                      className="w-full h-full bg-transparent resize-none border-none outline-none p-0 m-0"
                      style={{
                        fontFamily: getCssFontFamily(el.fontFamily),
                        fontSize: `${(el.fontSize || 12) * zoom}px`,
                        fontWeight: el.fontWeight || 'normal',
                        fontStyle: el.fontStyle || 'normal',
                        color: el.color || '#0F172A',
                        textAlign: el.align || 'left',
                        lineHeight: 1.35,
                      }}
                    />
                  ) : (
                    <div
                      className="w-full h-full whitespace-pre-wrap break-words"
                      style={{
                        fontFamily: getCssFontFamily(el.fontFamily),
                        fontSize: `${(el.fontSize || 12) * zoom}px`,
                        fontWeight: el.fontWeight || 'normal',
                        fontStyle: el.fontStyle || 'normal',
                        color: el.color || '#0F172A',
                        textAlign: el.align || 'left',
                        lineHeight: 1.35,
                      }}
                    >
                      {el.text || ''}
                    </div>
                  )}
                </div>
              )}

              {el.type === 'whiteout' && (
                <div
                  className="w-full h-full"
                  style={{
                    backgroundColor: el.fillColor || '#FFFFFF',
                    opacity: el.opacity ?? 1,
                  }}
                />
              )}

              {el.type === 'highlight' && (
                <div
                  className="w-full h-full"
                  style={{
                    backgroundColor: el.fillColor || '#FDE047',
                    opacity: el.opacity ?? 0.38,
                  }}
                />
              )}

              {(el.type === 'rect' || el.type === 'circle') && (
                <div
                  className="w-full h-full"
                  style={{
                    backgroundColor:
                      el.fillColor && el.fillColor !== 'transparent' ? el.fillColor : 'transparent',
                    border:
                      el.strokeColor && el.strokeColor !== 'transparent' && (el.strokeWidth ?? 0) > 0
                        ? `${(el.strokeWidth || 1) * zoom}px solid ${el.strokeColor}`
                        : 'none',
                    borderRadius: el.type === 'circle' ? '9999px' : undefined,
                    opacity: el.opacity ?? 1,
                  }}
                />
              )}

              {el.type === 'line' && (
                <div className="w-full h-full flex items-center">
                  <div
                    className="w-full"
                    style={{
                      height: `${Math.max(1, (el.strokeWidth || 2) * zoom)}px`,
                      backgroundColor: el.strokeColor || '#0F172A',
                      opacity: el.opacity ?? 1,
                    }}
                  />
                </div>
              )}

              {(el.type === 'image' || el.type === 'signature') && el.dataUrl && (
                <img
                  src={el.dataUrl}
                  alt={el.type === 'signature' ? 'Tanda Tangan' : 'Gambar'}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none select-none"
                  style={{ opacity: el.opacity ?? 1 }}
                />
              )}

              {/* Selection Outline & Resize Handles */}
              {isSelected && !isEditing && (
                <div className="absolute inset-0 border border-red-600 pointer-events-none">
                  {(['nw', 'ne', 'sw', 'se'] as ResizeHandle[]).map((handle) => {
                    const posClass =
                      handle === 'nw'
                        ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                        : handle === 'ne'
                          ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                          : handle === 'sw'
                            ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                            : '-bottom-1.5 -right-1.5 cursor-nwse-resize';

                    return (
                      <div
                        key={handle}
                        onPointerDown={(e) => handleResizePointerDown(e, el, handle)}
                        className={`pointer-events-auto absolute w-3 h-3 bg-white border-2 border-red-600 rounded-xs ${posClass}`}
                      />
                    );
                  })}

                  <div
                    onPointerDown={(e) => handleResizePointerDown(e, el, 'e')}
                    className="pointer-events-auto absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-4 bg-white border border-red-600 rounded-xs cursor-ew-resize"
                  />
                  <div
                    onPointerDown={(e) => handleResizePointerDown(e, el, 'w')}
                    className="pointer-events-auto absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-4 bg-white border border-red-600 rounded-xs cursor-ew-resize"
                  />
                  {el.type !== 'line' && (
                    <>
                      <div
                        onPointerDown={(e) => handleResizePointerDown(e, el, 'n')}
                        className="pointer-events-auto absolute left-1/2 -top-1 -translate-x-1/2 w-4 h-2 bg-white border border-red-600 rounded-xs cursor-ns-resize"
                      />
                      <div
                        onPointerDown={(e) => handleResizePointerDown(e, el, 's')}
                        className="pointer-events-auto absolute left-1/2 -bottom-1 -translate-x-1/2 w-4 h-2 bg-white border border-red-600 rounded-xs cursor-ns-resize"
                      />
                    </>
                  )}
                </div>
              )}

              {/* Subtle hover ring when not selected */}
              {!isSelected && (
                <div className="absolute inset-0 border border-transparent group-hover:border-slate-400/70 pointer-events-none" />
              )}
            </div>
          );
        })}

        {/* Active drag-draw marquee */}
        {draftRect && (
          <div
            className="absolute border border-dashed border-red-600 bg-red-500/10 pointer-events-none z-40"
            style={{
              left: `${draftRect.x * zoom}px`,
              top: `${draftRect.y * zoom}px`,
              width: `${draftRect.w * zoom}px`,
              height: `${draftRect.h * zoom}px`,
            }}
          />
        )}
      </div>
    </div>
  );
};
