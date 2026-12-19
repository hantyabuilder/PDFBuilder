import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Trash2, Type, X } from 'lucide-react';
import type { SavedSignature } from '@/src/types/pdf';
import { createId } from '@/src/utils/pdfRenderer';

interface SignatureModalProps {
  isOpen: boolean;
  savedSignatures: SavedSignature[];
  onClose: () => void;
  onInsertSignature: (dataUrl: string) => void;
  onSaveSignature: (sig: SavedSignature) => void;
  onDeleteSavedSignature: (id: string) => void;
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  savedSignatures,
  onClose,
  onInsertSignature,
  onSaveSignature,
  onDeleteSavedSignature,
}) => {
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [inkColor, setInkColor] = useState('#0F172A');
  const [penWidth, setPenWidth] = useState(3);
  const [typedName, setTypedName] = useState('');
  const [hasStroke, setHasStroke] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!isOpen || mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    isDrawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = penWidth;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const trimTransparentCanvas = (sourceCanvas: HTMLCanvasElement): string => {
    const ctx = sourceCanvas.getContext('2d');
    if (!ctx) return sourceCanvas.toDataURL('image/png');
    const { width, height } = sourceCanvas;
    const imgData = ctx.getImageData(0, 0, width, height).data;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = imgData[(y * width + x) * 4 + 3];
        if (alpha > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return sourceCanvas.toDataURL('image/png');
    }

    const pad = 12;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(width - cropX, maxX - minX + pad * 2);
    const cropH = Math.min(height - cropY, maxY - minY + pad * 2);

    const out = document.createElement('canvas');
    out.width = cropW;
    out.height = cropH;
    const outCtx = out.getContext('2d');
    outCtx?.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    return out.toDataURL('image/png');
  };

  const generateTypedSignaturePng = (): string => {
    const temp = document.createElement('canvas');
    temp.width = 640;
    temp.height = 200;
    const ctx = temp.getContext('2d')!;
    ctx.clearRect(0, 0, temp.width, temp.height);
    ctx.fillStyle = inkColor;
    ctx.font = 'italic 62px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName.trim(), temp.width / 2, temp.height / 2);
    return trimTransparentCanvas(temp);
  };

  const handleConfirm = (shouldSave: boolean) => {
    let dataUrl = '';
    if (mode === 'draw') {
      if (!canvasRef.current || !hasStroke) return;
      dataUrl = trimTransparentCanvas(canvasRef.current);
    } else {
      if (!typedName.trim()) return;
      dataUrl = generateTypedSignaturePng();
    }

    if (shouldSave) {
      onSaveSignature({
        id: createId('sig'),
        label: mode === 'type' ? typedName.trim() : `Tanda Tangan ${savedSignatures.length + 1}`,
        dataUrl,
        createdAt: Date.now(),
      });
    }

    onInsertSignature(dataUrl);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 font-display">
            Buat & Sisipkan Tanda Tangan
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode Tabs */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('draw')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === 'draw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Gambar Bebas</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('type')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === 'type' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>Ketik Nama</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {['#0F172A', '#1D4ED8', '#B91C1C'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setInkColor(hex)}
                  className={`w-5 h-5 rounded-full border cursor-pointer ${
                    inkColor === hex ? 'ring-2 ring-offset-1 ring-slate-900' : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={`Warna tinta ${hex}`}
                />
              ))}
            </div>
          </div>

          {mode === 'draw' ? (
            <div className="space-y-2">
              <div className="relative border border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={680}
                  height={240}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-44 touch-none cursor-crosshair block"
                />
                {!hasStroke && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs text-slate-400">
                    Gambar tanda tangan Anda di area ini
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span>Ketebalan:</span>
                  <input
                    type="range"
                    min={1.5}
                    max={6}
                    step={0.5}
                    value={penWidth}
                    onChange={(e) => setPenWidth(Number(e.target.value))}
                    className="w-24 accent-red-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Bersihkan</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Ketik nama lengkap Anda..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-500"
              />
              <div className="h-32 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-center px-4">
                <span
                  className="text-4xl italic select-none truncate max-w-full"
                  style={{
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    color: inkColor,
                  }}
                >
                  {typedName || 'Pratinjau Tanda Tangan'}
                </span>
              </div>
            </div>
          )}

          {/* Saved signatures */}
          {savedSignatures.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <p className="text-xs font-medium text-slate-600">Tanda Tangan Tersimpan</p>
              <div className="grid grid-cols-3 gap-2 max-h-28 overflow-y-auto">
                {savedSignatures.map((sig) => (
                  <div
                    key={sig.id}
                    className="group relative border border-slate-200 rounded-lg p-2 bg-white hover:border-red-500 flex items-center justify-center h-16"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onInsertSignature(sig.dataUrl);
                        onClose();
                      }}
                      className="w-full h-full flex items-center justify-center cursor-pointer"
                    >
                      <img
                        src={sig.dataUrl}
                        alt={sig.label}
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedSignature(sig.id)}
                      title="Hapus"
                      className="absolute top-1 right-1 p-0.5 rounded bg-white/90 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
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
            type="button"
            disabled={mode === 'draw' ? !hasStroke : !typedName.trim()}
            onClick={() => handleConfirm(true)}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 rounded-lg cursor-pointer disabled:cursor-default"
          >
            Simpan & Sisipkan
          </button>
          <button
            type="button"
            disabled={mode === 'draw' ? !hasStroke : !typedName.trim()}
            onClick={() => handleConfirm(false)}
            className="px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-40 rounded-lg cursor-pointer disabled:cursor-default"
          >
            Sisipkan Sekali
          </button>
        </div>
      </div>
    </div>
  );
};
