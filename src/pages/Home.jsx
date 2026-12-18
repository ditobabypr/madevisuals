import { useRef, useState } from 'react'
import HomeFilmstrip from '../components/HomeFilmstrip'
import useAutoplay from '../hooks/useAutoplay'
import './Home.css'

// Drop-in folder: save the file as public/videos/hero-header.mp4 and it
// just works, no code change needed. Keep it H.264 at 1920x1080 (level
// 4.0): 4K or VP9/AV1 files fail or stutter on many laptops and phones.
const HERO_VIDEO_URL = '/videos/hero-header.mp4'
// Portrait screens (phones) only ever show a narrow centre slice of the
// 16:9 clip, so they get that slice pre-cropped at 3:4, 480x640 (~2 MB
// instead of ~13 MB) — it starts far sooner on mobile data. Re-export it
// from hero-header.mp4 whenever that changes (see _video-backup/).
const HERO_VIDEO_MOBILE_URL = '/videos/hero-header-mobile.mp4'
const PORTRAIT_QUERY = '(max-aspect-ratio: 3/4)'

function pickHeroVideo() {
  if (typeof window === 'undefined' || !window.matchMedia) return HERO_VIDEO_URL
  return window.matchMedia(PORTRAIT_QUERY).matches ? HERO_VIDEO_MOBILE_URL : HERO_VIDEO_URL
}
// First frame of the clip — shown while the video buffers instead of black.
// JPEG rather than WebP so older Safari (macOS before Big Sur) shows it too.
const HERO_POSTER_URL = '/videos/hero-poster.jpg'

export default function Home() {
  const videoRef = useRef(null)
  // Picked once on load — rotating the phone afterwards keeps the same file
  // rather than restarting the download.
  const [heroVideo] = useState(pickHeroVideo)
  // Plays even with "reduce motion" on: it's a muted background loop and the
  // core of the page. The intro, page transitions and scroll effects are
  // what stay off for those visitors.
  useAutoplay(videoRef)

  return (
    <div className="home">
      <section className="hero">
        <div className="hero__media">
          {HERO_VIDEO_URL && (
            <video
              ref={videoRef}
              className="hero__video"
              src={heroVideo}
              poster={HERO_POSTER_URL}
              autoPlay
              preload="auto"
              muted
              loop
              playsInline
              aria-hidden="true"
            />
          )}
          <div className="hero__overlay" />
          <div className="grain" />
        </div>

        <div className="hero__statement">
          <p className="hero__statement-line">
            Made <span className="hero__statement-line--thin">to create</span>
          </p>
          <p className="hero__statement-line">
            <span className="hero__statement-line--thin">made to</span> inspire
          </p>
        </div>

        <HomeFilmstrip />
      </section>
    </div>
  )
}
