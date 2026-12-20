export type NodeType =
  | 'DOCUMENT'
  | 'CANVAS'
  | 'FRAME'
  | 'GROUP'
  | 'COMPONENT'
  | 'INSTANCE'
  | 'RECTANGLE'
  | 'ELLIPSE'
  | 'TEXT'
  | 'VECTOR'
  | 'LINE';

export type UnitMode = 'px' | 'rem';
export type CodeFormat = 'css' | 'tailwind' | 'jsx' | 'flutter' | 'swiftui';

export interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ColorValue {
  hex: string;
  rgba: string;
  opacity: number;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
}

export interface LayoutProps {
  mode: 'NONE' | 'HORIZONTAL' | 'VERTICAL';
  gap: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  alignItems?: 'MIN' | 'CENTER' | 'MAX' | 'STRETCH';
  justifyContent?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN';
}

export interface ShadowEffect {
  type: 'DROP_SHADOW' | 'INNER_SHADOW';
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

export interface DesignNode {
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  bounds: BoxRect;
  fills: ColorValue[];
  strokes: { color: ColorValue; width: number }[];
  cornerRadius?: number | [number, number, number, number];
  opacity: number;
  characters?: string;
  textStyle?: TextStyle;
  layout?: LayoutProps;
  effects?: ShadowEffect[];
  exportable?: boolean;
  imageUrl?: string;
  imageRef?: string;
  frameRenderUrl?: string;
  clipsContent?: boolean;
  rotation?: number;
  readyForDev?: boolean;
  children: DesignNode[];
}

export interface DesignPage {
  id: string;
  name: string;
  root: DesignNode;
}

export interface DesignTokenSet {
  colors: { name: string; hex: string; rgba: string }[];
  typography: { name: string; style: TextStyle }[];
  radii: number[];
}

export interface DesignDocument {
  id: string;
  name: string;
  source: 'demo' | 'figma-api' | 'json' | 'fig-file' | 'website';
  fileKey?: string;
  lastModified?: string;
  root: DesignNode;
  pages?: DesignPage[];
  activePageId?: string;
  tokens: DesignTokenSet;
}

export interface MeasurementLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distance: number;
  orientation: 'horizontal' | 'vertical';
}

export interface MeasurementResult {
  lines: MeasurementLine[];
  targetBounds: BoxRect;
}

export interface ContrastResult {
  ratio: number;
  aa: boolean;
  aaa: boolean;
}
