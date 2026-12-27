import { useEffect, useState } from "react";

type AsyncState<T> = { status: "loading" | "error"; data?: undefined } | { status: "ready"; data: T };

/**
 * Runs load() once when the component mounts. Give the component a key to
 * load again with different inputs.
 */
export function useAsync<T>(load: () => Promise<T>): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });
  const [initialLoad] = useState(() => load);

  useEffect(() => {
    let cancelled = false;
    initialLoad().then(
      (data) => {
        if (!cancelled) setState({ status: "ready", data });
      },
      (error: unknown) => {
        console.error(error);
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [initialLoad]);

  return state;
}
