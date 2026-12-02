import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { EXPORT_PIXEL_RATIO } from '../utils/exportSpecs';

export type SaveResult = 'saved' | 'denied' | 'error';

export interface CaptureSize {
  width: number;
  height: number;
}

/**
 * Captura la vista referenciada como PNG temporal y devuelve su URI local.
 * Con `size` (puntos lógicos) la salida mide `size × pixelRatio` px, sin depender de la pantalla;
 * por defecto usa `pixelRatio = 3` para garantizar nitidez de imprenta (~300 DPI).
 */
export async function captureViewAsImage(
  viewRef: RefObject<View | null>,
  size?: CaptureSize,
  pixelRatio = EXPORT_PIXEL_RATIO,
): Promise<string> {
  if (!viewRef.current) throw new Error('La vista a exportar no está disponible.');
  return captureRef(viewRef, {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    ...(size ? { width: Math.round(size.width * pixelRatio), height: Math.round(size.height * pixelRatio) } : {}),
  });
}

/** Abre la hoja nativa de compartir. Devuelve false si el dispositivo no la soporta. */
export async function sharePostcardImage(imageUri: string, dialogTitle = 'Compartir PostMark'): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(imageUri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
  return true;
}

/** Guarda una o más imágenes en el carrete en máxima calidad solicitando permiso una sola vez. */
export async function saveImagesToPhotoLibrary(imageUris: string[]): Promise<SaveResult> {
  if (imageUris.length === 0) return 'error';
  try {
    const permission = await MediaLibrary.requestPermissionsAsync(true);
    if (!permission.granted) return 'denied';
    for (const uri of imageUris) {
      await MediaLibrary.createAssetAsync(uri);
    }
    return 'saved';
  } catch {
    return 'error';
  }
}

/** Guarda una imagen en el carrete; solo pide permiso de escritura. */
export const saveToPhotoLibrary = (imageUri: string): Promise<SaveResult> =>
  saveImagesToPhotoLibrary([imageUri]);

export const discardTempImage = (uri: string): Promise<void> =>
  FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
