import { emptySuite, type KbktImport, type Suite } from '@shared/automation'
import { ask } from './dialog'
import { openPanel } from './tools'

/** The suite the "Bộ test" and "Test tay" tabs both work on (kept in localStorage, same key as before). */
export function loadSuite(): Suite {
  try {
    const v = localStorage.getItem('autoSuite')
    return v ? { ...emptySuite(), ...JSON.parse(v) } : emptySuite()
  } catch {
    return emptySuite()
  }
}

export function saveSuite(s: Suite): void {
  localStorage.setItem('autoSuite', JSON.stringify(s))
}

/**
 * Put these test cases in "Test tay" and open it. Results already given to the same test cases are
 * kept; results of another file are only dropped after asking. False = the tester said no.
 */
export async function testByHand(next: KbktImport): Promise<boolean> {
  const suite = loadSuite()
  const old = suite.kbkt
  const done = old?.rows.filter((r) => r.manual).length ?? 0
  const name = (p: string): string => p.split(/[\\/]/).pop()!.replace(/_\d{13}(?=\.xlsx$)/, '')
  const same = !!old && name(old.file) === name(next.file)
  if (old && done && !same) {
    const ok = await ask(`“Test tay” đang mở ${name(old.file)} với ${done}/${old.rows.length} testcase đã chấm.\n\nChuyển sang tài liệu này? Kết quả đã chấm trong danh sách kia sẽ mất nếu bạn chưa bấm “Ghi vào KBKT” (ảnh và log bằng chứng vẫn còn trong thư mục).`, { danger: true, ok: 'Chuyển sang' })
    if (!ok) return false
  }
  const id = (r: { group: string; purpose: string; steps: string }): string => [r.group, r.purpose, r.steps].join('\n')
  const had = new Map(same ? old.rows.map((r) => [id(r), r]) : [])
  saveSuite({
    ...suite,
    kbkt: {
      ...next,
      rows: next.rows.map((r) => {
        const o = had.get(id(r))
        return o ? { ...r, script: o.script, manual: o.manual, note: o.note, evidence: o.evidence, testedAt: o.testedAt } : r
      })
    }
  })
  openPanel('auto', ['autoTab', 'manual'])
  return true
}
