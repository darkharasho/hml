export function ensureDraft(
  tag: string,
  options: { create?: boolean; repo: string; gh?: (...args: string[]) => string }
): void
