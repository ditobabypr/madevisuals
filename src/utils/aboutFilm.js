// The About film lives in one <video> element that is created once and reused
// for the whole session, instead of being rendered by React. Reason: it plays
// with sound, and Safari only allows that on an element that was itself
// started inside a tap. TransitionContext calls primeAboutFilm() from the
// click that leads to /sobre-mi — by the time the page mounts and the cover
// lifts, the element is already unlocked (and its download already running).

// Both files are exported from _video-backup/video-made-original.MP4 without
// its bottom 15%: that strip holds the burnt-in subtitles, which a full-screen
// crop would cut on most monitors. AboutFilm.jsx draws them as text instead.
const FILM = { src: '/videos/about-film.mp4', poster: '/videos/about-film-poster.jpg' }
// 3:4 centre slice for portrait screens, with the closing card's text erased.
const FILM_MOBILE = { src: '/videos/about-film-mobile.mp4', poster: '/videos/about-film-poster-mobile.jpg' }
const PORTRAIT_QUERY = '(max-aspect-ratio: 3/4)'

let film = null

export function getAboutFilm() {
  if (film) return film
  const { src, poster } = window.matchMedia?.(PORTRAIT_QUERY).matches ? FILM_MOBILE : FILM
  film = document.createElement('video')
  film.setAttribute('playsinline', '')
  film.setAttribute('aria-hidden', 'true')
  film.tabIndex = -1
  film.loop = true
  film.preload = 'auto'
  film.poster = poster
  film.src = src
  return film
}

export const isMobileFilm = () => film?.getAttribute('src') === FILM_MOBILE.src

// Must run synchronously inside a click. play() is what unlocks the element;
// the immediate pause() keeps it silent until the page is revealed.
export function primeAboutFilm() {
  const video = getAboutFilm()
  video.play().catch(() => {})
  video.pause()
}
