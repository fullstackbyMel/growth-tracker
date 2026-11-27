import { useCallback, useState } from "react";

// Like useState, but the value survives page reloads (in THIS browser only).
export default function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? initial : JSON.parse(stored);
    } catch {
      return initial; // storage blocked, or the stored text was corrupted
    }
  });

  const update = useCallback(
    (next) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Private mode or a full disk: the value still works until reload.
      }
    },
    [key]
  );

  return [value, update];
}