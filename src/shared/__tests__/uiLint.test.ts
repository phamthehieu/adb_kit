import { describe, expect, it } from 'vitest'
import type { UiNode } from '../automation'
import { lintUi } from '../uiLint'

/** A 400×100 button (grey, light edge) with a small block of "text" pixels in the middle. */
function button(textColour: number): ImageData {
  const width = 400
  const height = 100
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const edge = x < 20 || x >= 380 || y < 8 || y >= 92
      const text = x >= 170 && x < 230 && y >= 42 && y < 58 && (x + y) % 2 === 0
      data.fill(text ? textColour : edge ? 250 : 214, (y * width + x) * 4, (y * width + x) * 4 + 3)
    }
  return { data, width, height } as unknown as ImageData
}
const node: UiNode = { id: '', text: 'Mua', desc: '', cls: 'Button', pkg: 'a.b', clickable: true, b: [0, 0, 1, 1], enabled: true, parent: -1 }
const contrast = (c: number): number => lintUi({ nodes: [node], width: 400, height: 100, density: 160, image: button(c) }).filter((i) => i.kind === 'contrast').length

describe('text contrast', () => {
  it('accepts a short dark word on a wide button', () => {
    expect(contrast(20)).toBe(0)
  })
  it('still reports text that is hard to read', () => {
    expect(contrast(180)).toBe(1)
  })
})
