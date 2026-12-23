import { useActiveEntries } from '@/hooks/useActiveEntries'
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { twMerge } from 'tailwind-merge'
import {
  getCurrentBracketMatch,
  layoutPages,
  type BracketMatch,
} from './bracketLayout'
import BracketPagerPage from './BracketPagerPage'

const DRAG_START_PX = 8
const PAUSE_MS = 80
const GLIDE_MS = 300
const TURN_MS = 500
const EASE_IN = 0.4

type Swipe = {
  startX: number
  startY: number
  lastX: number
  lastTime: number
  velocity: number
  base: number | null
}

function getTransform(page: number): string {
  return `translateX(${-page * 100}%)`
}

function getEasing(velocity: number, distance: number): string {
  const speed = distance === 0 ? 0 : (velocity * TURN_MS) / distance
  const start = Math.min(Math.max(speed * EASE_IN, 0), 1)
  return `cubic-bezier(${EASE_IN}, ${start}, 0.2, 1)`
}

export default function BracketPager({
  matches,
  fullscreen = false,
}: Readonly<{ matches: BracketMatch[]; fullscreen?: boolean }>) {
  const { getNow } = useActiveEntries()
  const pages = layoutPages(matches)
  const height = Math.max(
    ...pages.flatMap(page => [page.stacked.height, page.besidePrevious.height])
  )
  const [selectedPage, setSelectedPage] = useState(() => {
    const current = getCurrentBracketMatch(
      matches,
      match => !!getNow('match', match.id)
    )
    const index = pages.findIndex(page =>
      page.rounds.some(round => round.matches.some(match => match === current))
    )
    return index === -1 ? pages.length - 1 : index
  })
  const activePage = Math.min(selectedPage, pages.length - 1)
  const [settledPage, setSettledPage] = useState(activePage)
  const rootRef = useRef<HTMLDivElement>(null)
  const pagerRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const swipeRef = useRef<Swipe | null>(null)
  const hasSwipedRef = useRef(false)

  useEffect(() => {
    const root = rootRef.current
    const keepSwipeHorizontal = (event: TouchEvent) => {
      const isSwiping = (swipeRef.current?.base ?? null) !== null
      if (isSwiping && event.cancelable) event.preventDefault()
    }
    root?.addEventListener('touchmove', keepSwipeHorizontal, { passive: false })
    return () => root?.removeEventListener('touchmove', keepSwipeHorizontal)
  }, [])

  useEffect(() => {
    let timeout = setTimeout(settle, TURN_MS)
    function settle() {
      if (swipeRef.current) timeout = setTimeout(settle, TURN_MS)
      else setSettledPage(activePage)
    }
    return () => clearTimeout(timeout)
  }, [activePage])

  function turnTo(index: number) {
    if (index === activePage) return
    setSelectedPage(index)
    const top = pagerRef.current?.getBoundingClientRect().top ?? 0
    const bottom = top + pages[index].stacked.height
    if (top < 0 && bottom < window.innerHeight / 3) {
      pagerRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  function startSwipe(event: PointerEvent) {
    if (!event.isPrimary) return
    hasSwipedRef.current = false
    trackRef.current?.style.removeProperty('transition-timing-function')
    if (event.pointerType === 'mouse') return
    swipeRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
      base: null,
    }
  }

  function moveSwipe(event: PointerEvent) {
    const swipe = swipeRef.current
    const track = trackRef.current
    if (!swipe || !track || !event.isPrimary) return
    const elapsed = event.timeStamp - swipe.lastTime
    if (elapsed > 0) swipe.velocity = (event.clientX - swipe.lastX) / elapsed
    swipe.lastX = event.clientX
    swipe.lastTime = event.timeStamp

    const nearest = Math.max(activePage - 1, 0)
    const furthest = Math.min(activePage + 1, pages.length - 1)
    if (swipe.base === null) {
      const horizontal = Math.abs(swipe.lastX - swipe.startX)
      if (horizontal < DRAG_START_PX) return
      if (Math.abs(event.clientY - swipe.startY) > horizontal) {
        swipeRef.current = null
        return
      }
      hasSwipedRef.current = true
      swipe.startX = swipe.lastX
      swipe.base = new DOMMatrix(getComputedStyle(track).transform).m41
      track.style.transitionProperty = 'none'
    }
    const x = swipe.base + swipe.lastX - swipe.startX
    const width = track.clientWidth
    track.style.transform = `translateX(${Math.min(-nearest * width, Math.max(-furthest * width, x))}px)`
  }

  function endSwipe(event: PointerEvent) {
    const swipe = swipeRef.current
    const track = trackRef.current
    if (!swipe || !track || !event.isPrimary) return
    swipeRef.current = null
    if (swipe.base === null) return

    const hasPaused = event.timeStamp - swipe.lastTime > PAUSE_MS
    const velocity = hasPaused ? 0 : swipe.velocity
    const glide = velocity * GLIDE_MS
    const distance = swipe.lastX - swipe.startX + glide
    const isPageTurn =
      event.type === 'pointerup' && Math.abs(distance) > track.clientWidth / 3
    const target = isPageTurn ? activePage - Math.sign(distance) : activePage
    const page = Math.min(Math.max(target, 0), pages.length - 1)
    const x = new DOMMatrix(getComputedStyle(track).transform).m41
    const remaining = -page * track.clientWidth - x
    track.style.transitionTimingFunction = getEasing(velocity, remaining)
    track.style.transitionProperty = ''
    track.style.transform = getTransform(page)
    turnTo(page)
  }

  function ignoreClickAfterSwipe(event: MouseEvent) {
    if (hasSwipedRef.current && event.detail > 0) event.stopPropagation()
  }

  function openPeekingPage(event: MouseEvent) {
    if (activePage !== settledPage) return
    const pager = pagerRef.current?.getBoundingClientRect()
    const pageWidth = trackRef.current?.clientWidth
    if (!pager || !pageWidth || activePage === pages.length - 1) return
    if (event.clientX > pager.left + pageWidth) turnTo(activePage + 1)
  }

  return (
    <div
      ref={rootRef}
      onClickCapture={ignoreClickAfterSwipe}
      onPointerDown={startSwipe}
      onPointerMove={moveSwipe}
      onPointerUp={endSwipe}
      onPointerCancel={endSwipe}
      className={twMerge(
        'flex touch-pan-y flex-col gap-3',
        fullscreen && 'h-full overflow-y-auto pb-40'
      )}>
      <nav
        className={twMerge(
          'flex justify-center',
          fullscreen && 'sticky top-0 z-10 flex-none bg-background pt-3'
        )}>
        {pages.map((page, index) => {
          const title = page.rounds.map(round => round.title).join(' / ')
          return (
            <button
              key={index}
              type='button'
              aria-label={title}
              aria-current={index === activePage ? 'step' : undefined}
              onClick={() => turnTo(index)}
              className='p-2'>
              <span
                className={twMerge(
                  'block h-1.5 w-1.5 rounded-full bg-foreground/20 transition-all',
                  index === activePage && 'w-5 bg-primary'
                )}
              />
            </button>
          )
        })}
      </nav>
      <div
        ref={pagerRef}
        onClick={openPeekingPage}
        className={twMerge(
          'flex-none scroll-mt-24 overflow-clip',
          fullscreen ? 'ml-2' : '-mx-2'
        )}>
        <div
          ref={trackRef}
          style={{ transform: getTransform(activePage), height }}
          className='flex w-[calc(100%-4rem)] transition-transform duration-500 ease-in-out will-change-transform motion-reduce:transition-none'>
          {pages.map((page, index) => (
            <BracketPagerPage
              key={index}
              page={page}
              matches={matches}
              isInteractive={index === settledPage}
              isAhead={index > activePage}
              isNext={index === activePage + 1}
              isLast={index === pages.length - 1}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
