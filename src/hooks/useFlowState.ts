import { useState, useEffect, useRef, useCallback } from 'react';
import { Studio } from '../studioApi';
type Updater<T> = T | ((prev: T) => T);
export function useFlowState<T>(
  key: string,
  defaultValue: T,
  isValid: (raw: unknown) => raw is T,
): [T, (value: Updater<T>) => void, boolean] {
  const [state, setState] = useState<T>(defaultValue);
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef(defaultValue);
  const hydratedRef = useRef(false);
  const keyRef = useRef(key);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!pending.current) return;
    try {
      Studio.storage.setItem(keyRef.current, pending.current.value);
      pending.current = null;
    } catch (error) {
      window.dispatchEvent(new CustomEvent('studio:storage-error', {
        detail: `Не удалось сохранить проект. ${error instanceof Error ? error.message : ''}`,
      }));
    }
  }, []);
  useEffect(() => {
    keyRef.current = key;
    try {
      const saved = Studio.storage.getItem(key);
      const next = isValid(saved) ? saved : defaultValue;
      stateRef.current = next;
      setState(next);
    } catch {
      stateRef.current = defaultValue;
      setState(defaultValue);
    }
    hydratedRef.current = true;
    setHydrated(true);
    return () => {
      flush();
      hydratedRef.current = false;
    };
  }, [key, defaultValue, isValid, flush]);
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flush]);
  const setValue = useCallback(
    (value: Updater<T>) => {
      const next = typeof value === 'function' ? (value as (previous: T) => T)(stateRef.current) : value;
      stateRef.current = next;
      setState(next);
      if (hydratedRef.current) {
        pending.current = { value: next };
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 250);
      }
    },
    [flush],
  );
  return [state, setValue, hydrated];
}
