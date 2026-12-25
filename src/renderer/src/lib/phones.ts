import { useEffect, useState } from 'react'
import type { DeviceInfo } from '@shared/types'
import { isReady } from '@shared/multi'

/** Android phones that can be used right now. */
export function useReadyPhones(): DeviceInfo[] {
  const [list, setList] = useState<DeviceInfo[]>([])
  useEffect(() => {
    const apply = (l: DeviceInfo[]): void => setList(l.filter(isReady))
    void window.api.listDevices().then(apply)
    return window.api.onDevices(apply)
  }, [])
  return list
}
