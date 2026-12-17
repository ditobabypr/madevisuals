import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

// The 3D eye from the film ("un pequeño caos", 5.6s), rebuilt so it can move.
// The metal — eyelid and shell — is a still taken from the 4K original; the
// shader wraps it on a sphere, which is what lets the lid slide. The iris is drawn from measurements of that same frame, because the
// film only ever shows the half of it that the lid leaves uncovered.
const TEXTURE = '/videos/about-film-eye.webp'
// How far each one reaches from the centre, in ball radii. The canvas leaves
// room for the light around the ball; AboutFilm.css sizes it to match.
const TEXTURE_SPAN = 1.04
const CANVAS_SPAN = 1.4

// Height of the lid's edge, in degrees around the ball: 0 = straight ahead.
const LID_UP = 88
const LID_DOWN = -90
const LID_BLINK = -64
const LID_FILM = 15.5
const LID_AWAKE = 30
// Furthest it looks to each side, in degrees.
const GAZE_X = 27
const GAZE_Y = 17
// With the pointer still (or on a touch screen) it looks around by itself.
const IDLE_AFTER_MS = 2600
const BLINK_MS = 260

const VERTEX = `
attribute vec2 corner;
varying vec2 p;
void main() {
  p = corner * ${CANVAS_SPAN.toFixed(2)};
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
varying vec2 p;
uniform sampler2D film;
uniform float lid;    // lid edge, radians
uniform vec2 gaze;    // yaw, pitch, radians
uniform float eye;    // 0 = only the lid, over the page's film; 1 = the eye
uniform float px;     // one pixel, in ball radii

const float LID0 = ${((LID_FILM * Math.PI) / 180).toFixed(5)};
const float TOP = 1.5708;
const float BALL = 0.913; // the eyeball sits just inside the lid

float photo(vec2 q) {
  return texture2D(film, q / ${(TEXTURE_SPAN * 2).toFixed(2)} + 0.5).r;
}
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// A circle painted on the eyeball: axis it's centred on, and its radius.
float disc(vec3 n, vec2 axis, float radius) {
  vec3 a = vec3(axis, sqrt(1.0 - dot(axis, axis)));
  float d = distance(n, a) - 2.0 * sin(asin(radius) * 0.5);
  return smoothstep(px * 1.2, -px * 1.2, d);
}

void main() {
  float r = length(p);
  float z = sqrt(max(1.0 - r * r, 0.0));
  float phi = atan(p.y, max(z, 1e-4));

  // The key light spilling over the top right edge, hugging the ball.
  float toLight = max(dot(p / max(r, 1e-4), normalize(vec2(0.72, 0.62))), 0.0);
  float spill = smoothstep(${CANVAS_SPAN.toFixed(2)}, 1.0, r) * exp(-9.0 * max(r - 1.0, 0.0));
  float covered = smoothstep(-0.2, 0.9, LID0 + 0.35 - lid);
  vec4 color = vec4(0.34 * spill * pow(toLight, 3.0) * mix(covered, 1.0, eye));

  // Shade the lid casts right under its edge.
  float shade = smoothstep(0.015, 0.26, lid - phi);

  // Over the film: that shade, and a darker rim that turns the flat picture
  // into a ball as the lid comes down.
  if (eye < 0.5) {
    float round = smoothstep(0.55, 1.0, r) * 0.75 * smoothstep(1.53, 1.1, lid);
    float dark = max(round, 1.0 - shade) * smoothstep(1.0 + px, 1.0 - px, r);
    color = mix(color, vec4(0.0, 0.0, 0.0, 1.0), dark);
  }

  // Eyeball.
  float ballEdge = smoothstep(BALL + px, BALL - px, r) * eye;
  if (ballEdge > 0.0) {
    vec3 n = vec3(p / BALL, 0.0);
    n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.0));
    float shell = mix(photo(p), 0.045, smoothstep(LID0 - 0.40, LID0 - 0.04, phi));

    // Undo the gaze to land on the iris as painted.
    float cy = cos(gaze.x), sy = sin(gaze.x), cp = cos(gaze.y), sp = sin(gaze.y);
    vec3 m = vec3(cy * n.x - sy * n.z, n.y, sy * n.x + cy * n.z);
    m = vec3(m.x, cp * m.y - sp * m.z, sp * m.y + cp * m.z);

    float socket = disc(m, vec2(0.030, 0.055), 0.715);
    float ring = disc(m, vec2(0.030, 0.055), 0.680);
    float gap = disc(m, vec2(-0.015, -0.010), 0.468);
    float inner = disc(m, vec2(0.0), 0.262);
    float pupil = disc(m, vec2(-0.075, 0.028), 0.172);
    float white = max(ring * (1.0 - gap), inner * (1.0 - pupil));

    float wear = 0.82 + 0.13 * noise(m.xy * 5.0) + 0.09 * noise(m.xy * 42.0);
    wear -= 0.07 * smoothstep(0.62, 0.9, noise(m.xy * 17.0 + 7.0));
    float light = 0.10 + 0.86 * pow(max(dot(n, normalize(vec3(0.72, 0.16, 0.60))), 0.0), 1.5);
    float iris = mix(0.035, light * wear, white);
    // Window reflection: belongs to the room, so it doesn't turn with the eye.
    vec2 w = p - vec2(0.235, 0.135);
    w = vec2(w.x * 0.99 + w.y * 0.14, w.y * 0.99 - w.x * 0.14);
    vec2 pane = max(abs(w) - vec2(0.030, 0.026), 0.0);
    float window = smoothstep(0.034, 0.006, length(pane));
    iris += window * (0.5 + 2.0 * w.x) * (1.0 - 0.45 * white);

    float body = mix(shell, 0.03, socket);
    body = mix(body, iris, max(ring, window * socket));
    body *= mix(0.06, 1.0, shade);
    // Rim light, so the dark shell stands out from the dark page.
    float below = max(dot(p / max(r, 1e-4), normalize(vec2(0.75, -0.65))), 0.0);
    body += pow(r / BALL, 16.0) * (0.05 + 0.20 * below * below);
    color = mix(color, vec4(vec3(body), 1.0), ballEdge);
  }

  // Lid: the film's own pixels, stretched from its edge up to the top.
  float lidEdge = smoothstep(1.0 + px, 1.0 - px, r) * smoothstep(-px, px, phi - lid);
  if (lidEdge > 0.0) {
    float from = LID0 + (phi - lid) * (TOP - LID0) / (TOP - lid);
    float reach = sqrt(max(1.0 - p.x * p.x, 0.0));
    float metal = photo(vec2(p.x, reach * sin(clamp(from, LID0 + 0.012, TOP))) * 0.997);
    // A thin lip, so the edge reads when it crosses the dark part of the ball.
    metal += 0.16 * smoothstep(0.035, 0.0, phi - lid) * (0.35 + 0.65 * smoothstep(-0.6, 0.7, p.x));
    color = mix(color, vec4(vec3(metal), 1.0), lidEdge);
  }

  gl_FragColor = color;
}`

const rad = (deg) => (deg * Math.PI) / 180
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const random = (min, max) => min + Math.random() * (max - min)

function createRenderer(canvas, image) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  const at = (name) => gl.getUniformLocation(program, name)
  const uniforms = { lid: at('lid'), gaze: at('gaze'), eye: at('eye'), px: at('px') }

  return ({ lid, yaw, pitch, eye }) => {
    const side = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2))
    if (canvas.width !== side) canvas.width = canvas.height = side
    gl.viewport(0, 0, side, side)
    gl.uniform1f(uniforms.lid, rad(lid))
    gl.uniform2f(uniforms.gaze, rad(yaw), rad(pitch))
    gl.uniform1f(uniforms.eye, eye)
    gl.uniform1f(uniforms.px, (CANVAS_SPAN * 2) / side)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

// Driven from the scroll through its ref: set(closing, awake), both 0 … 1.
// First the lid comes down over whatever is behind the canvas (the film, in
// its circle); once shut, it lifts again with the eye underneath.
// `ready` stays false if WebGL or the texture aren't available, so the caller
// can simply leave the eye out.
const FilmEye = forwardRef(function FilmEye({ className }, ref) {
  const canvasRef = useRef(null)
  const state = useRef({ ready: false, closing: 0, awake: 0 })
  const wake = useRef(() => {})

  useImperativeHandle(
    ref,
    () => ({
      get ready() {
        return state.current.ready
      },
      set(closing, awake) {
        const s = state.current
        if (s.closing === closing && s.awake === awake) return
        s.closing = closing
        s.awake = awake
        canvasRef.current.style.visibility = closing > 0 ? 'visible' : 'hidden'
        // Fits the film's circle, then comes forward as it wakes up.
        canvasRef.current.style.transform = `translate(-50%, -50%) scale(${(0.92 + 0.08 * awake).toFixed(4)})`
        wake.current()
      },
    }),
    []
  )

  useEffect(() => {
    const canvas = canvasRef.current
    const s = state.current
    let render = null
    let frame = 0
    let onScreen = false
    let last = 0
    let yaw = 0
    let pitch = 0
    let pointer = null
    let pointerAt = -Infinity
    let glance = { yaw: 0, pitch: 0, until: 0 }
    let blinkAt = 0

    const look = (now) => {
      if (pointer && now - pointerAt < IDLE_AFTER_MS) {
        const box = canvas.getBoundingClientRect()
        const dx = pointer.x - (box.left + box.width / 2)
        const dy = pointer.y - (box.top + box.height / 2)
        return {
          yaw: clamp(dx / (window.innerWidth * 0.4), -1, 1) * GAZE_X,
          pitch: clamp(-dy / (window.innerHeight * 0.45), -1, 1) * GAZE_Y,
        }
      }
      if (now > glance.until) {
        // Keeps coming back to the visitor between glances.
        const away = glance.yaw === 0 && glance.pitch === 0
        glance = {
          yaw: away ? random(-0.8, 0.8) * GAZE_X : 0,
          pitch: away ? random(-0.8, 0.5) * GAZE_Y : 0,
          until: now + (away ? random(700, 1500) : random(1200, 2600)),
        }
      }
      return glance
    }

    const tick = (now) => {
      const step = last ? Math.min((now - last) / 16.7, 4) : 1
      last = now

      const target = look(now)
      const follow = 1 - 0.82 ** step
      yaw += (target.yaw - yaw) * follow
      pitch += (target.pitch - pitch) * follow

      if (!blinkAt || now > blinkAt + BLINK_MS) {
        // Now and then, two in a row.
        if (blinkAt) blinkAt = now + (Math.random() < 0.2 ? 90 : random(2200, 5200))
        else blinkAt = now + random(1800, 3000)
      }
      const blink = now > blinkAt ? Math.sin((Math.PI * (now - blinkAt)) / BLINK_MS) : 0

      let lid
      if (s.closing < 1) lid = LID_UP + (LID_DOWN - LID_UP) * s.closing
      else {
        // Shut → wide awake. Blinks and follows the gaze only once open.
        const open = LID_DOWN + (LID_AWAKE - LID_DOWN) * s.awake
        const alive = clamp(s.awake * 3 - 2, 0, 1)
        lid = open + ((LID_BLINK - open) * blink + pitch * 0.45 * (1 - blink)) * alive
      }

      render({ lid, yaw, pitch, eye: s.closing < 1 ? 0 : 1 })
      frame = requestAnimationFrame(tick)
    }

    const update = () => {
      const run = render && onScreen && s.closing > 0 && !document.hidden
      if (run && !frame) {
        last = 0
        frame = requestAnimationFrame(tick)
      } else if (!run && frame) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    }
    wake.current = update

    const image = new Image()
    image.onload = () => {
      render = createRenderer(canvas, image)
      s.ready = Boolean(render)
      update()
    }
    image.src = TEXTURE

    const onPointer = (e) => {
      pointer = { x: e.clientX, y: e.clientY }
      pointerAt = performance.now()
    }
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      update()
    })
    observer.observe(canvas)
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('pointerdown', onPointer, { passive: true })
    document.addEventListener('visibilitychange', update)

    return () => {
      image.onload = null
      s.ready = false
      wake.current = () => {}
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return <canvas ref={canvasRef} className={className} aria-hidden="true" style={{ visibility: 'hidden' }} />
})

export default FilmEye
