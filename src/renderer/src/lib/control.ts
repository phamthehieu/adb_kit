import { Action, keycode } from '@shared/control'

export * from '@shared/control'

/** Press and release a key on a mirrored phone. */
export function sendKey(serial: string, code: number, meta = 0): void {
  window.api.mirror.control(keycode(Action.Down, code, meta), serial)
  window.api.mirror.control(keycode(Action.Up, code, meta), serial)
}
