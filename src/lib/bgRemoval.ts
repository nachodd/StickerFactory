import type { Config } from '@imgly/background-removal';
import { t } from '../i18n';

export type ProgressFn = (label: string, fraction: number) => void;

/**
 * Quita el fondo dentro del navegador. La primera vez descarga el modelo (~40 MB)
 * y queda en caché del navegador. La foto nunca sale de la computadora.
 */
export async function removeBackgroundLocal(input: Blob, onProgress?: ProgressFn): Promise<Blob> {
  const { removeBackground } = await import('@imgly/background-removal');
  const config: Config = {
    model: 'isnet_fp16',
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      const label = key.startsWith('fetch') ? t.cutout.downloadingModel : t.cutout.cutting;
      onProgress?.(label, total ? current / total : 0);
    },
  };
  return removeBackground(input, config);
}
