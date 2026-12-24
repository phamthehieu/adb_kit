import { describe, expect, it } from 'vitest'
import { parseAppNames } from '../services'

describe('parseAppNames (scrcpy list_apps)', () => {
  it('reads names, even those too long for one line', () => {
    const out = `[server] INFO: Device: [X] X Y (Android 17)
[server] INFO: List of apps:
 * Cài đặt                        com.android.settings
 - Shop Demo                      vn.demo.shop
 - Một cái tên app thật là dài quá ba mươi chữ
                                  vn.dai.ten
 - Hỏi.com đáp                    vn.hoi.dap
`
    expect(parseAppNames(out)).toEqual({
      'com.android.settings': 'Cài đặt',
      'vn.demo.shop': 'Shop Demo',
      'vn.dai.ten': 'Một cái tên app thật là dài quá ba mươi chữ',
      'vn.hoi.dap': 'Hỏi.com đáp'
    })
  })
  it('is empty when the phone cannot list them', () => {
    expect(parseAppNames('Aborted')).toEqual({})
  })
})
