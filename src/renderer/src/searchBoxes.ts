/** Something Ctrl+F can focus (an <input>, or a fake in tests). */
export interface SearchBox {
  focus(): void
  select(): void
}

const boxes = new Set<{ ref: { current: SearchBox | null }; isActive: () => boolean }>()

/** The mounted search boxes, so Ctrl+F or / can find one without querying the DOM. */
export const searchBoxes = {
  register(ref: { current: SearchBox | null }, isActive: () => boolean): () => void {
    const entry = { ref, isActive }
    boxes.add(entry)
    return () => void boxes.delete(entry)
  },
  /** Focuses and selects the first active box; false when none is. */
  focusActive(): boolean {
    for (const { ref, isActive } of boxes) {
      const box = ref.current
      if (!box || !isActive()) continue
      box.focus()
      box.select()
      return true
    }
    return false
  }
}

/** A ref for a search box. Hidden tabs stay mounted, so only one that is showing is active. */
export function searchBoxRef(el: HTMLInputElement | null): (() => void) | undefined {
  return el ? searchBoxes.register({ current: el }, () => el.offsetParent !== null) : undefined
}
