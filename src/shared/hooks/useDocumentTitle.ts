import { useEffect } from "react";

export function useDocumentTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} · Brightside Finance` : "Brightside Finance";
    return () => {
      document.title = prev;
    };
  }, [title]);
}
