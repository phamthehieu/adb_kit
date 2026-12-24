/** Apps installed on each phone, read once per session (`pm list` takes about half a second). */
export interface AppCatalog {
  all: string[]
  /** Installed by the user. */
  user: string[]
}

const cache = new Map<string, Promise<AppCatalog>>()

export function catalog(serial: string): Promise<AppCatalog> {
  let p = cache.get(serial)
  if (!p) {
    p = window.api.apps.catalog(serial).catch(() => ({ all: [], user: [] }))
    cache.set(serial, p)
  }
  return p
}

/** After an install, or when an unknown app shows up. */
export function forgetCatalog(serial: string): void {
  cache.delete(serial)
}
