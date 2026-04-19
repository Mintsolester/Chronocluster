import { useEffect, useState } from "react"

export function useFps(sampleWindowMs = 500): number {
  const [fps, setFps] = useState(0)

  useEffect(() => {
    let frames = 0
    let start = performance.now()
    let rafId = 0
    let running = true

    const loop = () => {
      frames += 1
      const now = performance.now()
      const delta = now - start
      if (delta >= sampleWindowMs) {
        setFps(Math.round((frames * 1000) / delta))
        frames = 0
        start = now
      }
      if (running) rafId = requestAnimationFrame(loop)
    }
    rafId = requestAnimationFrame(loop)

    return () => {
      running = false
      cancelAnimationFrame(rafId)
    }
  }, [sampleWindowMs])

  return fps
}
