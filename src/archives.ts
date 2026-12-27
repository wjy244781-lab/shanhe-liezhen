import { android, saveToDevice } from './android'
import { validateSolo } from './engine/save'
import type { World } from './engine/types'
export const slots = [1, 2, 3] as const
export type Slot = (typeof slots)[number]
const key = (i: Slot) => 'slz.local.' + i
const fallback = (i: Slot) => key(i) + '.backup'
const recent = 'slz.recent'
const pending = new Map<Slot, World>()
const rotated = new Map<Slot, number>()
function raw(k: string) {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
export function activeSlot(): Slot {
  const n = Number(raw(recent)) as Slot
  return slots.includes(n) ? n : 1
}
export const hasSave = (i: Slot = activeSlot()) => pending.has(i) || raw(key(i)) !== null
export const leaseKey = (i: Slot) => key(i) + '.window'
export function selectSlot(i: Slot, lease: string) {
  try {
    localStorage.setItem(leaseKey(i), lease)
    localStorage.setItem(recent, String(i))
  } catch {
    /* session-only mode */
  }
}
export function ownsSlot(i: Slot, lease: string) {
  const active = raw(leaseKey(i))
  return !active || active === lease
}
export function readSlot(i: Slot, backup = false): World | null {
  if (!backup && pending.has(i)) return structuredClone(pending.get(i)!)
  const text = raw(backup ? fallback(i) : key(i))
  if (text === null) return null
  try {
    return validateSolo(JSON.parse(text))
  } catch {
    throw new Error('存档损坏，请在「征战存档」恢复备份或导入文件')
  }
}
export function inspectSlot(i: Slot) {
  let world: World | null = null,
    backup: World | null = null,
    broken = false
  try {
    world = readSlot(i)
  } catch {
    broken = true
  }
  try {
    backup = readSlot(i, true)
  } catch {
    /* a bad recovery point is never used */
  }
  return { world, backup, broken, pending: pending.has(i) }
}
export function saveSlot(i: Slot, w: World, overwriting = false) {
  const k = key(i),
    previous = raw(k)
  const current = Date.now()
  const shouldBackup =
    previous !== null && (overwriting || !raw(fallback(i)) || current - (rotated.get(i) ?? current) >= 60000)
  if (!rotated.has(i)) rotated.set(i, current)
  // Never replace a good recovery point with a malformed snapshot.
  if (shouldBackup) {
    try {
      validateSolo(JSON.parse(previous))
      localStorage.setItem(fallback(i), previous)
      rotated.set(i, current)
    } catch {
      /* Prioritize the main save when the quota is low. */
    }
  }
  const value = JSON.stringify(w)
  try {
    localStorage.setItem(k, value)
  } catch {
    try {
      if (overwriting) throw new Error()
      localStorage.removeItem(fallback(i))
      localStorage.setItem(k, value)
    } catch {
      pending.set(i, w)
      return false
    }
  }
  pending.delete(i)
  return true
}
export function downloadSave(w: World) {
  const data = JSON.stringify(w)
  const name =
    '山河列阵-' +
    w.lords.lord.name.replace(/[^\p{L}\p{N}_-]/gu, '_') +
    '-第' +
    w.season +
    '季-' +
    new Date().toISOString().slice(0, 10) +
    '.json'
  if (android) return saveToDevice(name, data)
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
