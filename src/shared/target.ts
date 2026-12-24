/**
 * "App đang test": which app the whole of ADB Kit works on. Unless the tester pinned one, it
 * follows the app that is open on the phone — but never jumps to an app that was only opened for a
 * moment (reading an SMS, checking the settings).
 */
export interface FollowState {
  /** App under test ('' = none yet). */
  pkg: string
  /** Chosen by hand: never changed automatically. */
  pinned: boolean
  /** Another app of the tester's that is open right now ('' = none). */
  other: string
  /** Since when `other` has been in front (ms). */
  since: number
}

/** How long another app must stay in front before it becomes the app under test. */
export const HOLD_MS = 10_000

export const emptyFollow = (pkg = '', pinned = false): FollowState => ({ pkg, pinned, other: '', since: 0 })

/** Apps that are tools, never the app under test (keyboards, ADB Kit's own viewer). */
const NEVER = /^(dev\.adbkit\.|com\.genymobile\.)|inputmethod|keyboard/i

/**
 * Next state after seeing `front` on the phone.
 * @param installed true when `front` was installed by the user (not a system app / launcher)
 */
export function follow(s: FollowState, front: string | null, installed: boolean, now: number): FollowState {
  if (!front || front === s.pkg || !installed || NEVER.test(front)) return s.other ? { ...s, other: '', since: 0 } : s
  if (!s.pkg) return { ...s, pkg: front, other: '', since: 0 }
  if (s.other !== front) return { ...s, other: front, since: now }
  if (!s.pinned && now - s.since >= HOLD_MS) return { ...s, pkg: front, other: '', since: 0 }
  return s
}
