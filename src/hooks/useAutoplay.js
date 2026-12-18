import { useEffect } from 'react'

// Only some of these count as a user activation (click, touchend, keydown…);
// scroll and touchstart don't, so a play() from them can still be refused.
const RETRY_EVENTS = ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown', 'scroll']
// Every point at which the clip may have just become playable.
const READY_EVENTS = ['loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough']
// Fired by IntroLoader once the intro hands the page over.
export const INTRO_DONE_EVENT = 'intro:done'
// Watchdog: on a first, uncached visit on mobile data the browser can
// reject the first play() or quietly park the download, and nothing else
// would ever ask again (a reload "fixed" it only because the file was then
// cached). Keep nudging until the clip is actually running.
const WATCHDOG_MS = 800
const WATCHDOG_MAX_MS = 30000
// No data at all after this long → the download stalled; restart it.
const STALL_RELOAD_MS = 4000

// Makes a decorative background video start reliably, on phones too. The
// autoPlay attribute alone isn't enough: React sets `muted` only as a
// property (Safari wants the attribute before it allows autoplay), the
// first play() can be rejected while nothing is buffered yet, and iOS Low
// Power Mode (and Safari's per-site autoplay setting) blocks autoplay
// outright — in that case it retries on every tap/click/key/scroll until
// the clip is actually playing, since the first of those may not count as
// a user gesture.
//
// It also pauses the clip while it's scrolled out of view (e.g. Work's
// blurred header once you're down in the grid) — decoding and filtering
// frames nobody can see only costs battery and smoothness on phones.
export default function useAutoplay(ref, enabled = true) {
  useEffect(() => {
    const video = ref.current
    if (!video || !enabled) return

    video.muted = true
    video.defaultMuted = true
    video.setAttribute('muted', '')
    video.setAttribute('playsinline', '')

    let onScreen = true
    const tryPlay = () => {
      if (onScreen && video.paused && document.visibilityState !== 'hidden') {
        video.play().catch(() => {})
      }
    }
    // Gesture retries stay armed until playback really starts — dropping
    // them after the first event left a blocked clip frozen if that event
    // was a scroll, which the browser doesn't accept as permission.
    const onGesture = () => tryPlay()
    const stopGestureRetry = () =>
      RETRY_EVENTS.forEach((type) => window.removeEventListener(type, onGesture))
    // 'playing' can still arrive after the browser has paused the clip
    // again (a refused autoplay), so check it's really running.
    const onPlaying = () => !video.paused && stopGestureRetry()
    const onVisibility = () => document.visibilityState === 'visible' && tryPlay()

    tryPlay()
    READY_EVENTS.forEach((type) => video.addEventListener(type, tryPlay))
    RETRY_EVENTS.forEach((type) => window.addEventListener(type, onGesture, { passive: true }))
    video.addEventListener('playing', onPlaying)
    window.addEventListener(INTRO_DONE_EVENT, tryPlay)
    window.addEventListener('pageshow', tryPlay)
    document.addEventListener('visibilitychange', onVisibility)

    const startedAt = performance.now()
    let reloaded = false
    const watchdog = setInterval(() => {
      const elapsed = performance.now() - startedAt
      if (elapsed > WATCHDOG_MAX_MS || (!video.paused && video.readyState >= 3)) {
        clearInterval(watchdog)
        return
      }
      if (!reloaded && elapsed > STALL_RELOAD_MS && video.readyState === 0 && video.networkState !== 2) {
        reloaded = true
        video.load()
      }
      tryPlay()
    }, WATCHDOG_MS)

    let observer
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting
        if (onScreen) tryPlay()
        else video.pause()
      })
      observer.observe(video)
    }

    return () => {
      clearInterval(watchdog)
      READY_EVENTS.forEach((type) => video.removeEventListener(type, tryPlay))
      video.removeEventListener('playing', onPlaying)
      stopGestureRetry()
      window.removeEventListener(INTRO_DONE_EVENT, tryPlay)
      window.removeEventListener('pageshow', tryPlay)
      document.removeEventListener('visibilitychange', onVisibility)
      observer?.disconnect()
    }
  }, [ref, enabled])
}
