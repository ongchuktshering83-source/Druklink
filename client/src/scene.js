// FILE: client/src/scene.js
// PURPOSE: the 3D map of Bhutan on the home page, drawn with Three.js (a library for 3D graphics in the browser).
// It builds mountains inside Bhutan's real border, adds a glowing "beacon" per dzongkhag (taller = more jobs),
// light travelling from Thimphu, stars, and lets you drag to rotate and click a dzongkhag.

// Three.js gives us 3D building blocks: scenes, cameras, shapes, materials, lights...
import * as THREE from 'three'
// Bhutan's border as a list of [longitude, latitude] points (positions on the globe)
import border from './bhutan.json'
// the 20 dzongkhags with their positions
import { DZONGKHAGS } from './data'

// K = map size; COS fixes east-west distances (on a globe, the lines running north-south get closer together away from the equator)
const K = 3.05, COS = Math.cos(27.4 * Math.PI / 180)
// X(lon), Z(lat): turn a globe position into a position on our 3D map, with Bhutan's centre (90.44°E, 27.5°N) in the middle; north is -Z
const X = lon => (lon - 90.44) * COS * K, Z = lat => -(lat - 27.5) * K
// the border converted to map coordinates
const LAND = border.map(([a, b]) => [X(a), Z(b)])
// width and depth of the flat area the mountains are built on
const W = 10, H = 5.6

// Making mountains: random bumps, layered into sharp ridges. The land rises to the north like the real country (100 m to 7,500 m).
// hash(x, y): a 'random' number from 0 to 1 for a point, but always the same for the same point
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
// noise(x, y): smooth random hills, made by blending the random numbers of the 4 nearest grid points
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v }
// ridge(x, y): sharp mountain ridges: 5 layers of hills, each smaller and weaker than the last, added together
const ridge = (x, y) => { let a = .5, s = 0; for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(noise(x, y) * 2 - 1); s += n * n * a; x = x * 2.03 + 7; y = y * 2.03 + 3; a *= .5 } return s }
// height(x, z): ground height at a point; t grows from south (0) to north (1), so the north gets higher, rougher mountains
const height = (x, z) => {
  const t = THREE.MathUtils.clamp((2.5 - z) / 5, 0, 1)
  return .04 + t * .28 + ridge(x * 1.25 + 4, z * .8 + 9) * (.16 + t * t * 1.25)
}

// createScene(canvas, options): build the 3D map in a <canvas>.
// counts = jobs per dzongkhag; onHover/onPick = mouse over / click on a dzongkhag; onFrame = called every frame (to move the labels)
export function createScene(canvas, { counts, onHover, onPick, onFrame }) {
  // the 'renderer' draws the 3D scene into the canvas (smooth edges, see-through background, use the fast graphics chip)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  // small = a phone-sized screen (use less detail there)
  const small = Math.min(innerWidth, screen.width) < 720
  // draw at the screen's sharpness, but at most 1.75x on phones and 2x elsewhere (so it stays fast)
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2))
  // the scene, and a camera with a 32° view angle
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 100)
  // world = a group holding the whole map, so we can rotate it all together
  const world = new THREE.Group(); scene.add(world)

  // mask (a stencil in Bhutan's shape)
  // draw Bhutan's shape in white on a black picture; the colouring program uses it to keep only the land inside the border
  const mc = document.createElement('canvas'); mc.width = 2048; mc.height = 1147
  const c = mc.getContext('2d'); c.fillRect(0, 0, mc.width, mc.height); c.fillStyle = '#fff'; c.beginPath()
  // trace the border: move to the first point, draw lines to the rest, then fill
  LAND.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x / W + .5) * mc.width, (z / H + .5) * mc.height)); c.fill()
  // turn the drawing into a 'texture' (a picture the graphics card can use)
  const mask = new THREE.CanvasTexture(mc); mask.flipY = false

  // a flat grid of points (fewer on phones), lying flat like the ground
  const geo = new THREE.PlaneGeometry(W, H, small ? 260 : 400, small ? 150 : 230).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  // lift every grid point to its mountain height
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)))
  // work out which way each point faces (needed for lighting)
  geo.computeVertexNormals()
  // U = values we pass to the colouring program: the mask, the time, sun direction, click ripple, mouse position, chosen dzongkhag
  const U = { uMask: { value: mask }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-.75, .5, -.35) }, uHit: { value: new THREE.Vector3(99, 0, -1) }, uPtr: { value: new THREE.Vector3(0, -9, 0) }, uSel: { value: new THREE.Vector3(0, -9, 0) } }
  // A 'shader' is a small program that runs on the graphics card and colours every point. Ours colours the land:
  // - vertexShader: works out where each point of the land appears on screen
  // - fragmentShader (runs for every pixel): hides pixels outside Bhutan, colours by height (dark valleys -> blue -> snowy peaks),
  //   lights them with a moving sun, draws faint height lines, a blue glow under the mouse, a ripple when you click,
  //   drifting mist in the valleys, and a gold glow + pulse ring around the selected dzongkhag
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 p; varying vec3 n; void main(){ p=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      uniform sampler2D uMask; uniform float uTime; uniform vec3 uPtr,uSel,uSun,uHit; varying vec3 p; varying vec3 n;
      void main(){
        float m=texture2D(uMask, vec2(p.x/${W.toFixed(1)}+.5, p.z/${H.toFixed(1)}+.5)).r; if(m<.5) discard;
        vec3 N=normalize(n);
        float key=max(dot(N,normalize(uSun)),0.), fill=max(dot(N,normalize(vec3(.8,.45,.6))),0.);
        float h=p.y;
        vec3 col=mix(vec3(.018,.052,.15), vec3(.05,.125,.30), smoothstep(.05,.45,h));
        col=mix(col, vec3(.20,.29,.46), smoothstep(.4,.82,h));
        col=mix(col, vec3(.80,.85,.93), smoothstep(.72,1.12,h));
        col*= .26+key*1.2+fill*.16;
        col+= vec3(.86,.72,.48)*pow(key,3.)*.10;
        float g=h*22.; float l=abs(fract(g-.5)-.5)/fwidth(g);
        col+= vec3(.35,.5,.85)*(1.-min(l,1.))*.13;
        float d=distance(p.xz,uPtr.xz); col+= vec3(.30,.48,1.)*exp(-d*d*2.2)*.20;
        float age=uTime-uHit.z, w=abs(distance(p.xz,uHit.xy)-age*2.6); if(uHit.z>0.&&age<2.4) col+= vec3(.75,.85,1.)*smoothstep(.16,.0,w)*(1.-age/2.4)*.9;
        float mist=sin(p.x*1.3+uTime*.25)*sin(p.z*1.9-uTime*.18+p.x*.6); col=mix(col, vec3(.30,.40,.66), smoothstep(.38,.08,h)*smoothstep(-.1,.9,mist)*.18);
        float s=distance(p.xz,uSel.xz); col+= vec3(1.,.62,.05)*exp(-s*s*9.)*.30;
        col+= vec3(1.,.62,.05)*smoothstep(.03,.0,abs(s-fract(uTime*.35)*.9))*(1.-fract(uTime*.35))*.5;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
  // the land = the mountain grid + the colouring program; add it to the map
  const land = new THREE.Mesh(geo, mat); world.add(land)

  // the cut edge (side wall) of the map and the lit outline on top
  // pts = points along the border about 0.03 apart (long border lines are split into small steps)
  const pts = []
  LAND.forEach((a, i) => { const b = LAND[(i + 1) % LAND.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .03)); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) })
  // close the loop
  pts.push(pts[0])
  // wv = corner points of the wall, wi = triangles that join them, rim = the outline just above the ground
  const wv = [], wi = [], rim = []
  // for each border point: a top point at ground height and a bottom point below; two triangles join it to the previous pair
  pts.forEach(([x, z], i) => { const h = height(x, z); wv.push(x, h, z, x, -.28, z); rim.push(x, h + .012, z); if (i) wi.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1) })
  // build the wall shape from those points
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3)); wg.setIndex(wi)
  // the wall: dark at the bottom, lighter at the top, with faint horizontal stripes (like rock layers); visible from both sides
  world.add(new THREE.Mesh(wg, new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: `varying float y; void main(){ y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float y; void main(){ vec3 c=mix(vec3(.006,.014,.04),vec3(.07,.13,.27),smoothstep(-.28,.9,y)); c*=.75+.25*step(.35,fract(y*18.)); gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` })))
  // the rim: a thin light-blue line along the border
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3))
  world.add(new THREE.Line(rg, new THREE.LineBasicMaterial({ color: 0xa9bce6, transparent: true, opacity: .55 })))

  // stars
  // 700 random points on a big ball around everything
  const sv = []; for (let i = 0; i < 700; i++) { const a = Math.random() * 6.283, y = Math.random() * 2 - 1, r = Math.sqrt(1 - y * y) * 30; sv.push(Math.cos(a) * r, y * 30, Math.sin(a) * r) }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3))
  // draw them as small faint dots
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xb9c8ea, size: 1.3, sizeAttenuation: false, transparent: true, opacity: .5 })); scene.add(stars)

  // beacons
  // a thin picture that fades from see-through (top) to white (bottom), so the light beams fade as they go up
  const gradC = document.createElement('canvas'); gradC.width = 1; gradC.height = 64
  const gx = gradC.getContext('2d'), lg = gx.createLinearGradient(0, 0, 0, 64); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, '#fff'); gx.fillStyle = lg; gx.fillRect(0, 0, 1, 64)
  const gradT = new THREE.CanvasTexture(gradC)
  // hits = invisible shapes for clicking; beacons = one glowing light per dzongkhag
  const hits = [], beacons = DZONGKHAGS.map(d => {
    // n = jobs there; x/z = position on the map; y = ground height; g = a group holding the beacon's parts
    const n = counts[d.name] || 0, x = X(d.lon), z = Z(d.lat), y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z)
    // beam height grows with the number of jobs (up to 5)
    const tall = .3 + Math.min(n, 5) * .14
    // beam colour: gold where there are jobs, pale blue where there aren't; it glows (colours add up like light)
    const bm = new THREE.MeshBasicMaterial({ color: n ? 0xffc000 : 0x7f95c4, alphaMap: gradT, map: gradT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: n ? .9 : .45 })
    // the beam: a thin open tube standing on the ground
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, 1, 8, 1, true).translate(0, .5, 0), bm); beam.scale.y = tall
    // a small glowing dot at its foot
    const dm = new THREE.MeshBasicMaterial({ color: n ? 0xffdf80 : 0x9fb2dc }), dot = new THREE.Mesh(new THREE.SphereGeometry(.034, 14, 10), dm)
    // a wider invisible tube that makes the light easier to point at and click; it remembers the dzongkhag name
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, tall + .2, 8).translate(0, tall / 2, 0), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.name = d.name
    g.add(beam, dot, hit); world.add(g); hits.push(hit)
    // k = current size factor of the dot (grows when hovered/selected)
    return { name: d.name, n, g, beam, dot, tall, k: 1 }
  })
  // look up a beacon by dzongkhag name
  const byName = Object.fromEntries(beacons.map(b => [b.name, b]))

  // links: light travelling from Thimphu
  // hub = Thimphu's position
  const hub = byName.Thimphu.g.position
  // for every other dzongkhag that has jobs: an arc from Thimphu to it, and a small light that travels along it
  const links = beacons.filter(b => b.n && b.name !== 'Thimphu').map((b, i) => {
    // the arc's middle is lifted above both ends (higher for longer arcs)
    const e = b.g.position, mid = hub.clone().add(e).multiplyScalar(.5); mid.y = Math.max(hub.y, e.y) + .35 + hub.distanceTo(e) * .2
    // a smooth curve through start, middle and end (a Bezier curve)
    const curve = new THREE.QuadraticBezierCurve3(hub, mid, e)
    // draw the arc as a faint line (48 points)
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)), new THREE.LineBasicMaterial({ color: 0x86a6f0, transparent: true, opacity: .16 })))
    // the travelling light
    const p = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), new THREE.MeshBasicMaterial({ color: 0xdfe8ff })); world.add(p)
    // o = a different start offset for each light so they don't move together
    return { curve, p, o: i * .137 }
  })

  // values that change while the map is running
  // yaw = how far the map is turned; yawV = turning speed; drag = drag info; sel/hov = selected/hovered dzongkhag;
  // progress = how far the page is scrolled (0-1); on = is the map visible; slow = counts slow frames (to lower quality if needed)
  let yaw = 0, yawV = 0, drag = null, sel = null, hov = null, progress = 0, raf = 0, on = true, first = performance.now(), last = first, started = false, slow = 0
  // the 'reduce motion' setting
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  // ray = an invisible line from the camera through the mouse, to find what's under it; ndc = mouse position (-1 to 1); the rest store camera positions
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9), tgt = new THREE.Vector3(), eye = new THREE.Vector3(0, 6, 14), look = new THREE.Vector3(), wantEye = new THREE.Vector3(), wantLook = new THREE.Vector3(), v = new THREE.Vector3()
  // w/h = canvas size; par = a small camera shift following the mouse (makes it feel 3D, called 'parallax')
  let w = 1, h = 1, par = { x: 0, y: 0 }
  // size(): make the drawing and the camera match the canvas size
  const size = () => { w = canvas.clientWidth || 1; h = canvas.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
  // run size() again whenever the canvas changes size
  const ro = new ResizeObserver(size); ro.observe(canvas); size()

  // pick(): the name of the dzongkhag under the mouse, or null
  const pick = () => { ray.setFromCamera(ndc, cam); return ray.intersectObjects(hits)[0]?.object.userData.name || null }
  // set(e): save the mouse position as numbers from -1 to 1
  const set = e => { const b = canvas.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); par = { x: ndc.x, y: ndc.y } }
  // mouse pressed: start a drag and start a ripple where it was pressed
  const dn = e => { set(e); drag = { x: e.clientX, moved: 0 }; U.uHit.value.set(U.uPtr.value.x, U.uPtr.value.z, U.uTime.value); if (e.pointerType !== 'touch') canvas.setPointerCapture(e.pointerId) }
  // mouse moved
  const mv = e => {
    set(e)
    // dragging: turn the map
    if (drag) { const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx); yawV = dx * .0035; yaw += yawV }
    // hovering a different dzongkhag: change the cursor and tell the page
    const n = pick(); if (n !== hov) { hov = n; canvas.style.cursor = n ? 'pointer' : 'grab'; onHover?.(n) }
    // find where the line from the mouse hits the ground and tell the colouring program, for the glow
    ray.setFromCamera(ndc, cam)
    const t = -(ray.ray.origin.y - .5) / ray.ray.direction.y; if (t > 0) { tgt.copy(ray.ray.direction).multiplyScalar(t).add(ray.ray.origin); world.worldToLocal(tgt); U.uPtr.value.copy(tgt) }
  }
  // mouse released: if it hardly moved, it was a click: choose the dzongkhag under it
  const up = e => { if (drag && drag.moved < 7) { set(e); const n = pick(); if (n) onPick?.(n) } drag = null }
  // mouse leaves: reset drag, hover, camera shift and the glow
  const lv = () => { drag = null; hov = null; par = { x: 0, y: 0 }; U.uPtr.value.y = -9; U.uPtr.value.x = 99; onHover?.(null) }
  canvas.addEventListener('pointerdown', dn); canvas.addEventListener('pointermove', mv); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', lv); canvas.addEventListener('pointerleave', lv)

  // ease(t): makes a value from 0 to 1 start and end smoothly
  const ease = t => t * t * (3 - 2 * t)
  // frame(now): runs about 60 times a second while the map is visible
  function frame(now) {
    if (!on) return
    raf = requestAnimationFrame(frame)
    // a frame's time can be from before the map was made, so never go backwards in time
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(.25, raw); last = now
    // if many frames in a row are slow (over 40 milliseconds), lower the sharpness by 25% to keep it smooth
    if (raw < .5 && (slow = raw > .04 ? slow + 1 : Math.max(0, slow - 1)) > 25 && renderer.getPixelRatio() > .75) { slow = 0; renderer.setPixelRatio(renderer.getPixelRatio() * .75); size() }
    // t = seconds since start; p = smoothed scroll progress; tallScreen = the screen is taller than wide (phone)
    const t = Math.max(0, now - first) / 1000, p = ease(progress), tallScreen = cam.aspect < 1
    // not dragging: keep turning from the flick, slow down, drift back to centre (faster when a dzongkhag is selected)
    if (!drag) { yaw += yawV; yawV *= .93; yaw *= sel && p > .4 ? .95 : 1; if (Math.abs(yaw) > .9) yaw *= .985 }
    // intro goes 0 -> 1 in the first 3 seconds (the map flies in)
    const intro = still ? 1 : Math.min(1, t / 3)
    // idle = a slow gentle sway
    const idle = still ? 0 : Math.sin(t * .22) * .13
    const land = 1 - (1 - intro) ** 3
    // turn and lift the map (it starts rotated and lower, then settles)
    world.rotation.y = yaw + idle * (1 - p * .7) - (1 - land) * 1.9; world.position.y = (1 - land) * -1.2
    // fit the country (8.8 units wide) on any screen shape
    const tan = Math.tan(cam.fov * Math.PI / 360)
    const fitW = (tallScreen ? 5.2 : 5.4) / (tan * cam.aspect)
    // d0/d1 = camera distance at the top / after scrolling; a0/a1 = how high the camera looks from, at the top / after scrolling
    const d0 = Math.max(fitW * (tallScreen ? .98 : 1.14), tallScreen ? 9 : 9.5)
    const d1 = Math.max(fitW * (tallScreen ? 1.15 : 1.38), 10)
    const a0 = tallScreen ? .62 : .40, a1 = tallScreen ? .95 : .86
    // mix between them by how far you've scrolled
    const a = a0 + (a1 - a0) * p, d = d0 + (d1 - d0) * p
    // where the camera wants to be
    wantEye.set(0, Math.sin(a) * d, Math.cos(a) * d)
    const vis = d * tan
    // move the view so the map sits beside / above the text
    wantLook.set((tallScreen ? 0 : .0 + p * vis * cam.aspect * .27), (tallScreen ? -vis * (.15 + .02 * p) : -vis * .07 * (1 - p)), 0)
    // a selected dzongkhag: move the camera a little toward it and closer
    if (sel && p > .4 && byName[sel]) { byName[sel].g.getWorldPosition(v); const z = .22; wantLook.x += v.x * z; wantLook.z += v.z * z; wantEye.x += v.x * z; wantEye.z += v.z * z; wantEye.multiplyScalar(.95) }
    // add the small camera shift that follows the mouse
    wantEye.x += wantLook.x * p + par.x * .5; wantEye.y += par.y * -.25 + (tallScreen ? wantLook.y * .4 : 0)
    // q = how much of the remaining way to move the camera this frame (smooth following)
    const q = 1 - Math.exp(-dt * (t < 2.4 ? 3 : 4.5))
    // first frame: start the camera further away so it glides in
    if (!started) { started = true; eye.copy(wantEye).multiplyScalar(1.7); look.copy(wantLook) }
    // move the camera (instantly with reduced motion, smoothly otherwise)
    if (still) { eye.copy(wantEye); look.copy(wantLook) } else { eye.lerp(wantEye, q); look.lerp(wantLook, q) }
    cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld(); world.updateMatrixWorld()

    // give the time to the colouring program, and slowly move the sun around
    U.uTime.value = t
    if (!still) U.uSun.value.set(Math.sin(t * .16 - 1.1), .48, -.35 + Math.cos(t * .16 - 1.1) * .25)
    // tell the colouring program where the chosen dzongkhag is (or far away when none)
    if (sel && byName[sel]) U.uSel.value.copy(byName[sel].g.position); else U.uSel.value.set(99, 0, 99)
    // update every beacon
    beacons.forEach((b, i) => {
      // act = hovered or selected
      const act = b.name === sel || b.name === hov
      // grow the dot smoothly when active
      b.k += ((act ? 1.9 : 1) - b.k) * .14
      // during the intro, beams rise one after another
      const grow = ease(THREE.MathUtils.clamp(intro * 2.2 - i * .05, 0, 1))
      // active beams are wider and taller; dots gently pulse
      b.beam.scale.set(act ? 1.8 : 1, Math.max(.001, b.tall * grow * (act ? 1.35 : 1)), act ? 1.8 : 1); b.dot.scale.setScalar(b.k * (1 + (still ? 0 : Math.sin(t * 2 + i) * .1)))
    })
    // move each travelling light along its arc (looping)
    links.forEach(l => { l.p.position.copy(l.curve.getPoint(still ? .5 : (t * .16 + l.o) % 1)) })
    // keep the stars around the camera, turning very slowly
    stars.position.copy(eye); if (!still) stars.rotation.y = t * .004
    // draw the frame
    renderer.render(scene, cam)
    // give the page a function that tells where above a light to put its name label on screen
    onFrame?.(name => { const b = byName[name]; if (!b) return null; b.g.getWorldPosition(v); v.y += b.tall * 1.3 + .08; v.project(cam); return [(v.x * .5 + .5) * w, (-v.y * .5 + .5) * h] })
  }
  // start animating
  raf = requestAnimationFrame(frame)

  // pause when the map is scrolled out of view (saves battery), resume when it comes back
  const io = new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) raf = requestAnimationFrame(frame) }); io.observe(canvas)
  // what the page can control: scroll progress, the chosen dzongkhag, and dispose() to clean everything up
  return {
    setProgress: p => { progress = p }, select: n => { sel = n },
    // stop, stop listening, and free the graphics card memory used by every shape and material
    dispose() { on = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave'].forEach((k, i) => canvas.removeEventListener(k, [dn, mv, up, lv, lv][i])); scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.() }); renderer.dispose() },
  }
}
