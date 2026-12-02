import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { PostmarkStyle, StampItem, StampPatch } from '../types/stamp';

const STORAGE_KEY = '@postmark_stamps';
const THUMBNAIL_WIDTH = 400;
const VALID_STYLES = new Set<PostmarkStyle>(['classic', 'customs', 'airmail']);

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidPostmarkStyle(value: unknown): value is PostmarkStyle {
  return typeof value === 'string' && VALID_STYLES.has(value as PostmarkStyle);
}

function isValidWeather(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.temp === 'number' &&
    Number.isFinite(value.temp) &&
    typeof value.label === 'string' &&
    typeof value.code === 'number' &&
    Number.isFinite(value.code)
  );
}

/** Valida en runtime un registro leído desde AsyncStorage para tolerar datos corruptos o antiguos. */
function isValidStampItem(value: unknown): value is StampItem {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.timestamp !== 'string' ||
    typeof value.imageUri !== 'string' ||
    typeof value.isFavorite !== 'boolean'
  ) {
    return false;
  }
  if (!isRecord(value.location)) return false;
  const loc = value.location;
  if (
    typeof loc.latitude !== 'number' ||
    !Number.isFinite(loc.latitude) ||
    typeof loc.longitude !== 'number' ||
    !Number.isFinite(loc.longitude) ||
    typeof loc.city !== 'string' ||
    typeof loc.country !== 'string'
  ) {
    return false;
  }
  if (value.thumbnailUri !== undefined && typeof value.thumbnailUri !== 'string') return false;
  if (value.note !== undefined && typeof value.note !== 'string') return false;
  if (value.needsGeocoding !== undefined && typeof value.needsGeocoding !== 'boolean') return false;
  if (value.postmarkStyle !== undefined && !isValidPostmarkStyle(value.postmarkStyle)) return false;
  if (value.weather !== undefined && !isValidWeather(value.weather)) return false;
  if (value.audioUri !== undefined && typeof value.audioUri !== 'string') return false;
  if (
    value.audioDurationMs !== undefined &&
    (typeof value.audioDurationMs !== 'number' || !Number.isFinite(value.audioDurationMs) || value.audioDurationMs < 0)
  ) {
    return false;
  }
  if (
    value.waveformSamples !== undefined &&
    (!Array.isArray(value.waveformSamples) ||
      value.waveformSamples.some((sample) => typeof sample !== 'number' || !Number.isFinite(sample)))
  ) {
    return false;
  }
  return true;
}

/** Extrae una extensión segura del nombre de archivo de un URI; cae a 'jpg'. */
function extractImageExtension(uri: string): string {
  const clean = uri.split(/[?#]/)[0];
  const fileName = clean.slice(clean.lastIndexOf('/') + 1);
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return 'jpg';
  const ext = fileName.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : 'jpg';
}

/** Genera una miniatura JPEG ligera para evitar cargar fotos de cámara completas en listas y pines. */
async function generateThumbnail(sourceUri: string, destination: string): Promise<string | undefined> {
  try {
    const context = ImageManipulator.manipulate(sourceUri);
    try {
      context.resize({ width: THUMBNAIL_WIDTH });
      const rendered = await context.renderAsync();
      try {
        const saved = await rendered.saveAsync({ compress: 0.72, format: SaveFormat.JPEG });
        await FileSystem.moveAsync({ from: saved.uri, to: destination });
        return destination;
      } finally {
        rendered.release();
      }
    } finally {
      context.release();
    }
  } catch {
    return undefined;
  }
}

// Las escrituras (leer-modificar-guardar) se encadenan para no pisarse entre sí.
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<StampItem[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidStampItem) : [];
  } catch {
    return [];
  }
}

const writeAll = (stamps: StampItem[]) => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stamps));

/** Más recientes primero. */
export const getAllStamps = (): Promise<StampItem[]> => readAll();

export function saveStamp(stamp: Omit<StampItem, 'id'>): Promise<StampItem> {
  return serialized(async () => {
    const docDir = FileSystem.documentDirectory;
    if (!docDir) throw new Error('El directorio de documentos no está disponible.');

    const id = newId();
    const dir = `${docDir}stamps/`;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    const ext = extractImageExtension(stamp.imageUri);
    const destination = `${dir}${id}.${ext}`;
    await FileSystem.copyAsync({ from: stamp.imageUri, to: destination });

    const thumbnailDestination = `${dir}${id}_thumb.jpg`;
    const thumbnailUri = await generateThumbnail(destination, thumbnailDestination);

    const item: StampItem = { ...stamp, id, imageUri: destination, thumbnailUri };
    try {
      await writeAll([item, ...(await readAll())]);
    } catch (error) {
      await FileSystem.deleteAsync(destination, { idempotent: true });
      if (thumbnailUri) await FileSystem.deleteAsync(thumbnailUri, { idempotent: true });
      throw error;
    }
    return item;
  });
}

export function updateStamp(id: string, patch: StampPatch): Promise<void> {
  return serialized(async () => {
    const stamps = await readAll();
    await writeAll(stamps.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  });
}

export function deleteStamp(id: string): Promise<void> {
  return serialized(async () => {
    const stamps = await readAll();
    const target = stamps.find((s) => s.id === id);
    await writeAll(stamps.filter((s) => s.id !== id));
    if (target) {
      await FileSystem.deleteAsync(target.imageUri, { idempotent: true }).catch(() => undefined);
      if (target.thumbnailUri) {
        await FileSystem.deleteAsync(target.thumbnailUri, { idempotent: true }).catch(() => undefined);
      }
      if (target.audioUri) {
        await FileSystem.deleteAsync(target.audioUri, { idempotent: true }).catch(() => undefined);
      }
    }
  });
}
