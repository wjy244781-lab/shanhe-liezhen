import { useEffect, useState } from 'react'
import { android } from '../android'
import { img, regions } from '../world/terrain'
import { tiles, zones } from '../engine/map'

// Start decoding the first visible tiles as soon as the packaged title has
// painted. Keep the same Image objects when the map is mounted.
const pending = new Map<string, Promise<void>>()
const warm = new Set<string>()
function prepare(name: string) {
  const previous = pending.get(name)
  if (previous) return previous
  const entry = img(name)
    .decode()
    .then(() => {
      warm.add(name)
    })
    .catch(() => {
      pending.delete(name)
    })
  pending.set(name, entry)
  return entry
}
const base = ['valley', 'cities', 'fields', 'woodline', 'icons', 'leads']
export function warmMap() {
  if (!android) return
  const timer = window.setTimeout(() => {
    base.forEach(prepare)
  }, 180)
  return () => window.clearTimeout(timer)
}

export function Arrival({ home }: { home: number }) {
  const zone = tiles[home].zone
  const [progress, set] = useState(() => ([...base, regions[zone]].every((name) => warm.has(name)) ? 1 : 0))
  useEffect(() => {
    const names = [...new Set([regions[zone], ...base])]
    if (names.every((name) => warm.has(name))) {
      set(1)
      return
    }
    let completed = 0,
      alive = true,
      raf = 0
    const timeout = window.setTimeout(() => set(1), 8000)
    for (const name of names)
      void prepare(name).then(() => {
        if (!alive) return
        completed++
        if (completed < names.length) set(completed / names.length)
        else
          raf = requestAnimationFrame(() => {
            raf = requestAnimationFrame(() => {
              if (alive) set(1)
            })
          })
      })
    return () => {
      alive = false
      clearTimeout(timeout)
      cancelAnimationFrame(raf)
    }
  }, [zone])
  if (progress === 1) return null
  return (
    <div className="enterMap" role="status">
      <div>
        <span>九 州 沙 盘</span>
        <b>{zones[zone]}</b>
        <div>
          <i style={{ width: progress * 92 + 8 + '%' }} />
        </div>
        <small>正在展开舆图</small>
      </div>
    </div>
  )
}
