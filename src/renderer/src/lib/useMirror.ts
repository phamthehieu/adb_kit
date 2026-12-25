import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { MirrorOptions, MirrorStatus } from '@shared/types'
import { IDLE_FPS } from '@shared/multi'
import { AudioPlayer } from './audio'
import { Msg, simple } from './control'
import { H264Player } from './player'

const MAX_RETRIES = 8

interface Hooks {
  /** The phone these tools work on: full speed and sound. The others are painted less often. */
  active: boolean
  onNotice: (text: string) => void
  /** A session is up, or the size changed (rotation, encoder restarted). */
  onSession?: () => void
  /** A picture to show until the first video frame, if the phone can give one. */
  still?: () => Promise<Uint8Array>
}

export interface Mirror {
  status: MirrorStatus
  hasFrame: boolean
  fps: number
  /** Size of the picture the phone sends. */
  dims: { w: number; h: number }
  player: RefObject<H264Player | null>
  restart: () => void
  /** It gave up reconnecting on its own. */
  gaveUp: boolean
}

/** Shows one phone's screen on a canvas and keeps it alive (reconnects when the cable blinks). */
export function useMirror(serial: string, options: MirrorOptions, canvas: RefObject<HTMLCanvasElement | null>, hooks: Hooks): Mirror {
  const player = useRef<H264Player | null>(null)
  const [status, setStatus] = useState<MirrorStatus>({ state: 'idle' })
  const [hasFrame, setHasFrame] = useState(false)
  const [fps, setFps] = useState(0)
  const [dims, setDims] = useState({ w: 1080, h: 2220 })
  const [restartKey, setRestartKey] = useState(0)
  const latest = useRef(hooks)
  latest.current = hooks

  // The stream dies whenever the phone re-enumerates on USB (e.g. switching USB tethering on or
  // off). Reconnect on our own with a growing delay instead of leaving a frozen last frame.
  const retries = useRef(0)
  // A different phone gets its own full set of retries (the previous one may have used them up).
  useEffect(() => {
    retries.current = 0
  }, [serial])
  useEffect(() => {
    if (status.state === 'running') {
      retries.current = 0
      return
    }
    if (status.state !== 'error' || retries.current >= MAX_RETRIES) return
    const t = window.setTimeout(() => {
      retries.current++
      setRestartKey((k) => k + 1)
    }, Math.min(10_000, 1500 * 2 ** retries.current))
    return () => window.clearTimeout(t)
  }, [status])

  // Start mirroring whenever the device or the stream options change.
  useEffect(() => {
    setHasFrame(false)
    const p = new H264Player(
      canvas.current!,
      (w, h) => {
        setDims({ w, h })
        latest.current.onSession?.()
      },
      () => setHasFrame(true),
      options.codec === 'h265' ? 'h265' : 'h264',
      () => latest.current.onNotice('Máy tính này không giải mã được H.265. Hãy chọn lại H.264 trong cài đặt ở góc trên bên phải.'),
      () => window.api.mirror.control(simple(Msg.ResetVideo), serial)
    )
    p.setMaxFps(latest.current.active ? 0 : IDLE_FPS)
    player.current = p
    const mine = <T,>(f: (v: T) => void) => (s: string, v: T): void => {
      if (s === serial) f(v)
    }
    const offVideo = window.api.mirror.onVideo(mine((v) => p.push(v)))
    const sound = options.audio === true ? new AudioPlayer() : null
    const offAudio = window.api.mirror.onAudio(mine((pcm) => latest.current.active && sound?.push(pcm)))
    const offNotice = window.api.mirror.onNotice(mine((text) => latest.current.onNotice(text)))
    let alive = true
    let stillTimer = 0
    const offStatus = window.api.mirror.onStatus(
      mine((s: MirrorStatus) => {
        setStatus(s)
        if (s.state !== 'running') return
        latest.current.onSession?.()
        const still = latest.current.still
        if (!still) return
        // Some encoders emit nothing until the screen changes; show a screencap meanwhile.
        stillTimer = window.setTimeout(async () => {
          if (!alive || p.hasVideo) return
          try {
            const bmp = await createImageBitmap(new Blob([(await still()) as BlobPart], { type: 'image/png' }))
            if (alive && !p.hasVideo) {
              p.showStill(bmp)
              setHasFrame(true)
            }
            bmp.close()
          } catch {
            /* keep waiting for the stream */
          }
        }, 600)
      })
    )
    void window.api.mirror.start(serial, options)
    const t = setInterval(() => setFps(p.fps), 1000)
    return () => {
      alive = false
      clearTimeout(stillTimer)
      clearInterval(t)
      offVideo()
      offAudio()
      offNotice()
      sound?.dispose()
      offStatus()
      p.dispose()
      player.current = null
      void window.api.mirror.stop(serial) // scrcpy-server turns the display back on when it exits
    }
  }, [serial, options.maxSize, options.bitRate, options.maxFps, options.clipboardSync, options.codec, options.audio, options.source, options.showTouches, options.powerOffOnClose, restartKey, canvas])

  useEffect(() => player.current?.setMaxFps(hooks.active ? 0 : IDLE_FPS), [hooks.active])

  const restart = useCallback(() => setRestartKey((k) => k + 1), [])
  return { status, hasFrame, fps, dims, player, restart, gaveUp: retries.current >= MAX_RETRIES }
}
