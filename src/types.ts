export type PropValue = string | number | boolean;

export interface Transform {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

/** Un elemento colocado en el sticker: un accesorio SVG de la librería o una imagen subida. */
export interface Layer extends Transform {
  id: string;
  /** 'svg' = accesorio de la librería; 'image' = PNG propio */
  type: 'svg' | 'image';
  /** id del accesorio en la librería (si type === 'svg') o id del PNG propio */
  ref: string;
  props: Record<string, PropValue>;
  /** Detrás de la cara (ej. moño grande atrás) */
  behind?: boolean;
}

export type BackgroundKind = 'none' | 'circle';

export interface BorderSettings {
  /** Grosor del borde principal (px de diseño) */
  width: number;
  color: string;
  /** Suavizado: rellena huecos y redondea el contorno */
  smooth: number;
  /** Segundo contorno, por fuera del principal */
  outlineWidth: number;
  outlineColor: string;
  /** Sombra suave (solo visual / WhatsApp) */
  shadow: boolean;
}

export interface BackgroundSettings {
  kind: BackgroundKind;
  color: string;
  radius: number;
  /** Decoración del círculo encendida (se llama "confetti" por compatibilidad) */
  confetti: boolean;
  confettiSeed: number;
  /** Motivo de la decoración (sin valor = confeti) */
  pattern?: BackdropPattern;
  /** Paleta de la decoración (sin valor = pastel) */
  palette?: BackdropPalette;
  /** Color único, cuando palette === 'color' */
  patternColor?: string;
  /** Cantidad de piezas */
  patternCount?: number;
  /** Tamaño de las piezas, en % */
  patternSize?: number;
}

export type BackdropPattern =
  | 'confeti'
  | 'flores'
  | 'estrellas'
  | 'destellos'
  | 'corazones'
  | 'lunares'
  | 'burbujas'
  | 'mariposas'
  | 'notas'
  | 'mezcla';

export type BackdropPalette = 'pastel' | 'arcoiris' | 'dorado' | 'frio' | 'color';

export interface Design {
  faceSrc: string | null; // dataURL PNG con transparencia
  faceSize: { w: number; h: number };
  face: Transform;
  layers: Layer[];
  border: BorderSettings;
  background: BackgroundSettings;
}

export interface SavedSticker {
  id: string;
  name: string;
  createdAt: number;
  /** PNG renderizado con borde, alta resolución */
  png: Blob;
  widthPx: number;
  heightPx: number;
  design: Design;
}

export interface CustomAccessory {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}
