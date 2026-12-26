import { useEffect, useRef } from 'react'
import { W, H, DX, DY, center, tiles, homeOwner, ally, weather } from '../engine/map'
import { landscape, ready, regions } from './terrain'
import { Drawer, coords, fmt, leftTime, useGame, weatherInfo } from '../ui/shared'
import type { Travel } from '../engine/war'
import type { Task } from '../engine/types'

// The preview uses the same terrain and world-space coordinates as the playable map.
export function RouteMap({ travel: r, kind, close }: { travel: Travel; kind: Task; close: () => void }) {
  const { w, l, now } = useGame()
  const ref = useRef<HTMLCanvasElement>(null)
  const first = r.path[0],
    last = r.path.at(-1)!,
    scene = weather(w, now + r.duration)
  const lands = r.path.slice(1)
  const water = lands.filter((i) => tiles[i].kind === '渡口').length
  const hostile = lands.filter((i) => w.land[i] && !ally(w, l.id, w.land[i].by)).length
  const source =
    first === l.home
      ? '主城'
      : w.land[first]?.fort
        ? '要塞'
        : tiles[first].town
          ? tiles[first].name
          : '驻防地'
  useEffect(() => {
    const el = ref.current!,
      c = el.getContext('2d')!,
      { width, height } = el
    let frame = 0
    const render = () => {
      const points = r.path.map(center)
      const xs = points.map((a) => a[0]),
        ys = points.map((a) => a[1])
      const minX = Math.min(...xs),
        minY = Math.min(...ys),
        maxX = Math.max(...xs),
        maxY = Math.max(...ys)
      const x = (maxX + minX) / 2,
        y = (maxY + minY) / 2
      const z = Math.min(
        2.8,
        (width - 165) / Math.max(1, maxX - minX),
        (height - 145) / Math.max(1, maxY - minY),
      )
      const at = (p: number[]) =>
        [(p[0] - x) * z + width / 2, (p[1] - y) * z + height / 2] as [number, number]
      c.fillStyle = '#1b3130'
      c.fillRect(0, 0, width, height)
      c.save()
      c.translate(width / 2 - x * z, height / 2 - y * z)
      c.scale(z, z)
      landscape(c, DX * W, DY * H, { x, y, dx: width / (2 * z), dy: height / (2 * z) })
      c.restore()
      c.fillStyle = '#04131560'
      c.fillRect(0, 0, width, height)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      const visible = tiles.filter(
        (t) =>
          Math.abs(center(t.id)[0] - x) < width / (2 * z) + DX &&
          Math.abs(center(t.id)[1] - y) < height / (2 * z) + DY,
      )
      for (const t of visible) {
        const [px, py] = at(center(t.id)),
          owner = w.land[t.id]?.by
        const far = z < 0.45
        if (!t.town && !owner && (far || (!t.blocked && t.kind !== '渡口'))) continue
        if (t.blocked && t.kind === '河流') continue
        c.fillStyle = owner
          ? ally(w, l.id, owner)
            ? '#71ead8'
            : '#df6846'
          : t.town
            ? '#ffe39b'
            : t.kind === '渡口'
              ? '#caeef8'
              : '#2634296d'
        c.beginPath()
        const d = Math.max(4, Math.min(15, 15 * z))
        if (t.kind === '山脊') {
          c.moveTo(px - d, py + d)
          c.lineTo(px, py - d)
          c.lineTo(px + d, py + d)
          c.closePath()
        } else if (t.town) c.rect(px - d, py - d, d * 2, d * 2)
        else c.arc(px, py, d, 0, Math.PI * 2)
        c.fill()
        if (t.town && z > 0.55) {
          c.font = 'bold 21px serif'
          c.textAlign = 'center'
          c.fillStyle = '#18201c'
          c.fillRect(px - 40, py + 20, 80, 31)
          c.fillStyle = '#f9dba0'
          c.fillText(t.name, px, py + 43)
        }
      }
      c.save()
      c.beginPath()
      points.forEach((p, i) => (i === 0 ? c.moveTo(...at(p)) : c.lineTo(...at(p))))
      c.strokeStyle = '#191c16d4'
      c.lineWidth = 11
      c.stroke()
      c.setLineDash([12, 10])
      c.strokeStyle = '#ffdf8e'
      c.lineWidth = 5
      c.stroke()
      c.restore()
      for (let i = 0; i < points.length; i++) {
        const [px, py] = at(points[i])
        const isGoal = i === points.length - 1,
          isBase = i === 0
        if (!isBase && !isGoal) continue
        const color = isGoal ? '#922d21' : '#0c5d57'
        c.fillStyle = color
        c.strokeStyle = '#f9deb0'
        c.lineWidth = 3
        c.beginPath()
        c.arc(px, py, 28, 0, Math.PI * 2)
        c.fill()
        c.stroke()
        c.font = 'bold 27px serif'
        c.fillStyle = '#fff2d1'
        c.textAlign = 'center'
        c.fillText(isBase && isGoal ? '驻' : isGoal ? '至' : '起', px, py + 10)
      }
    }
    render()
    const release = ready(regions, () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(render)
    })
    return () => {
      release()
      cancelAnimationFrame(frame)
    }
  }, [r.path, l.id, w.serial])
  return (
    <Drawer title={'行军路线 · ' + kind} close={close}>
      <div className="textBlock routeBrief">
        <canvas
          width={820}
          height={390}
          ref={ref}
          role="img"
          aria-label={'从' + source + '前往' + tiles[last].name + '的实际行军路线'}
        />
        <div className="line">
          <b className="jade">
            {source} {coords(tiles[first])}
          </b>
          <span>→</span>
          <b className="goldText">
            {homeOwner(w, last) ? '主城' : tiles[last].name} {coords(tiles[last])}
          </b>
        </div>
        <div className="detailList">
          <div>
            <span>全程</span>
            <b>
              {lands.length} 格　{leftTime(r.duration)}
            </b>
          </div>
          <div>
            <span>途经渡口 / 他方领地</span>
            <b>
              {water} / {hostile}
            </b>
          </div>
          <div>
            <span>抵达士气 / 所需粮草</span>
            <b>
              {r.morale} / {fmt(r.rations)}
            </b>
          </div>
          <div>
            <span>预计抵达天气</span>
            <b>
              {scene} · {weatherInfo[scene]}
            </b>
          </div>
        </div>
        <p className="hint">
          驻防部队原地出发，其余部队自动选择最快的主城、要塞或城关。途经友军领地更快，敌军占领的道路耗时更长。实际路线以发令时的地图为准。
        </p>
      </div>
    </Drawer>
  )
}
