import type { DeviceInfo, MirrorOptions } from './types'

/** Phones shown side by side at most: more would leave each one too small to use. */
export const MAX_SHOWN = 3
/** Pictures per second painted for a phone that is shown but not being used. */
export const IDLE_FPS = 15

export const isReady = (d: DeviceInfo): boolean => d.state === 'device'

/**
 * Which phones are on screen. The order follows the device list, never the selection, so that a
 * phone does not jump to another place when it is clicked.
 */
export function shownPhones(devices: DeviceInfo[], active: string | null, sideBySide: boolean, max = MAX_SHOWN): DeviceInfo[] {
  const ready = devices.filter(isReady)
  const mine = ready.find((d) => d.serial === active)
  if (!sideBySide || ready.length < 2) return mine ? [mine] : []
  const first = ready.slice(0, max)
  if (!mine || first.includes(mine)) return first
  return ready.filter((d) => d === mine || first.slice(0, max - 1).includes(d))
}

/** Several phones share one PC: each is shown smaller, so it needs a smaller picture. */
export function optionsFor(o: MirrorOptions, shown: number): MirrorOptions {
  if (shown < 2) return o
  const size = shown > 2 ? 720 : 800
  return {
    ...o,
    maxSize: o.maxSize ? Math.min(o.maxSize, size) : size,
    bitRate: Math.min(o.bitRate, 2_500_000),
    maxFps: Math.min(o.maxFps, 30)
  }
}

/** Two phones of the same name need more than the name to be told apart. */
export function phoneName(d: DeviceInfo, all: DeviceInfo[]): string {
  const of = (x: DeviceInfo): string => x.name || x.model.replace(/_/g, ' ')
  return all.some((x) => x.serial !== d.serial && of(x) === of(d)) ? `${of(d)} · ${d.serial.slice(-4)}` : of(d)
}
