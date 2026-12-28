import type { SecretPort } from '../../src/main/secrets'

/**
 * Secure storage that says it's available, then can't decrypt anything. With `goesAway` it reports
 * itself unavailable from that decrypt on, as KarUI does when the wallet can't be read.
 */
export function failingSecrets(goesAway: boolean): SecretPort {
  let available = true
  return {
    isAvailable: () => available,
    encrypt: () => {
      throw new Error('encrypt failed')
    },
    decrypt: () => {
      if (goesAway) available = false
      throw new Error('decrypt failed')
    }
  }
}
