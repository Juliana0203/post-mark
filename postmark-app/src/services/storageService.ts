import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import type { PostmarkStyle, StampItem, StampPatch } from '../types/stamp';

const STORAGE_KEY = '@postmark_stamps';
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
  if (value.note !== undefined && typeof value.note !== 'string') return false;
  if (value.needsGeocoding !== undefined && typeof value.needsGeocoding !== 'boolean') return false;
  if (value.postmarkStyle !== undefined && !isValidPostmarkStyle(value.postmarkStyle)) return false;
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

    const item: StampItem = { ...stamp, id, imageUri: destination };
    try {
      await writeAll([item, ...(await readAll())]);
    } catch (error) {
      await FileSystem.deleteAsync(destination, { idempotent: true });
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

export const updateStampNote = (id: string, note: string): Promise<void> => updateStamp(id, { note });

export function deleteStamp(id: string): Promise<void> {
  return serialized(async () => {
    const stamps = await readAll();
    const target = stamps.find((s) => s.id === id);
    await writeAll(stamps.filter((s) => s.id !== id));
    if (target) await FileSystem.deleteAsync(target.imageUri, { idempotent: true }).catch(() => undefined);
  });
}
