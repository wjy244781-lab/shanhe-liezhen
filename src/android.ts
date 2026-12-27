// The Android build stamps its bundled document. A browser never needs a
// native bridge, and no object allowing arbitrary Java calls is installed.
export const android = typeof document !== 'undefined' && !!document.querySelector('meta[name="shanhe-apk"]')
let port: MessagePort | undefined
let queued: string | undefined
if (android) {
  window.addEventListener('message', (event) => {
    if (event.data !== 'shanhe.android.v1' || event.ports.length !== 1 || port) return
    port = event.ports[0]
    if (queued) {
      port.postMessage(queued)
      queued = undefined
    }
  })
}
export function saveToDevice(name: string, data: string) {
  sendToDevice('archive', name, data)
}
export function portraitToDevice(name: string, data: string) {
  sendToDevice('portrait', name, data)
}
function sendToDevice(action: 'archive' | 'portrait', name: string, data: string) {
  const body = JSON.stringify({ action, name, data })
  if (port) port.postMessage(body)
  else queued = body
}
export function invitationLink(code: string) {
  const base = android
    ? document.querySelector<HTMLMetaElement>('meta[name="shanhe-apk"]')?.content
    : undefined
  const url = new URL(base || location.href)
  url.search = ''
  url.hash = 'join=' + code
  return url.href
}
