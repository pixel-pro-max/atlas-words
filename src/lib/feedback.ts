/** Короткая вибрация там, где она доступна. */
export function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern)
  } catch {
    /* не все браузеры разрешают */
  }
}
