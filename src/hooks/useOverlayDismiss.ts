import { useEffect, useId, useRef, RefObject } from 'react';

const activeOverlayStack: string[] = [];

export function registerOverlayTop(id: string): () => void {
  const idx = activeOverlayStack.indexOf(id);
  if (idx !== -1) activeOverlayStack.splice(idx, 1);
  activeOverlayStack.push(id);
  return () => {
    const removeIdx = activeOverlayStack.indexOf(id);
    if (removeIdx !== -1) activeOverlayStack.splice(removeIdx, 1);
  };
}

export function isTopOverlay(id: string): boolean {
  return activeOverlayStack[activeOverlayStack.length - 1] === id;
}

interface UseOverlayDismissOptions {
  open: boolean;
  onDismiss: () => void;
  containerRef?: RefObject<HTMLElement | null>;
  ignoreRefs?: Array<RefObject<HTMLElement | null>>;
  disabled?: boolean;
  lockScroll?: boolean;
  closeOnEsc?: boolean;
  closeOnOutsidePointer?: boolean;
}

export function useOverlayDismiss({
  open,
  onDismiss,
  containerRef,
  ignoreRefs,
  disabled = false,
  lockScroll = false,
  closeOnEsc = true,
  closeOnOutsidePointer = true,
}: UseOverlayDismissOptions): string {
  const overlayId = useId();
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const ignoreRefsRef = useRef(ignoreRefs);
  ignoreRefsRef.current = ignoreRefs;

  useEffect(() => {
    if (!open) return;

    const unregister = registerOverlayTop(overlayId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!closeOnEsc || e.key !== 'Escape' || disabled) return;
      if (!isTopOverlay(overlayId)) return;
      e.stopPropagation();
      onDismissRef.current();
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!closeOnOutsidePointer || disabled || !containerRef?.current) return;
      if (!isTopOverlay(overlayId)) return;
      const target = e.target as Node | null;
      if (!target) return;

      if (containerRef.current.contains(target)) return;

      const ignored = ignoreRefsRef.current;
      if (ignored?.some((ref) => ref.current && ref.current.contains(target))) {
        return;
      }

      onDismissRef.current();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    if (closeOnOutsidePointer && containerRef) {
      document.addEventListener('pointerdown', handlePointerDown, true);
    }

    const prevOverflow = document.body.style.overflow;
    if (lockScroll) {
      document.body.style.overflow = 'hidden';
    }

    return () => {
      unregister();
      window.removeEventListener('keydown', handleKeyDown, true);
      if (closeOnOutsidePointer && containerRef) {
        document.removeEventListener('pointerdown', handlePointerDown, true);
      }
      if (lockScroll) {
        document.body.style.overflow = prevOverflow;
      }
    };
  }, [
    open,
    containerRef,
    disabled,
    lockScroll,
    closeOnEsc,
    closeOnOutsidePointer,
    overlayId,
  ]);

  return overlayId;
}
