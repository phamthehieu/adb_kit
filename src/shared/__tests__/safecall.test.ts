import { describe, expect, it } from 'vitest'
import type { NetCall } from '../automation'
import { safeCall } from '../safecall'

const call = (c: Partial<NetCall>): NetCall => ({ id: '1', kind: 'http', method: 'POST', url: 'https://a.vn/x', startedAt: 0, ...c }) as NetCall

describe('safeCall', () => {
  it('hides logins in headers but shows there was one', () => {
    const r = safeCall(call({ reqHeaders: [{ name: 'Authorization', value: 'Bearer abc.def' }, { name: 'cookie', value: 'sid=1' }, { name: 'Accept', value: '*/*' }], resHeaders: [{ name: 'Set-Cookie', value: 'sid=2' }] }))
    expect(r.reqHeaders).toEqual([{ name: 'Authorization', value: 'Bearer •••' }, { name: 'cookie', value: '•••' }, { name: 'Accept', value: '*/*' }])
    expect(r.resHeaders).toEqual([{ name: 'Set-Cookie', value: '•••' }])
  })

  it('hides them in bodies and addresses, and leaves the rest alone', () => {
    const r = safeCall(call({ url: 'https://a.vn/x?access_token=zz&page=2', args: '{"phone":"0912","password":"a\\"b"}', result: '{"data":{"accessToken": "q.w","ten":"An"}}' }))
    expect(r.url).toBe('https://a.vn/x?access_token=•••&page=2')
    expect(r.args).toBe('{"phone":"0912","password":"•••"}')
    expect(r.result).toBe('{"data":{"accessToken": "•••","ten":"An"}}')
    expect(safeCall(call({ args: 'user=a&password=b' })).args).toBe('user=a&password=•••')
  })
})
