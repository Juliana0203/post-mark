import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onGeocodingUpdated, startOfflineGeocoding } from '../services/offlineQueueService';
import { deleteStamp, getAllStamps, saveStamp, updateStamp } from '../services/storageService';
import type { StampItem, StampPatch } from '../types/stamp';

interface StampsContextValue {
  stamps: StampItem[];
  loading: boolean;
  pendingGeocodingCount: number;
  refreshStamps: () => Promise<void>;
  collectStamp: (stamp: Omit<StampItem, 'id'>) => Promise<StampItem>;
  patchStamp: (id: string, patch: StampPatch) => Promise<void>;
  removeStamp: (id: string) => Promise<void>;
}

const StampsContext = createContext<StampsContextValue | null>(null);

export function StampsProvider({ children }: { children: ReactNode }) {
  const [stamps, setStamps] = useState<StampItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshStamps = useCallback(async () => {
    try {
      const items = await getAllStamps();
      setStamps(items);
    } catch {
      // Mantiene el estado actual si falla la lectura.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getAllStamps()
      .then((items) => {
        if (!cancelled) setStamps(items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const stopQueue = startOfflineGeocoding();
    const offUpdate = onGeocodingUpdated(() => {
      void refreshStamps();
    });
    return () => {
      cancelled = true;
      stopQueue();
      offUpdate();
    };
  }, [refreshStamps]);

  const collectStamp = useCallback(async (input: Omit<StampItem, 'id'>): Promise<StampItem> => {
    const item = await saveStamp(input);
    setStamps((prev) => [item, ...prev]);
    return item;
  }, []);

  const patchStamp = useCallback(async (id: string, patch: StampPatch): Promise<void> => {
    setStamps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    await updateStamp(id, patch);
  }, []);

  const removeStamp = useCallback(async (id: string): Promise<void> => {
    await deleteStamp(id);
    setStamps((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const pendingGeocodingCount = useMemo(
    () => stamps.reduce((total, s) => (s.needsGeocoding ? total + 1 : total), 0),
    [stamps],
  );

  const value = useMemo<StampsContextValue>(
    () => ({ stamps, loading, pendingGeocodingCount, refreshStamps, collectStamp, patchStamp, removeStamp }),
    [stamps, loading, pendingGeocodingCount, refreshStamps, collectStamp, patchStamp, removeStamp],
  );

  return <StampsContext.Provider value={value}>{children}</StampsContext.Provider>;
}

export function useStamps(): StampsContextValue {
  const ctx = useContext(StampsContext);
  if (!ctx) throw new Error('useStamps debe utilizarse dentro de StampsProvider.');
  return ctx;
}
