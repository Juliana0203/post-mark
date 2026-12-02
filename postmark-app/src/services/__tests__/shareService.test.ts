import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { PRINT_EXPORT_SIZE } from '../../utils/exportSpecs';
import { captureViewAsImage, saveImagesToPhotoLibrary, sharePostcardImage } from '../shareService';

jest.mock('expo-file-system/legacy', () => ({
  deleteAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(),
  createAssetAsync: jest.fn(() => Promise.resolve({ id: 'asset-1' })),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(() => Promise.resolve('file:///tmp/export.png')),
}));

describe('shareService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('captura a 3x por defecto (1800×1200 px para impresión 6×4" a 300 DPI)', async () => {
    const viewRef = { current: {} as View } as RefObject<View | null>;
    const uri = await captureViewAsImage(viewRef, PRINT_EXPORT_SIZE);

    expect(uri).toBe('file:///tmp/export.png');
    expect(captureRef).toHaveBeenCalledWith(viewRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
      width: 1800,
      height: 1200,
    });
  });

  it('guarda múltiples caras en Fotos pidiendo permiso de escritura una sola vez', async () => {
    (MediaLibrary.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: true });

    const res = await saveImagesToPhotoLibrary(['file:///tmp/front.png', 'file:///tmp/back.png']);

    expect(res).toBe('saved');
    expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(true);
    expect(MediaLibrary.createAssetAsync).toHaveBeenCalledTimes(2);
    expect(MediaLibrary.createAssetAsync).toHaveBeenNthCalledWith(1, 'file:///tmp/front.png');
    expect(MediaLibrary.createAssetAsync).toHaveBeenNthCalledWith(2, 'file:///tmp/back.png');
  });

  it('devuelve denied si el usuario rechaza acceso a Fotos', async () => {
    (MediaLibrary.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    await expect(saveImagesToPhotoLibrary(['file:///tmp/front.png'])).resolves.toBe('denied');
    expect(MediaLibrary.createAssetAsync).not.toHaveBeenCalled();
  });

  it('abre la hoja nativa de compartir cuando Sharing está disponible', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(true);
    await expect(sharePostcardImage('file:///tmp/social.png', 'Compartir postal')).resolves.toBe(true);
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/social.png', {
      mimeType: 'image/png',
      dialogTitle: 'Compartir postal',
      UTI: 'public.png',
    });
  });
});
