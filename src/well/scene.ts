// The stepwell itself: thirteen storeys of paired stairs around a square pool, built from about two thousand blocks.
import { AmbientLight, BoxGeometry, Color, DirectionalLight, Fog, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three'
import { depthColor } from '@/ui/art'

const LEVELS = 13, RISE = 2.1, LEDGE = 1.55, POOL = 5.2
const css = (c: string) => { const m = c.match(/\d+/g)!.map(Number); return new Color().setRGB(m[0]! / 255, m[1]! / 255, m[2]! / 255, 'srgb') }

export interface Well { draw(scroll: number, time: number): void; resize(): void; theme(night: boolean): void; dispose(): void }
export function buildWell(canvas: HTMLCanvasElement, night: boolean, still: boolean): Well {
  const gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  const small = Math.min(innerWidth, innerHeight) < 600
  gl.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75))
  gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.shadowMap.autoUpdate = false
  const scene = new Scene(), cam = new PerspectiveCamera(42, 1, 0.5, 260)
  const sun = new DirectionalLight('#fff', 3), sky = new HemisphereLight('#fff', '#000', 1), fill = new AmbientLight('#fff', 0.3)
  sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05
  const c = sun.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 10; c.far = 130
  scene.add(sun, sun.target, sky, fill)

  const boxes: { p: [number, number, number]; s: [number, number, number]; c: Color; r: number }[] = []
  const add = (side: number, along: number, y: number, out: number, w: number, h: number, d: number, col: Color) => { const a = (side * Math.PI) / 2; boxes.push({ p: [Math.cos(a) * along + Math.sin(a) * out, y, -Math.sin(a) * along + Math.cos(a) * out], s: [w, h, d], c: col, r: a }) }
  for (let n = 0; n < LEVELS; n++) {
    // Level 0 is the rim. Each level is a wall, a walkway on top of it, and pairs of stairs leaning on the wall.
    const half = POOL + (LEVELS - n) * LEDGE, top = -n * RISE, base = css(depthColor(n * (12 / (LEVELS - 1)))), light = base.clone().lerp(new Color('#ffe9df'), 0.2), stair = base.clone().lerp(new Color('#ffd9cf'), 0.09)
    for (let side = 0; side < 4; side++) {
      add(side, 0, top - RISE / 2 - 0.2, half + LEDGE / 2, 2 * half + 2 * LEDGE, RISE + 0.4, LEDGE, base)
      add(side, 0, top + 0.05, half + LEDGE / 2 - 0.04, 2 * half + 2 * LEDGE, 0.14, LEDGE + 0.08, light)
      const units = Math.max(2, Math.round(half / 1.55)), w = (2 * half - 0.5) / units, steps = 5
      for (let u = 0; u < units; u++) for (let k = 0; k < steps; k++) {
        const width = w * (1 - k / steps) - 0.12, h = RISE / steps
        add(side, -half + 0.25 + w * (u + 0.5), top - RISE + h * (k + 0.5), half - LEDGE * 0.29, width, h + 0.004, LEDGE * 0.56, k % 2 ? stair : light)
      }
    }
  }
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), boxes.length), m = new Matrix4(), v = new Vector3()
  boxes.forEach((b, i) => { m.makeRotationY(b.r); m.scale(v.set(...b.s)); m.setPosition(...b.p); mesh.setMatrixAt(i, m); mesh.setColorAt(i, b.c) })
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
  const rim = new Mesh(new PlaneGeometry(400, 400), new MeshLambertMaterial({ color: css(depthColor(0)) }))
  // The ground is a frame: four slabs around the opening.
  const G = POOL + (LEVELS + 1) * LEDGE
  for (let s = 0; s < 4; s++) { const g = new Mesh(new BoxGeometry(400, 1, 200), rim.material); const a = (s * Math.PI) / 2; g.position.set(Math.sin(a) * (G + 100), -0.42, Math.cos(a) * (G + 100)); g.rotation.y = a; g.receiveShadow = true; scene.add(g) }

  const water = new ShaderMaterial({
    uniforms: { t: { value: 0 }, deep: { value: new Color('#07494e') }, lit: { value: new Color('#25c9b8') }, sky: { value: new Color('#ffd7cf') } },
    vertexShader: 'varying vec2 q; varying vec3 w; void main(){ q = position.xy; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float t; uniform vec3 deep, lit, sky; varying vec2 q; varying vec3 w;
      float rings(vec2 c, float s, float f){ float d = length(q - c); return sin(d * f - t * s) * exp(-d * .22); }
      void main(){
        float h = rings(vec2(-1.6, .9), 2.1, 3.4) + rings(vec2(2.2, -1.4), 1.7, 2.7) + .5 * sin(q.x * 1.7 + t * .6) * sin(q.y * 1.3 - t * .5);
        vec3 n = normalize(vec3(dFdx(h), 1.1, dFdy(h))), e = normalize(cameraPosition - w);
        float glance = pow(1. - max(dot(vec3(0., 1., 0.), e), 0.), 2.5), spark = pow(max(0., h * .5), 5.) * 2.2;
        vec3 c = mix(deep, lit, .38 + .24 * h); c = mix(c, sky, glance * .55); c += sky * spark * .5;
        float edge = max(abs(q.x), abs(q.y)) / ${(POOL + LEDGE).toFixed(2)}; c *= mix(1., .62, smoothstep(.8, 1., edge));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const pool = new Mesh(new PlaneGeometry(2 * (POOL + LEDGE) + 0.6, 2 * (POOL + LEDGE) + 0.6), water); pool.rotation.x = -Math.PI / 2; pool.position.y = -LEVELS * RISE + 0.55; scene.add(pool)

  let dark = night, lastSun = -9
  const theme = (n: boolean) => {
    dark = n; lastSun = -9
    const page = new Color(n ? '#1c0d1f' : '#f3d9d4'); scene.background = page; scene.fog = new Fog(page, 60, 150)
    ;(rim.material as MeshLambertMaterial).color.copy(n ? new Color('#4a2648') : css(depthColor(0)))
    mesh.material.color.set(n ? '#b18fc4' : '#ffffff')
    water.uniforms.sky!.value.set(n ? '#d8a8e8' : '#ffd7cf'); water.uniforms.lit!.value.set(n ? '#35e0cc' : '#25c9b8')
  }
  theme(night)
  const ease = (x: number) => x * x * (3 - 2 * x), mix = (a: number, b: number, x: number) => a + (b - a) * x
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
  const draw = (scroll: number, time: number) => {
    const s = ease(Math.min(1, Math.max(0, scroll))), wide = cam.aspect > 1
    // Circle down the well: from high above the rim to just over the water.
    const turn = mix(0.62, 0.62 + Math.PI * 1.05, s) + (still ? 0 : Math.sin(time * 0.07) * 0.025), away = mix(wide ? 37 : 40, 6.6, Math.pow(s, 0.85)), up = mix(wide ? 33 : 42, -LEVELS * RISE + 4.4, s)
    cam.position.set(Math.sin(turn) * away, up, Math.cos(turn) * away)
    cam.lookAt(0, mix(-11, -LEVELS * RISE + 2.6, s), 0)
    // On wide screens the well stands to the right at first, leaving quiet ground for the words.
    const w = canvas.clientWidth, h = canvas.clientHeight, off = Math.max(0, 1 - s * 3.2)
    if (wide) cam.setViewOffset(w, h, -w * 0.3 * off, 0, w, h); else cam.setViewOffset(w, h, 0, h * 0.2 * off, w, h)
    // The day passes as you go down, so the shadows of the stairs move.
    const hour = mix(0.42, 1.22, s) + (still ? 0 : Math.sin(time * 0.05) * 0.03)
    if (Math.abs(hour - lastSun) > 0.004) {
      lastSun = hour
      sun.position.set(Math.cos(hour * 1.9) * 42, 48 + Math.sin(hour * 1.6) * 12, Math.sin(hour * 1.9) * 30 + 8)
      sun.color.set(dark ? '#d9c2ff' : '#ffe7e2').lerp(new Color(dark ? '#b7f4ff' : '#ffb7b4'), s); sun.intensity = dark ? 1.7 : 2.9
      sky.color.set(dark ? '#8a63b0' : '#ffe6e2'); sky.groundColor.set(dark ? '#145a60' : '#b0567c'); sky.intensity = dark ? 1.15 : 1.35; fill.intensity = dark ? 0.35 : 0.4
      gl.shadowMap.needsUpdate = true
    }
    water.uniforms.t!.value = time
    gl.render(scene, cam)
  }
  resize()
  return { draw, resize, theme, dispose() { gl.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); water.dispose() } }
}
