/**
 * Raises the last number of the version (0.11.0 -> 0.11.1) before every installer build, so that two
 * builds never carry the same one. For a bigger step: npm version minor --no-git-tag-version.
 * GitHub builds keep the version they were given: three machines build one release from one tag.
 */
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

if (process.env.CI) return
const root = process.argv[2] ?? join(__dirname, '..')
const edit = (name, change) => {
  const file = join(root, name)
  const json = JSON.parse(readFileSync(file, 'utf8'))
  change(json)
  writeFileSync(file, JSON.stringify(json, null, 2) + '\n')
}

let version
edit('package.json', (p) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(p.version)
  if (!m) throw new Error(`Không tự tăng được phiên bản "${p.version}"`)
  p.version = version = `${m[1]}.${m[2]}.${+m[3] + 1}`
})
edit('package-lock.json', (p) => {
  p.version = version
  p.packages[''].version = version
})
console.log(`ADB Kit ${version}`)
