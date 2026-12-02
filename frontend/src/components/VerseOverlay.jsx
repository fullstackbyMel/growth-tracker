import { useEffect, useRef, useState } from "react";
import useLocalStorage from "../hooks/useLocalStorage";
import { TRANSLATION, pickVerse } from "../data/verses";
import "./VerseOverlay.css";

const SECONDS = 30;

function VerseOverlay() {
  const [enabled] = useLocalStorage("growth.showVerse", true);
  const [open, setOpen] = useState(true);
  const [verse] = useState(pickVerse); // chosen once, when the app opens
  const [left, setLeft] = useState(SECONDS);
  const buttonRef = useRef(null);

  const active = open && enabled !== false;

  // Count down once a second while the overlay is showing.
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setLeft((seconds) => seconds - 1), 1000);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    if (active && left <= 0) setOpen(false);
  }, [active, left]);

  // Move focus into the dialog, stop the page behind it from scrolling, and
  // keep the keyboard from wandering behind the overlay.
  useEffect(() => {
    if (!active) return undefined;
    buttonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(event) {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab") {
        event.preventDefault(); // the button is the only control inside
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [active]);

  if (!active) return null;

  return (
    <div className="verse-backdrop">
      <div
        className="verse-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="verse-theme"
        aria-describedby="verse-text"
      >
        <p className="verse-theme" id="verse-theme">{verse.theme}</p>
        <blockquote className="verse-text" id="verse-text">
          “{verse.text}”
        </blockquote>
        <p className="verse-ref">
          {verse.ref} · {TRANSLATION}
        </p>

        {/* Decorative: the countdown is not announced to screen readers every second. */}
        <div className="verse-timer" aria-hidden="true">
          <div className="verse-timer-fill" style={{ width: `${(left / SECONDS) * 100}%` }} />
        </div>

        <button ref={buttonRef} type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
          Continue
        </button>
        <p className="muted verse-hint" aria-hidden="true">
          Closes in {left}s · Esc to skip
        </p>
      </div>
    </div>
  );
}

export default VerseOverlay;