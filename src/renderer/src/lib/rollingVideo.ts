/**
 * The last seconds of the screen for quick bug reports. The main process keeps the phone's own
 * compressed video (see src/main/replay.ts); here is only the tester's on/off choice.
 */
let enabled = localStorage.getItem('bugVideo') !== '0'
window.api.mirror.setReplay(enabled)

export const rollingEnabled = (): boolean => enabled

export function setRollingEnabled(on: boolean): void {
  enabled = on
  localStorage.setItem('bugVideo', on ? '1' : '0')
  window.api.mirror.setReplay(on)
}

/** The last 30 s of the screen as MP4 clips, oldest first (more than one if the phone was rotated). */
export const grabRolling = (serial: string): Promise<{ data: Uint8Array; startedAt: number; endedAt: number }[]> => window.api.mirror.replay(serial)
