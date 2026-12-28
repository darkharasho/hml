import { promises as fs } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { noSecureStorage } from '../shared/messages'

export interface SecretPort {
  isAvailable(): boolean
  encrypt(plain: string): Buffer
  decrypt(data: Buffer): string
}

/**
 * What reading a stored secret found. `missing` is a secret that isn't there or can't be read;
 * with `unavailable` it may still be fine, so its file must be kept.
 */
export type SecretRead =
  { kind: 'value'; value: string } | { kind: 'missing' } | { kind: 'unavailable' }

export async function loadSecret(file: string, secrets: SecretPort): Promise<SecretRead> {
  if (!secrets.isAvailable()) return { kind: 'unavailable' }
  try {
    return { kind: 'value', value: secrets.decrypt(await fs.readFile(file)) }
  } catch {
    // KarUI may only learn that the wallet can't be read from the first decrypt, so ask again.
    return { kind: secrets.isAvailable() ? 'missing' : 'unavailable' }
  }
}

/** The secret, or null when it can't be read for any reason; never proof that it is gone. */
export async function loadSecretOrNull(file: string, secrets: SecretPort): Promise<string | null> {
  const read = await loadSecret(file, secrets)
  return read.kind === 'value' ? read.value : null
}

/** Stores `value` encrypted at `file`; null removes it. `what` completes the unavailable-storage message. */
export async function saveSecret(
  file: string,
  secrets: SecretPort,
  value: string | null,
  what: string
): Promise<void> {
  if (value === null) {
    await fs.rm(file, { force: true })
    return
  }
  if (!secrets.isAvailable()) {
    throw new Error(noSecureStorage(what))
  }
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${randomUUID()}.tmp`
  try {
    await fs.writeFile(tmp, secrets.encrypt(value), { mode: 0o600 })
    await fs.rename(tmp, file)
  } catch (e) {
    await fs.rm(tmp, { force: true }).catch(() => undefined)
    throw e
  }
}
