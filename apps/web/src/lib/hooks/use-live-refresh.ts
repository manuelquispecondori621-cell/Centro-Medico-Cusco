'use client';

import * as React from 'react';

interface UseLiveRefreshOptions {
  /** Si es false (ej. hay un formulario, modal o editor abierto), pausa por completo el auto-refresco. */
  enabled: boolean;
  /** Intervalo en milisegundos (por defecto 12s). */
  intervalMs?: number;
}

/**
 * Auto-refresca silenciosamente listas operativas en segundo plano sin perder progreso de formularios:
 * - Se pausa automáticamente cuando `enabled` es false (modal/edición abierta).
 * - Se pausa automáticamente cuando la pestaña está oculta (`document.visibilityState !== 'visible'`).
 * - Al volver a la pestaña, refresca de inmediato si no hay nada en edición.
 */
export function useLiveRefresh(
  onRefresh: () => void | Promise<void>,
  { enabled, intervalMs = 12_000 }: UseLiveRefreshOptions,
): void {
  const callbackRef = React.useRef(onRefresh);
  callbackRef.current = onRefresh;

  React.useEffect(() => {
    if (!enabled) return;

    const triggerIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void callbackRef.current();
    };

    const timer = window.setInterval(triggerIfVisible, intervalMs);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void callbackRef.current();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, intervalMs]);
}
