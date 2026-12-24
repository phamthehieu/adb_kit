import type { NetCall } from './automation'

/**
 * API calls on their way into a file: reports are attached to tickets and sent around, so logins
 * and passwords must not travel with them. In the app itself the values stay readable.
 */
const HIDDEN = '•••'
const HEADER = /^(proxy-)?authorization$|cookie$|token|api-?key|secret/i
const KEY = String.raw`[\w-]*(?:token|password|passwd|pwd|secret|matkhau|mat_khau)[\w-]*`
const JSON_VALUE = new RegExp(String.raw`("${KEY}"\s*:\s*")(?:[^"\\]|\\.)+(")`, 'gi')
const FORM_VALUE = new RegExp(String.raw`((?:^|[?&])${KEY}=)[^&#\s]+`, 'gi')

const text = (s: string | undefined): string | undefined => s?.replace(JSON_VALUE, `$1${HIDDEN}$2`).replace(FORM_VALUE, `$1${HIDDEN}`)
const headers = (l: NetCall['reqHeaders']): NetCall['reqHeaders'] =>
  l?.map((h) => (HEADER.test(h.name) && h.value ? { ...h, value: `${/^(Bearer|Basic) /i.exec(h.value)?.[0] ?? ''}${HIDDEN}` } : h))

export const safeCall = (c: NetCall): NetCall => ({
  ...c,
  url: text(c.url)!,
  args: text(c.args),
  result: text(c.result),
  reqHeaders: headers(c.reqHeaders),
  resHeaders: headers(c.resHeaders)
})
