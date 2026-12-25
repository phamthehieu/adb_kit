import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { shell } from './adb'
import { DEVICE_PRESETS } from '../shared/formfactors'
import { fitPanel, parseDisplay } from '../shared/sizeBoard'

const ALL_CUTOUTS = [
  'com.android.internal.display.cutout.emulation.tall',
  'com.android.internal.display.cutout.emulation.hole',
  'com.android.internal.display.cutout.emulation.corner',
  'com.android.internal.display.cutout.emulation.double',
  'com.android.internal.display.cutout.emulation.waterfall'
]

const storePath = (): string => join(app.getPath('userData'), 'formfactors-original.json')

interface OriginalDeviceState {
  size: string
  density: number
}

function loadOriginals(): Record<string, OriginalDeviceState> {
  try {
    return existsSync(storePath()) ? JSON.parse(readFileSync(storePath(), 'utf8')) : {}
  } catch {
    return {}
  }
}

function saveOriginals(data: Record<string, OriginalDeviceState>): void {
  try {
    writeFileSync(storePath(), JSON.stringify(data, null, 2))
  } catch {
    /* ignore */
  }
}

export async function recordOriginalIfNeeded(serial: string): Promise<OriginalDeviceState> {
  const all = loadOriginals()
  if (all[serial]) return all[serial]

  const sizeOut = (await shell(serial, 'wm size')).stdout
  const densOut = (await shell(serial, 'wm density')).stdout

  const mSize = /Physical size:\s*(\d+x\d+)/.exec(sizeOut) ?? /Override size:\s*(\d+x\d+)/.exec(sizeOut)
  const mDens = /Physical density:\s*(\d+)/.exec(densOut) ?? /Override density:\s*(\d+)/.exec(densOut)

  const state: OriginalDeviceState = {
    size: mSize ? mSize[1] : '1080x2400',
    density: mDens ? Number(mDens[1]) : 420
  }

  all[serial] = state
  saveOriginals(all)
  return state
}

export async function clearCutouts(serial: string): Promise<void> {
  const cmds = ALL_CUTOUTS.map((c) => `cmd overlay disable ${c}`).join('; ')
  await shell(serial, cmds).catch(() => {})
}

export async function getAvailableCutouts(serial: string): Promise<string[]> {
  const r = await shell(serial, 'cmd overlay list')
  const available: string[] = []
  for (const l of r.stdout.split('\n')) {
    const m = /com\.android\.internal\.display\.cutout\.emulation\.\w+/.exec(l)
    if (m && !available.includes(m[0])) available.push(m[0])
  }
  return available
}

export async function applyFormFactor(serial: string, presetId: string): Promise<{ ok: boolean; message: string }> {
  await recordOriginalIfNeeded(serial)
  const preset = DEVICE_PRESETS.find((p) => p.id === presetId)
  if (!preset) throw new Error(`Không tìm thấy cấu hình màn hình ${presetId}`)

  if (preset.cutout) {
    const available = await getAvailableCutouts(serial)
    if (!available.includes(preset.cutout)) {
      return {
        ok: false,
        message: `Thiết bị này chưa hỗ trợ "${preset.name}" (kiểu này cần Android 11+, máy đang chạy Android cũ hơn). Hãy thử "Tai thỏ sâu" hoặc "Tai thỏ kép"!`
      }
    }
    await clearCutouts(serial)
    const r = await shell(serial, `cmd overlay enable ${preset.cutout}`)
    if (r.code !== 0) {
      return { ok: false, message: `Lỗi khi bật khuyết đỉnh: ${r.stderr || r.stdout}` }
    }
    return { ok: true, message: `Đã bật ${preset.name} — quan sát app né phần khuyết đỉnh này trên màn hình!` }
  }

  if (preset.width && preset.height) {
    await clearCutouts(serial)
    // Android refuses more than twice the panel: a small phone shows a tablet with fewer pixels, same dp.
    const panel = parseDisplay((await shell(serial, 'wm size')).stdout, '').panel
    const fit = fitPanel({ width: preset.width, height: preset.height, density: preset.density ?? 420 }, panel)
    await shell(serial, `wm size ${fit.width}x${fit.height}`)
    if (preset.density) {
      await shell(serial, `wm density ${fit.density}`)
    }
    return { ok: true, message: `Đã áp dụng ${preset.name} (${preset.width}×${preset.height})` }
  }

  return { ok: false, message: 'Cấu hình không hợp lệ' }
}

export async function resetFormFactor(serial: string): Promise<{ ok: boolean; message: string }> {
  const all = loadOriginals()
  const orig = all[serial]

  await clearCutouts(serial)
  await shell(serial, 'wm size reset')

  if (orig?.density) {
    await shell(serial, `wm density ${orig.density}`)
  } else {
    await shell(serial, 'wm density reset')
  }

  return { ok: true, message: 'Đã khôi phục kích thước màn hình gốc' }
}

export async function fitPhoneToFigma(
  serial: string,
  widthDp: number,
  heightDp: number
): Promise<{ ok: boolean; widthPx: number; heightPx: number; message: string }> {
  const orig = await recordOriginalIfNeeded(serial)
  const densOut = (await shell(serial, 'wm density')).stdout
  const mDens = /Override density:\s*(\d+)/.exec(densOut) ?? /Physical density:\s*(\d+)/.exec(densOut)
  const density = mDens ? Number(mDens[1]) : (orig.density ?? 420)

  const factor = density / 160
  const widthPx = Math.round(widthDp * factor)
  const heightPx = Math.round(heightDp * factor)

  await clearCutouts(serial)
  await shell(serial, `wm size ${widthPx}x${heightPx}`)

  return {
    ok: true,
    widthPx,
    heightPx,
    message: `Đã đổi màn hình máy sang ${widthDp}×${heightDp} dp (${widthPx}×${heightPx} px) khớp theo Figma!`
  }
}
