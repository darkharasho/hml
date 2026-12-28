export const ARTIFACT: string
export function pinnedRun(
  config: { ciRun?: unknown; sha256?: { win?: string } },
  options?: { gh?: (...args: string[]) => string }
): { id: number; commit: string } | null
