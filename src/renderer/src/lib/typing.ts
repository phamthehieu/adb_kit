import { setClipboard } from './control'
import { emitAction } from './automation'

/**
 * Type on the phone: ASCII with `adb input text` (works with or without the mirror);
 * accented / other text is pasted through the mirror's clipboard.
 */
export async function typeOnPhone(serial: string, t: string): Promise<void> {
  if (/^[\x20-\x7e]*$/.test(t)) await window.api.typeText(serial, t)
  else window.api.mirror.control(setClipboard(t, true), serial)
  emitAction()
}
