// Time window for a chart. `start` is inclusive and `end` is exclusive.
// An infinite end stays pinned to the latest point.

export function sliceSpan(items, span) {
  const count = items.length
  if (!count) return items
  const end = Math.min(count, Number.isFinite(span.end) ? span.end : count)
  const start = Math.max(0, Math.min(span.start || 0, Math.max(0, end - 2)))
  return items.slice(start, end)
}

export function applyWheelZoom(event, { plotLeft, plotRight, count, start, end, minSpan = 40 }) {
  if (!event.deltaY) return null
  event.preventDefault()
  if (count < 2) return null
  const rect = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - rect.left
  const width = Math.max(1, rect.width - plotLeft - plotRight)
  const t = Math.min(1, Math.max(0, (x - plotLeft) / width))
  const span = Math.max(2, end - start)
  const anchor = start + t * (span - 1)
  const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
  const strength = Math.min(1.6, Math.max(0.08, Math.abs(pixels) / 100))
  const factor = pixels < 0 ? 1 - 0.28 * strength : 1 + 0.4 * strength
  const floor = Math.min(minSpan, count)
  let next = Math.round(span * factor)
  next = Math.max(floor, Math.min(count, next))
  if (next === span) return null
  let nextStart = Math.round(anchor - t * (next - 1))
  let nextEnd = nextStart + next
  if (nextStart < 0) {
    nextEnd -= nextStart
    nextStart = 0
  }
  if (nextEnd > count) {
    nextStart -= nextEnd - count
    nextEnd = count
  }
  nextStart = Math.max(0, nextStart)
  nextEnd = Math.min(count, Math.max(nextStart + Math.min(2, count), nextEnd))
  if (nextStart === start && nextEnd === end) return null
  return { start: nextStart, end: nextEnd }
}

export const gestureTitle = 'Drag the chart or the bar below to move. Shift-drag or right-drag a box to zoom. Double-click to reset. Scroll to zoom.'

function settle(start, end, count, minSpan) {
  const floor = Math.min(minSpan, Math.max(2, count))
  let nextStart = Math.round(start)
  let nextEnd = Math.round(end)
  if (nextEnd - nextStart < floor) {
    const mid = (nextStart + nextEnd) / 2
    nextStart = Math.round(mid - floor / 2)
    nextEnd = nextStart + floor
  }
  if (nextStart < 0) {
    nextEnd -= nextStart
    nextStart = 0
  }
  if (nextEnd > count) {
    nextStart -= nextEnd - count
    nextEnd = count
  }
  nextStart = Math.max(0, nextStart)
  nextEnd = Math.min(count, Math.max(nextStart + Math.min(2, count), nextEnd))
  return { start: nextStart, end: nextEnd }
}

export function panSpan(dx, { plotWidth, count, start, end }) {
  const span = Math.max(2, end - start)
  if (!(plotWidth > 0) || count < 2 || !dx) return null
  const shift = Math.round((-dx / plotWidth) * (span - 1))
  if (!shift) return null
  let nextStart = start + shift
  let nextEnd = nextStart + span
  if (nextStart < 0) {
    nextEnd -= nextStart
    nextStart = 0
  }
  if (nextEnd > count) {
    nextStart -= nextEnd - count
    nextEnd = count
  }
  nextStart = Math.max(0, nextStart)
  nextEnd = Math.min(count, nextEnd)
  if (nextEnd - nextStart < 2 || (nextStart === start && nextEnd === end)) return null
  return { start: nextStart, end: nextEnd }
}

function moveSpan(start, span, count) {
  let nextStart = Math.round(start)
  let nextEnd = nextStart + span
  if (nextStart < 0) {
    nextEnd -= nextStart
    nextStart = 0
  }
  if (nextEnd > count) {
    nextStart -= nextEnd - count
    nextEnd = count
  }
  nextStart = Math.max(0, nextStart)
  nextEnd = Math.min(count, nextEnd)
  if (nextEnd - nextStart < 2) return null
  return { start: nextStart, end: nextEnd }
}

// Drag keeps the span length. A track click (`fromX == null`) centers that span on the pointer.
export function scrollSpan(pointerX, { width, thumbWidth = 0, count, start, end, fromX = null, fromStart = start }) {
  const span = end - start
  if (!(width > 0) || count < 2 || span < 2 || span >= count) return null
  let nextStart
  if (fromX == null) {
    const t = Math.min(1, Math.max(0, pointerX / width))
    nextStart = t * count - span / 2
  } else {
    const room = Math.max(1, count - span)
    const maxLeft = Math.max(1, width - thumbWidth)
    nextStart = fromStart + ((pointerX - fromX) / maxLeft) * room
  }
  const next = moveSpan(nextStart, span, count)
  if (!next || (next.start === start && next.end === end)) return null
  return next
}

export function boxSpan(x0, x1, { plotLeft, plotWidth, count, start, end, minSpan = 40 }) {
  if (!(plotWidth > 0) || count < 2) return null
  const left = Math.min(x0, x1)
  const right = Math.max(x0, x1)
  if (right <= plotLeft || left >= plotLeft + plotWidth) return null
  const t0 = Math.min(1, Math.max(0, (left - plotLeft) / plotWidth))
  const t1 = Math.min(1, Math.max(0, (right - plotLeft) / plotWidth))
  const span = Math.max(2, end - start)
  const next = settle(start + t0 * (span - 1), start + t1 * (span - 1) + 1, count, minSpan)
  if (next.start === start && next.end === end) return null
  return next
}

export function bindChartGestures(el, { geometry, readSpan, writeSpan, reset, hover, leave, select }) {
  const host = el.classList.contains('plot') ? el : el.parentElement
  let box = host.querySelector(':scope > .zoom-box')
  if (!box) {
    box = document.createElement('div')
    box.className = 'zoom-box'
    box.hidden = true
    host.append(box)
  }
  el.title = gestureTitle
  let mode = ''
  let pointerId = 0
  let active = false
  let originX = 0
  let originY = 0
  let lastX = 0
  let suppressClick = false
  let selectTimer = 0

  const placeBox = (x0, y0, x1, y1) => {
    const rect = el.getBoundingClientRect()
    const clamp = (value, max) => Math.max(0, Math.min(max, value))
    const left = clamp(Math.min(x0, x1), rect.width)
    const top = clamp(Math.min(y0, y1), rect.height)
    const right = clamp(Math.max(x0, x1), rect.width)
    const bottom = clamp(Math.max(y0, y1), rect.height)
    box.hidden = false
    box.style.left = `${left}px`
    box.style.top = `${top}px`
    box.style.width = `${Math.max(1, right - left)}px`
    box.style.height = `${Math.max(1, bottom - top)}px`
  }

  const localPoint = (event) => {
    const rect = el.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, rect }
  }

  const onDown = (event) => {
    if (event.pointerType !== 'mouse') {
      hover?.(event)
      return
    }
    if (event.button !== 0 && event.button !== 2) return
    if (!geometry()) {
      hover?.(event)
      return
    }
    active = true
    pointerId = event.pointerId
    originX = lastX = event.clientX
    originY = event.clientY
    mode = event.button === 2 || event.shiftKey || event.altKey ? 'box' : 'pending'
    try { el.setPointerCapture?.(event.pointerId) } catch { /* A synthetic pointer has nothing to capture. */ }
    if (mode === 'box') {
      if (event.button === 2) event.preventDefault()
      leave?.(event)
      const point = localPoint(event)
      placeBox(point.x, point.y, point.x, point.y)
      return
    }
    hover?.(event)
  }

  const onMove = (event) => {
    if (!active || event.pointerId !== pointerId) {
      if (!active) hover?.(event)
      return
    }
    if (mode === 'pending') {
      if (Math.hypot(event.clientX - originX, event.clientY - originY) < 5) {
        hover?.(event)
        return
      }
      mode = 'pan'
      host.classList.add('is-panning')
      leave?.(event)
    }
    if (mode === 'pan') {
      event.preventDefault()
      const dx = event.clientX - lastX
      lastX = event.clientX
      const rect = el.getBoundingClientRect()
      const geom = geometry()
      const window = readSpan()
      if (!geom || !window) return
      const plotWidth = Math.max(1, rect.width - geom.plotLeft - geom.plotRight)
      const next = panSpan(dx, { plotWidth, ...window })
      if (next) writeSpan(next)
      return
    }
    const point = localPoint(event)
    const origin = localPoint({ clientX: originX, clientY: originY })
    placeBox(origin.x, origin.y, point.x, point.y)
  }

  const finish = (event, commit) => {
    if (!active || event.pointerId !== pointerId) return
    const done = mode
    active = false
    mode = ''
    host.classList.remove('is-panning')
    box.hidden = true
    try { el.releasePointerCapture(event.pointerId) } catch { /* already released */ }
    if (!commit) return
    const moved = Math.hypot(event.clientX - originX, event.clientY - originY)
    if (done === 'pan' || (done === 'box' && moved >= 5)) suppressClick = true
    if (done !== 'box' || Math.abs(event.clientX - originX) < 8) return
    const rect = el.getBoundingClientRect()
    const geom = geometry()
    const window = readSpan()
    if (!geom || !window) return
    const plotWidth = Math.max(1, rect.width - geom.plotLeft - geom.plotRight)
    const next = boxSpan(originX - rect.left, event.clientX - rect.left, {
      plotLeft: geom.plotLeft,
      plotWidth,
      ...window,
    })
    if (next) writeSpan(next)
  }

  const onClick = (event) => {
    if (suppressClick) {
      suppressClick = false
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (event.detail > 1 || !select) return
    clearTimeout(selectTimer)
    const point = { clientX: event.clientX, clientY: event.clientY }
    selectTimer = setTimeout(() => select(point), 350)
  }

  const onDouble = (event) => {
    clearTimeout(selectTimer)
    event.preventDefault()
    reset?.()
  }

  const onMenu = (event) => {
    if (!suppressClick) return
    suppressClick = false
    event.preventDefault()
  }

  const onLeave = (event) => {
    if (active) return
    leave?.(event)
  }

  const onUp = (event) => finish(event, true)
  const onCancel = (event) => finish(event, false)
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onCancel)
  el.addEventListener('pointerleave', onLeave)
  el.addEventListener('click', onClick)
  el.addEventListener('dblclick', onDouble)
  el.addEventListener('contextmenu', onMenu)

  if (host.nextElementSibling?.classList.contains('chart-scroll')) host.nextElementSibling.remove()
  const bar = document.createElement('div')
  bar.className = 'chart-scroll'
  bar.tabIndex = 0
  bar.setAttribute('role', 'scrollbar')
  bar.setAttribute('aria-orientation', 'horizontal')
  bar.setAttribute('aria-label', 'Drag to move the chart')
  bar.setAttribute('aria-valuemin', '0')
  if (host.id) bar.setAttribute('aria-controls', host.id)
  const thumb = document.createElement('div')
  thumb.className = 'chart-scroll-thumb'
  bar.append(thumb)
  host.after(bar)

  const sync = () => {
    if (!bar.isConnected) return
    const window = readSpan()
    if (!window) return
    const width = bar.clientWidth
    if (width < 8) return
    const { count, start, end } = window
    const span = Math.max(0, end - start)
    const full = span >= count
    const thumbWidth = full ? width : Math.min(width, Math.max(28, (span / count) * width))
    const maxLeft = Math.max(0, width - thumbWidth)
    const room = Math.max(1, count - span)
    const left = full ? 0 : maxLeft * (start / room)
    thumb.style.width = `${thumbWidth}px`
    thumb.style.transform = `translateX(${left}px)`
    bar.classList.toggle('is-full', full)
    bar.setAttribute('aria-valuemax', String(full ? 0 : Math.max(0, count - span)))
    bar.setAttribute('aria-valuenow', String(Math.round(start)))
    bar.setAttribute('aria-valuetext', full ? 'Full history' : `${span} of ${count} points`)
  }

  let drag = null
  const onThumbDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    const window = readSpan()
    if (!window || window.end - window.start >= window.count) return
    drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      start: window.start,
      span: window.end - window.start,
      count: window.count,
      width: bar.clientWidth,
      thumbWidth: thumb.getBoundingClientRect().width,
    }
    bar.classList.add('is-dragging')
    bar.focus({ preventScroll: true })
    try { thumb.setPointerCapture(event.pointerId) } catch { /* A synthetic pointer has nothing to capture. */ }
  }
  const onThumbMove = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return
    event.preventDefault()
    const current = readSpan()
    if (!current) return
    const next = scrollSpan(event.clientX, {
      width: drag.width,
      thumbWidth: drag.thumbWidth,
      count: drag.count,
      start: current.start,
      end: current.end,
      fromX: drag.x,
      fromStart: drag.start,
    })
    if (next) writeSpan(next)
  }
  const onThumbUp = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return
    drag = null
    bar.classList.remove('is-dragging')
    try { thumb.releasePointerCapture(event.pointerId) } catch { /* already released */ }
  }
  const onTrackDown = (event) => {
    if (event.target === thumb) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    const window = readSpan()
    if (!window) return
    const x = event.clientX - bar.getBoundingClientRect().left - bar.clientLeft
    const next = scrollSpan(x, {
      width: bar.clientWidth,
      count: window.count,
      start: window.start,
      end: window.end,
    })
    if (next) writeSpan(next)
    bar.focus({ preventScroll: true })
  }
  const onBarKey = (event) => {
    const window = readSpan()
    if (!window) return
    const span = window.end - window.start
    const keys = event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End'
    if (!keys) return
    event.preventDefault()
    if (span >= window.count) return
    const step = Math.max(1, Math.round(span * 0.1))
    let nextStart = window.start
    if (event.key === 'ArrowLeft') nextStart -= step
    else if (event.key === 'ArrowRight') nextStart += step
    else if (event.key === 'Home') nextStart = 0
    else nextStart = window.count - span
    const next = moveSpan(nextStart, span, window.count)
    if (next && (next.start !== window.start || next.end !== window.end)) writeSpan(next)
  }
  thumb.addEventListener('pointerdown', onThumbDown)
  thumb.addEventListener('pointermove', onThumbMove)
  thumb.addEventListener('pointerup', onThumbUp)
  thumb.addEventListener('pointercancel', onThumbUp)
  bar.addEventListener('pointerdown', onTrackDown)
  bar.addEventListener('keydown', onBarKey)

  const destroy = () => {
    clearTimeout(selectTimer)
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onCancel)
    el.removeEventListener('pointerleave', onLeave)
    el.removeEventListener('click', onClick)
    el.removeEventListener('dblclick', onDouble)
    el.removeEventListener('contextmenu', onMenu)
    thumb.removeEventListener('pointerdown', onThumbDown)
    thumb.removeEventListener('pointermove', onThumbMove)
    thumb.removeEventListener('pointerup', onThumbUp)
    thumb.removeEventListener('pointercancel', onThumbUp)
    bar.removeEventListener('pointerdown', onTrackDown)
    bar.removeEventListener('keydown', onBarKey)
    host.classList.remove('is-panning')
    box.hidden = true
    bar.remove()
  }
  destroy.sync = sync
  sync()
  return destroy
}
