import { useEffect } from "react";

/** For pages whose title is only known in the browser. */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} | Folio`;
  }, [title]);
}
