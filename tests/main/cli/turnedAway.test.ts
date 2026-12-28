import { describe, expect, it } from 'vitest'
import { launchesAfterCli } from '../../../src/main/cli/turnedAway'

const HML = ['/apps/hml.AppImage']
const link = (id: number): string => `nxm://repo/mods/${id}/files/1?key=k`

describe('launchesAfterCli', () => {
  it('starts nothing when nobody opened HML meanwhile', () => {
    expect(launchesAfterCli([], HML)).toEqual([])
  })

  it('starts HML once, however often it was opened', () => {
    expect(launchesAfterCli([['/mnt/hml'], ['/mnt/hml', '--flag']], HML)).toEqual([HML])
  })

  it('hands every link over, and needs no launch besides', () => {
    const opened = [['/mnt/hml', link(1)], ['/mnt/hml'], ['/mnt/hml', link(2)]]
    expect(launchesAfterCli(opened, HML)).toEqual([
      [...HML, link(1)],
      [...HML, link(2)]
    ])
  })

  it('keeps the arguments a dev build is started with', () => {
    expect(launchesAfterCli([['electron', link(1)]], ['electron', '/src/hml'])).toEqual([
      ['electron', '/src/hml', link(1)]
    ])
  })
})
