"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";
type Position = { x: number; y: number };
type DragStart = Position & {
  pointerId: number;
  pointerX: number;
  pointerY: number;
};

const POSITION_STORAGE_KEY = "manifestors-theme-toggle-position";
const EDGE_GAP = 12;

function clampPosition(position: Position, element: HTMLElement): Position {
  const maxX = Math.max(
    EDGE_GAP,
    window.innerWidth - element.offsetWidth - EDGE_GAP,
  );
  const maxY = Math.max(
    EDGE_GAP,
    window.innerHeight - element.offsetHeight - EDGE_GAP,
  );

  return {
    x: Math.round(Math.min(Math.max(position.x, EDGE_GAP), maxX)),
    y: Math.round(Math.min(Math.max(position.y, EDGE_GAP), maxY)),
  };
}

export default function ThemeToggle({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState(initialTheme);
  const [position, setPosition] = useState<Position | null>(null);
  const [dragging, setDragging] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragStart = useRef<DragStart | null>(null);
  const moved = useRef(false);
  const suppressClick = useRef(false);

  useEffect(() => {
    try {
      const savedPosition = window.localStorage.getItem(POSITION_STORAGE_KEY);
      if (savedPosition) {
        const parsed = JSON.parse(savedPosition) as Partial<Position>;
        if (
          typeof parsed.x === "number" &&
          Number.isFinite(parsed.x) &&
          typeof parsed.y === "number" &&
          Number.isFinite(parsed.y) &&
          buttonRef.current
        ) {
          setPosition(
            clampPosition(
              { x: parsed.x, y: parsed.y },
              buttonRef.current,
            ),
          );
        }
      }
    } catch (error) {
      console.error("Could not read the theme switch position:", error);
    }

    const keepOnScreen = () => {
      const element = buttonRef.current;
      if (element) {
        setPosition((current) =>
          current ? clampPosition(current, element) : current,
        );
      }
    };

    window.addEventListener("resize", keepOnScreen);
    return () => window.removeEventListener("resize", keepOnScreen);
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light";
    const secure = window.location.protocol === "https:" ? "; Secure" : "";

    document.documentElement.dataset.theme = nextTheme;
    document.cookie = `manifestors-theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    setTheme(nextTheme);
  }

  function savePosition(nextPosition: Position) {
    const element = buttonRef.current;
    if (!element) return;

    const clamped = clampPosition(nextPosition, element);
    setPosition(clamped);
    try {
      window.localStorage.setItem(
        POSITION_STORAGE_KEY,
        JSON.stringify(clamped),
      );
    } catch (error) {
      console.error("Could not save the theme switch position:", error);
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;

    const rect = event.currentTarget.getBoundingClientRect();
    dragStart.current = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: rect.left,
      y: rect.top,
    };
    moved.current = false;
    suppressClick.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    const element = buttonRef.current;
    if (!start || !element || event.pointerId !== start.pointerId) return;

    const deltaX = event.clientX - start.pointerX;
    const deltaY = event.clientY - start.pointerY;
    if (!moved.current && Math.hypot(deltaX, deltaY) < 5) return;

    moved.current = true;
    setDragging(true);
    setPosition(
      clampPosition({ x: start.x + deltaX, y: start.y + deltaY }, element),
    );
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    if (!start || event.pointerId !== start.pointerId) return;

    if (moved.current) {
      savePosition({
        x: start.x + event.clientX - start.pointerX,
        y: start.y + event.clientY - start.pointerY,
      });
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    }

    dragStart.current = null;
    setDragging(false);
  }

  function handlePointerCancel() {
    dragStart.current = null;
    moved.current = false;
    setDragging(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!event.altKey) return;

    const steps: Record<string, Position> = {
      ArrowUp: { x: 0, y: -16 },
      ArrowDown: { x: 0, y: 16 },
      ArrowLeft: { x: -16, y: 0 },
      ArrowRight: { x: 16, y: 0 },
    };
    const step = steps[event.key];
    const rect = event.currentTarget.getBoundingClientRect();
    if (!step || !rect) return;

    event.preventDefault();
    savePosition({
      x: (position?.x ?? rect.left) + step.x,
      y: (position?.y ?? rect.top) + step.y,
    });
  }

  const nextTheme = theme === "light" ? "dark" : "light";

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`theme-toggle${dragging ? " is-dragging" : ""}`}
      style={
        position
          ? {
              left: position.x,
              top: position.y,
              right: "auto",
              bottom: "auto",
            }
          : undefined
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
      onClick={(event) => {
        if (suppressClick.current) {
          event.preventDefault();
          return;
        }
        toggleTheme();
      }}
      aria-label={`Switch to ${nextTheme} mode`}
      aria-pressed={theme === "dark"}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
      title={`Switch to ${nextTheme} mode. Drag to move; use Alt+Arrow keys to reposition.`}
    >
      {theme === "light" ? (
        <Moon size={18} aria-hidden="true" />
      ) : (
        <Sun size={18} aria-hidden="true" />
      )}
      <span>{theme === "light" ? "Dark mode" : "Light mode"}</span>
    </button>
  );
}
