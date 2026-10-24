import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export type ApiData<T> =
  | { status: 'loading'; data: undefined }
  | { status: 'ready'; data: T }
  | { status: 'failed'; data: undefined };

const loading = { status: 'loading', data: undefined } as const;

/**
 * Data of a Management panel from the API: loading, ready or failed. It loads again when `key`
 * changes (e.g. another project or period); `reload` after a change, `set` when a call already
 * answered with the new data.
 */
export function useApiData<T>(key: string, load: () => Promise<T>) {
  // The answer remembers which key it belongs to; an answer for another key reads as loading.
  const [state, setState] = useState<ApiData<T> & { key: string | null }>({
    ...loading,
    key: null,
  });
  const latest = useRef(load);
  useLayoutEffect(() => {
    latest.current = load;
  });

  useEffect(() => {
    let current = true;
    latest.current().then(
      (data) => {
        if (current) setState({ status: 'ready', data, key });
      },
      () => {
        if (current) setState({ status: 'failed', data: undefined, key });
      },
    );
    return () => {
      current = false;
    };
  }, [key]);

  const reload = useCallback(async () => {
    try {
      setState({ status: 'ready', data: await latest.current(), key });
    } catch {
      setState({ status: 'failed', data: undefined, key });
    }
  }, [key]);

  const set = useCallback((data: T) => setState({ status: 'ready', data, key }), [key]);
  const shown: ApiData<T> = state.key === key ? state : loading;
  return { ...shown, reload, set };
}
