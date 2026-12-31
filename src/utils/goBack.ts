/**
 * Reliable in-app back for screens mounted in either a tab or a stack.
 * `navigation.goBack()` on a root tab navigator is a no-op — walk up to the
 * parent stack instead, and fall back to the Main tab if nothing can pop.
 */
export function goBackSafe(nav: any): void {
  if (!nav) return;
  let current = nav;
  for (let i = 0; i < 4 && current; i++) {
    if (typeof current.canGoBack === "function" && current.canGoBack()) {
      current.goBack();
      return;
    }
    current = typeof current.getParent === "function" ? current.getParent() : null;
  }
  try {
    nav.navigate?.("Main");
  } catch {
    // Last resort: nothing else to pop.
  }
}
