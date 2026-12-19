export type AppTab = 'editor' | 'templates' | 'merge' | 'saved';

export type PageSizePreset = 'A4' | 'Letter' | 'Legal' | 'F4';

export type Orientation = 'portrait' | 'landscape';

export type FontFamily = 'Helvetica' | 'TimesRoman' | 'Courier';

export type TextAlign = 'left' | 'center' | 'right';

export type ToolMode =
  | 'select'
  | 'text'
  | 'whiteout'
  | 'highlight'
  | 'rect'
  | 'circle'
  | 'line'
  | 'image'
  | 'signature';

export type ElementType =
  | 'text'
  | 'whiteout'
  | 'highlight'
  | 'rect'
  | 'circle'
  | 'line'
  | 'image'
  | 'signature';

export interface PdfElement {
  id: string;
  type: ElementType;
  x: number; // PDF points from left
  y: number; // PDF points from top
  width: number; // PDF points
  height: number; // PDF points
  opacity: number; // 0 to 1
  // Text properties
  text?: string;
  fontFamily?: FontFamily;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  color?: string;
  align?: TextAlign;
  backgroundColor?: string;
  // Shape properties
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  // Image / Signature properties
  dataUrl?: string;
}

export interface PdfPage {
  id: string;
  width: number; // visual width in PDF points
  height: number; // visual height in PDF points
  rotation: 0 | 90 | 180 | 270; // user-added clockwise rotation
  backgroundColor: string;
  sourceType: 'blank' | 'imported';
  sourcePdfId?: string;
  sourcePageIndex?: number;
  intrinsicRotation?: number;
  renderedImageUrl?: string;
  extractedText?: string;
  elements: PdfElement[];
}

export interface PdfDocumentState {
  id: string;
  title: string;
  author: string;
  pages: PdfPage[];
  updatedAt: number;
}

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string;
  createdAt: number;
}

export interface SavedDraftSummary {
  id: string;
  title: string;
  author: string;
  pageCount: number;
  updatedAt: number;
  hasImportedPdf: boolean;
  document: PdfDocumentState;
  embeddedSources?: Record<string, string>; // base64 encoded PDFs when under localStorage limit
}

export interface AiProviderConfig {
  provider: 'gemini' | 'local';
  localBaseUrl: string;
  localModel: string;
  localSupportsVision: boolean;
  localDirectBrowser: boolean;
}

export const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: 'gemini',
  localBaseUrl: 'http://127.0.0.1:8080',
  localModel: 'local-model',
  localSupportsVision: false,
  localDirectBrowser: false,
};

export const PAGE_PRESETS: Record<
  PageSizePreset,
  { label: string; width: number; height: number; detail: string }
> = {
  A4: { label: 'A4', width: 595.28, height: 841.89, detail: '210 × 297 mm' },
  Letter: { label: 'Letter', width: 612, height: 792, detail: '8.5 × 11 in' },
  Legal: { label: 'Legal', width: 612, height: 1008, detail: '8.5 × 14 in' },
  F4: { label: 'F4 / Folio', width: 612, height: 936, detail: '215 × 330 mm' },
};
