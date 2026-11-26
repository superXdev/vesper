import type { Directive } from 'vue'

/** Feeds the pointer position to the .lantern light as --mx / --my. */
export const vLantern: Directive<HTMLElement> = {
  mounted(el) {
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    el.addEventListener('pointermove', move)
    ;(el as HTMLElement & { _lantern?: typeof move })._lantern = move
  },
  unmounted(el) {
    const move = (el as HTMLElement & { _lantern?: (e: PointerEvent) => void })._lantern
    if (move) el.removeEventListener('pointermove', move)
  },
}
