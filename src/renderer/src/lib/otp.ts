import type { OtpHit } from '../../../preload'
import { autoStore, onAction } from './automation'
import { createStore, useStore } from './store'
import { typeOnPhone } from './typing'

/**
 * One-time codes, waited for in the background: the code shows up next to the phone the moment it
 * arrives, whatever the tester is doing. Codes that were already on the phone are ignored.
 */
interface OtpState {
  /** Wait for codes on its own. */
  on: boolean
  /** Type a new code straight away. */
  autoFill: boolean
  hits: OtpHit[]
  /** The code offered next to the phone; null once used or dismissed. */
  offer: OtpHit | null
  msg: string
}

export const otpStore = createStore<OtpState>({
  on: localStorage.getItem('otpWatch') !== '0',
  autoFill: localStorage.getItem('otpAuto') === '1',
  hits: [],
  offer: null,
  msg: ''
})

export const useOtp = (): OtpState => useStore(otpStore)

export function setOtpOn(on: boolean): void {
  localStorage.setItem('otpWatch', on ? '1' : '0')
  otpStore.set({ on, offer: null })
}
export function setOtpAutoFill(autoFill: boolean): void {
  localStorage.setItem('otpAuto', autoFill ? '1' : '0')
  otpStore.set({ autoFill })
}

export async function fillOtp(serial: string, h: OtpHit): Promise<void> {
  otpStore.set({ offer: null })
  await typeOnPhone(serial, h.code)
  otpStore.set({ msg: `Đã điền mã ${h.code}` })
}

/** A code arrives shortly after the tester did something; no need to ask an idle phone. */
const ACTIVE_MS = 5 * 60_000
/** Codes are short-lived: stop offering after this long. */
const OFFER_MS = 2 * 60_000

export function watchOtp(serial: string): () => void {
  let alive = true
  let last = Date.now()
  let busy = false
  void window.api.otp.start(serial)
  const off = onAction(() => (last = Date.now()))
  const timer = setInterval(async () => {
    const s = otpStore.get()
    if (s.offer && Date.now() - s.offer.seenAt > OFFER_MS) otpStore.set({ offer: null })
    if (busy || document.hidden || autoStore.get().running || Date.now() - last > ACTIVE_MS) return
    busy = true
    const found = await window.api.otp.poll(serial).catch(() => [] as OtpHit[])
    busy = false
    if (!alive || !found.length) return
    const hit = found[found.length - 1]
    last = Date.now()
    otpStore.set({ hits: [...found.reverse(), ...s.hits].slice(0, 20), offer: hit })
    if (otpStore.get().autoFill) await fillOtp(serial, hit)
  }, 2500)
  return () => {
    alive = false
    clearInterval(timer)
    off()
    otpStore.set({ offer: null })
    void window.api.otp.stop(serial)
  }
}
