export function verifySignatures(
  dir: string,
  /** What planRelease returns: the engine each channel gets. */
  plan: { channel: string; engine: string }[],
  options?: { sevenZip?: string; statusOf?: (file: string) => string }
): { lines: string[]; ok: boolean }
