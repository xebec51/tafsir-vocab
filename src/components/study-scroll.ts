// Stable callback refs run when a study step appears, not on every score update.
export function revealStep(element: HTMLElement | null) {
  if (!element) return;
  const top = element.getBoundingClientRect().top;
  if (top < 72 || top > window.innerHeight / 2) {
    element.scrollIntoView({ block: "start" });
  }
}

export function revealFeedback(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}
