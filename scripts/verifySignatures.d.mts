export function verifySignatures(
  dir: string,
  options?: { sevenZip?: string; statusOf?: (file: string) => string }
): { lines: string[]; ok: boolean }
