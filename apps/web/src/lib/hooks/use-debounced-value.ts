'use client';

import * as React from 'react';

/**
 * Devuelve `value` con retraso. Sirve para búsquedas "mientras escribe":
 * se consulta al API pocos milisegundos después de la última tecla.
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
