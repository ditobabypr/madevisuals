import { useCallback, useEffect, useRef, useState } from 'react'
import { useTransition } from '../transitions/TransitionContext'
import { INTRO_DONE_EVENT } from '../hooks/useAutoplay'
import usePrefersReducedMotion from '../hooks/usePrefersReducedMotion'
import { getAboutFilm, isMobileFilm } from '../utils/aboutFilm'
import FilmEye from './FilmEye'
import './AboutFilm.css'

// Subtitles, timed against the film: [start, end, text] in seconds.
const CUES = [
  [0.4, 1.68, 'Detrás de cada imagen'],
  [3.28, 4.48, 'existe una idea'],
  [5.36, 6.08, 'un pequeño caos'],
  [13.68, 14.8, 'Observar'],
  [14.8, 15.8, 'Imaginar'],
  [15.8, 16.8, 'Experimentar'],
  [18.08, 19.04, 'porque crear'],
  [19.04, 19.32, 'no es'],
  [19.32, 19.56, 'reproducir'],
  [19.56, 20.24, 'lo que vemos'],
  [21.32, 22, 'sino dar forma a lo que'],
  [22, 22.32, 'imaginamos'],
]
// The film's closing card. It's part of the picture on wide screens, but falls
// outside a phone's narrow crop — there it's erased from the file and drawn here.
const END_CARD = [22.76, 27]
const TRANSCRIPT =
  'Detrás de cada imagen existe una idea, un pequeño caos. Observar, imaginar, experimentar, porque crear no es reproducir lo que vemos, sino dar forma a lo que imaginamos.'

// The pinned scroll, as shares of its length: the film closes into the pupil,
// a metal eyelid comes down over it and lifts again on the film's 3D eye,
// which stays looking around while the page moves on.
const PUPIL_AT = 0.47
const LID_FROM = 0.49
const LID_TO = 0.67
const WAKE_FROM = 0.69
const WAKE_TO = 0.9
// How quickly the circle catches up with the scroll (per 60fps frame) — turns
// the steps of a mouse wheel into one continuous movement.
const FOLLOW = 0.16
// Shape of the desktop file.
const FILM_RATIO = 1694 / 1080
const MIN_VIDEO_SCALE = 0.4
// The phone file is a closer crop: show more of it inside the pupil.
const MIN_VIDEO_SCALE_MOBILE = 0.34
// The files lost their bottom 15% (the old subtitles), so the centre of the
// shots — the eye, Luis — sits at 59% of their height, not at 50%.
const FOCUS = 0.588
// Full screen aims a bit higher: centred exactly, the tallest shot would lose
// its head behind the navbar on wide monitors.
const FOCUS_FULL = 0.54
// Phones see the whole height, with nothing spare to move — a slight zoom
// makes the room.
const PORTRAIT_ZOOM = 1.1
const VOLUME = 0.85
// Share of the volume left once the circle has closed.
const PUPIL_VOLUME = 0.2
// Longer than IntroLoader can ever last.
const INTRO_FAILSAFE_MS = 5600

const smooth = (n) => n * n * (3 - 2 * n)
const clamp01 = (n) => Math.min(1, Math.max(0, n))
const between = (n, from, to) => clamp01((n - from) / (to - from))

// Remembered while the visitor moves around the site: whoever mutes the film
// doesn't want it talking again on the next visit to the page.
let wantsSound = true

// Sound first; if the browser refuses (direct visits, reloads), silently.
async function playFilm(video) {
  video.muted = !wantsSound
  try {
    await video.play()
  } catch (error) {
    if (error.name !== 'NotAllowedError' || video.muted) return
    video.muted = true
    video.play().catch(() => {})
  }
}

// Full-screen film that closes into a circle while scrolling, until it's the
// pupil in the middle of the page title — then a metal eyelid shuts over
// it and opens again on the film's 3D eye.
export default function AboutFilm() {
  const { phase } = useTransition()
  const reducedMotion = usePrefersReducedMotion()
  const sectionRef = useRef(null)
  const lensRef = useRef(null)
  const pupilRef = useRef(null)
  const captionRef = useRef(null)
  const cardRef = useRef(null)
  const hintRef = useRef(null)
  const eyeRef = useRef(null)
  const soundRef = useRef(null)
  const onScreen = useRef(true)
  // Eyelid fully closed: the film can't be seen any more, so it rests.
  const shut = useRef(false)
  const resumeRef = useRef(null)
  const [revealed, setRevealed] = useState(false)
  const [muted, setMuted] = useState(false)
  const [paused, setPaused] = useState(true)

  // The film waits for whatever covers the page — the transition or, on a
  // direct visit, the intro — so nobody hears it before seeing it.
  useEffect(() => {
    if (phase === 'covering') return
    if (!document.querySelector('.intro-loader:not(.intro-loader--exit)')) {
      setRevealed(true)
      return
    }
    const done = () => setRevealed(true)
    const failsafe = setTimeout(done, INTRO_FAILSAFE_MS)
    window.addEventListener(INTRO_DONE_EVENT, done)
    return () => {
      clearTimeout(failsafe)
      window.removeEventListener(INTRO_DONE_EVENT, done)
    }
  }, [phase])

  // Adopt the shared element and mirror its state on the button.
  useEffect(() => {
    const video = getAboutFilm()
    video.className = 'about-film__video'
    lensRef.current.appendChild(video)
    const sync = () => {
      setMuted(video.muted)
      setPaused(video.paused)
    }
    sync()
    const events = ['play', 'pause', 'volumechange']
    events.forEach((type) => video.addEventListener(type, sync))
    return () => {
      events.forEach((type) => video.removeEventListener(type, sync))
      video.pause()
      video.remove()
      if (video.readyState) video.currentTime = 0
    }
  }, [])

  // Playback: start once revealed, rest while out of view or in a background
  // tab, and turn the sound on with the first tap if it was blocked.
  useEffect(() => {
    if (!revealed || reducedMotion) return
    const video = getAboutFilm()

    const resume = () => {
      if (onScreen.current && !shut.current && video.paused && !document.hidden) playFilm(video)
    }
    resumeRef.current = resume
    const onVisibility = () => (document.hidden ? video.pause() : resume())
    const onGesture = (e) => {
      // Links leave the page and the film's button handles itself.
      if (!onScreen.current || shut.current || e.target.closest?.('a, button')) return
      if (video.paused || (video.muted && wantsSound)) playFilm(video)
    }

    resume()
    video.addEventListener('canplay', resume)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', resume)
    window.addEventListener('click', onGesture)

    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry.isIntersecting
      if (entry.isIntersecting) resume()
      else video.pause()
    })
    observer.observe(sectionRef.current)

    return () => {
      resumeRef.current = null
      video.removeEventListener('canplay', resume)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('click', onGesture)
      observer.disconnect()
    }
  }, [revealed, reducedMotion])

  // Scroll → circle. Written straight to the styles: no React render per frame.
  useEffect(() => {
    const video = getAboutFilm()
    const lens = lensRef.current
    if (reducedMotion) {
      lens.style.clipPath = ''
      video.style.cssText = ''
      video.volume = VOLUME
      shut.current = false
      lens.style.visibility = ''
      eyeRef.current.set(0, 0)
      soundRef.current.style.cssText = ''
      return
    }

    let frame = 0
    let last = 0
    let current = null
    let size

    const measure = () => {
      const { clientWidth: w, clientHeight: h } = lens
      size = {
        half: Math.min(w, h) / 2,
        full: Math.hypot(w, h) / 2 + 2,
        pupil: pupilRef.current.offsetWidth / 2,
        travel: sectionRef.current.offsetHeight - h,
      }
      // Place the picture so its focus lands mid-screen, as far as it can
      // move without leaving a gap.
      const height = isMobileFilm() ? h * PORTRAIT_ZOOM : Math.max(h, w / FILM_RATIO)
      const top = Math.min(height - h, Math.max(0, height * FOCUS_FULL - h / 2))
      size.below = height - top - h / 2
      // In the phone's closer crop, lifting it further would cut Luis's face.
      size.offCentre = isMobileFilm() ? 0 : Math.max(0, height * FOCUS - top - h / 2)
      size.minScale = isMobileFilm() ? MIN_VIDEO_SCALE_MOBILE : MIN_VIDEO_SCALE
      video.style.height = `${height}px`
      video.style.top = `${-top}px`
      video.style.transformOrigin = `50% ${top + h / 2}px`
    }

    const draw = (p, closing, awake) => {
      // Constant *ratio* per step, so it reads as a steady close instead of
      // collapsing at the end; eased at both ends.
      const radius = size.full * (size.pupil / size.full) ** smooth(p)
      // The picture shrinks along with the circle (always covering it), so
      // the pupil still shows the scene and not just its centre.
      const scale = size.minScale + (1 - size.minScale) * Math.min(1, radius / size.half)
      lens.style.clipPath = p > 0 ? `circle(${radius.toFixed(1)}px at 50% 50%)` : 'none'
      // As the circle leaves room around it, finish centring the picture.
      const lift = Math.max(0, Math.min(size.offCentre * scale, size.below * scale - radius))
      video.style.transform = `translateY(${(-lift).toFixed(1)}px) scale(${scale.toFixed(4)})`
      const ui = clamp01(1 - p * 5)
      captionRef.current.style.opacity = ui
      cardRef.current.style.opacity = ui
      hintRef.current.style.opacity = ui
      // Behind the closed lid, the film gives way to the eye.
      lens.style.visibility = closing === 1 ? 'hidden' : ''
      eyeRef.current.set(smooth(closing), smooth(awake))
      soundRef.current.style.opacity = 1 - closing
      soundRef.current.style.visibility = closing === 1 ? 'hidden' : ''
    }

    const tick = (now) => {
      const { top } = sectionRef.current.getBoundingClientRect()
      const target = clamp01(-top / size.travel)
      const step = last ? 1 - (1 - FOLLOW) ** ((now - last) / 16.7) : FOLLOW
      last = now
      current = current === null ? target : current + (target - current) * step
      if (Math.abs(target - current) < 0.0005) current = target
      const p = clamp01(current / PUPIL_AT)
      // Without WebGL there's no eye to show: the film just stays in its circle.
      const closing = eyeRef.current.ready ? between(current, LID_FROM, LID_TO) : 0
      draw(p, closing, closing === 1 ? between(current, WAKE_FROM, WAKE_TO) : 0)

      if (shut.current !== (closing === 1)) {
        shut.current = closing === 1
        if (shut.current) video.pause()
        else resumeRef.current?.()
      }

      // Quieter as it closes, silent by the time it's shut.
      // (iOS ignores this: volume there belongs to the hardware buttons.)
      video.volume = VOLUME * (1 - (1 - PUPIL_VOLUME) * p) * (1 - closing)

      if (current === target) {
        frame = 0
        last = 0
      } else frame = requestAnimationFrame(tick)
    }
    const request = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const onResize = () => {
      measure()
      request()
    }

    onResize()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', onResize)
    }
  }, [reducedMotion])

  // Subtitles — some cues last a quarter of a second, too short for
  // timeupdate (~4 per second), so they follow the film frame by frame.
  useEffect(() => {
    if (paused) return
    const video = getAboutFilm()
    const caption = captionRef.current
    let shown = null
    let frame = requestAnimationFrame(function tick() {
      const t = video.currentTime
      const text = CUES.find(([start, end]) => t >= start && t < end)?.[2] ?? ''
      if (text !== shown) caption.textContent = shown = text
      cardRef.current.hidden = !(isMobileFilm() && t >= END_CARD[0] && t < END_CARD[1])
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [paused])

  const toggle = useCallback(() => {
    const video = getAboutFilm()
    if (video.paused || video.muted) {
      wantsSound = true
      playFilm(video)
    } else {
      wantsSound = false
      video.muted = true
    }
  }, [])

  const label = paused ? 'Reproducir' : muted ? 'Activar sonido' : 'Silenciar'

  return (
    <section ref={sectionRef} className={`about-film ${reducedMotion ? 'about-film--static' : ''}`}>
      <div className="about-film__stage">
        <h1 className="page-title about-film__title">
          <span>Behind</span>
          <span ref={pupilRef} className="about-film__pupil" aria-hidden="true" />
          <span>the eye</span>
        </h1>

        <div ref={lensRef} className="about-film__lens" />
        <FilmEye ref={eyeRef} className="about-film__eye" />
        <p className="sr-only">{TRANSCRIPT}</p>

        <div className="about-film__ui">
          <p ref={captionRef} className="about-film__caption" aria-hidden="true" />
          <p ref={cardRef} className="about-film__card" aria-hidden="true" hidden>
            <span>made creative</span>
            <span>[made to inspire]</span>
          </p>
          <span ref={hintRef} className="about-film__hint" aria-hidden="true">
            Scroll
          </span>
          <button ref={soundRef} type="button" className="about-film__sound" onClick={toggle}>
            <span
              className={`about-film__bars ${!paused && !muted ? 'about-film__bars--on' : ''}`}
              aria-hidden="true"
            >
              <i />
              <i />
              <i />
              <i />
            </span>
            {label}
          </button>
        </div>
      </div>
    </section>
  )
}
