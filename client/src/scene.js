import * as THREE from 'three'
import border from './bhutan.json'
import { DZONGKHAGS } from './data'

const K = 3.05, COS = Math.cos(27.4 * Math.PI / 180)
const X = lon => (lon - 90.44) * COS * K, Z = lat => -(lat - 27.5) * K
const LAND = border.map(([a, b]) => [X(a), Z(b)])
const W = 10, H = 5.6

// value noise -> ridged fbm; land rises north like the real country (100 m to 7,500 m)
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v }
const ridge = (x, y) => { let a = .5, s = 0; for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(noise(x, y) * 2 - 1); s += n * n * a; x = x * 2.03 + 7; y = y * 2.03 + 3; a *= .5 } return s }
const height = (x, z) => {
  const t = THREE.MathUtils.clamp((2.5 - z) / 5, 0, 1)
  return .04 + t * .28 + ridge(x * 1.25 + 4, z * .8 + 9) * (.16 + t * t * 1.25)
}

export function createScene(canvas, { counts, onHover, onPick, onFrame }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  const small = Math.min(innerWidth, screen.width) < 720
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2))
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 100)
  const world = new THREE.Group(); scene.add(world)

  // mask
  const mc = document.createElement('canvas'); mc.width = 2048; mc.height = 1147
  const c = mc.getContext('2d'); c.fillRect(0, 0, mc.width, mc.height); c.fillStyle = '#fff'; c.beginPath()
  LAND.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x / W + .5) * mc.width, (z / H + .5) * mc.height)); c.fill()
  const mask = new THREE.CanvasTexture(mc); mask.flipY = false

  const geo = new THREE.PlaneGeometry(W, H, small ? 260 : 400, small ? 150 : 230).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)))
  geo.computeVertexNormals()
  const U = { uMask: { value: mask }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(-.75, .5, -.35) }, uHit: { value: new THREE.Vector3(99, 0, -1) }, uPtr: { value: new THREE.Vector3(0, -9, 0) }, uSel: { value: new THREE.Vector3(0, -9, 0) } }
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
  const land = new THREE.Mesh(geo, mat); world.add(land)

  // cut edge of the slab + lit rim
  const pts = []
  LAND.forEach((a, i) => { const b = LAND[(i + 1) % LAND.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .03)); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) })
  pts.push(pts[0])
  const wv = [], wi = [], rim = []
  pts.forEach(([x, z], i) => { const h = height(x, z); wv.push(x, h, z, x, -.28, z); rim.push(x, h + .012, z); if (i) wi.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1) })
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3)); wg.setIndex(wi)
  world.add(new THREE.Mesh(wg, new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: `varying float y; void main(){ y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float y; void main(){ vec3 c=mix(vec3(.006,.014,.04),vec3(.07,.13,.27),smoothstep(-.28,.9,y)); c*=.75+.25*step(.35,fract(y*18.)); gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` })))
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3))
  world.add(new THREE.Line(rg, new THREE.LineBasicMaterial({ color: 0xa9bce6, transparent: true, opacity: .55 })))

  // stars
  const sv = []; for (let i = 0; i < 700; i++) { const a = Math.random() * 6.283, y = Math.random() * 2 - 1, r = Math.sqrt(1 - y * y) * 30; sv.push(Math.cos(a) * r, y * 30, Math.sin(a) * r) }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3))
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xb9c8ea, size: 1.3, sizeAttenuation: false, transparent: true, opacity: .5 })); scene.add(stars)

  // beacons
  const gradC = document.createElement('canvas'); gradC.width = 1; gradC.height = 64
  const gx = gradC.getContext('2d'), lg = gx.createLinearGradient(0, 0, 0, 64); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, '#fff'); gx.fillStyle = lg; gx.fillRect(0, 0, 1, 64)
  const gradT = new THREE.CanvasTexture(gradC)
  const hits = [], beacons = DZONGKHAGS.map(d => {
    const n = counts[d.name] || 0, x = X(d.lon), z = Z(d.lat), y = height(x, z), g = new THREE.Group(); g.position.set(x, y, z)
    const tall = .3 + Math.min(n, 5) * .14
    const bm = new THREE.MeshBasicMaterial({ color: n ? 0xffc000 : 0x7f95c4, alphaMap: gradT, map: gradT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: n ? .9 : .45 })
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, 1, 8, 1, true).translate(0, .5, 0), bm); beam.scale.y = tall
    const dm = new THREE.MeshBasicMaterial({ color: n ? 0xffdf80 : 0x9fb2dc }), dot = new THREE.Mesh(new THREE.SphereGeometry(.034, 14, 10), dm)
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, tall + .2, 8).translate(0, tall / 2, 0), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.name = d.name
    g.add(beam, dot, hit); world.add(g); hits.push(hit)
    return { name: d.name, n, g, beam, dot, tall, k: 1 }
  })
  const byName = Object.fromEntries(beacons.map(b => [b.name, b]))

  // links: light travelling from Thimphu
  const hub = byName.Thimphu.g.position
  const links = beacons.filter(b => b.n && b.name !== 'Thimphu').map((b, i) => {
    const e = b.g.position, mid = hub.clone().add(e).multiplyScalar(.5); mid.y = Math.max(hub.y, e.y) + .35 + hub.distanceTo(e) * .2
    const curve = new THREE.QuadraticBezierCurve3(hub, mid, e)
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)), new THREE.LineBasicMaterial({ color: 0x86a6f0, transparent: true, opacity: .16 })))
    const p = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), new THREE.MeshBasicMaterial({ color: 0xdfe8ff })); world.add(p)
    return { curve, p, o: i * .137 }
  })

  // state
  let yaw = 0, yawV = 0, drag = null, sel = null, hov = null, progress = 0, raf = 0, on = true, first = performance.now(), last = first, started = false, slow = 0
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9), tgt = new THREE.Vector3(), eye = new THREE.Vector3(0, 6, 14), look = new THREE.Vector3(), wantEye = new THREE.Vector3(), wantLook = new THREE.Vector3(), v = new THREE.Vector3()
  let w = 1, h = 1, par = { x: 0, y: 0 }
  const size = () => { w = canvas.clientWidth || 1; h = canvas.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
  const ro = new ResizeObserver(size); ro.observe(canvas); size()

  const pick = () => { ray.setFromCamera(ndc, cam); return ray.intersectObjects(hits)[0]?.object.userData.name || null }
  const set = e => { const b = canvas.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); par = { x: ndc.x, y: ndc.y } }
  const dn = e => { set(e); drag = { x: e.clientX, moved: 0 }; U.uHit.value.set(U.uPtr.value.x, U.uPtr.value.z, U.uTime.value); if (e.pointerType !== 'touch') canvas.setPointerCapture(e.pointerId) }
  const mv = e => {
    set(e)
    if (drag) { const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx); yawV = dx * .0035; yaw += yawV }
    const n = pick(); if (n !== hov) { hov = n; canvas.style.cursor = n ? 'pointer' : 'grab'; onHover?.(n) }
    ray.setFromCamera(ndc, cam)
    const t = -(ray.ray.origin.y - .5) / ray.ray.direction.y; if (t > 0) { tgt.copy(ray.ray.direction).multiplyScalar(t).add(ray.ray.origin); world.worldToLocal(tgt); U.uPtr.value.copy(tgt) }
  }
  const up = e => { if (drag && drag.moved < 7) { set(e); const n = pick(); if (n) onPick?.(n) } drag = null }
  const lv = () => { drag = null; hov = null; par = { x: 0, y: 0 }; U.uPtr.value.y = -9; U.uPtr.value.x = 99; onHover?.(null) }
  canvas.addEventListener('pointerdown', dn); canvas.addEventListener('pointermove', mv); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', lv); canvas.addEventListener('pointerleave', lv)

  const ease = t => t * t * (3 - 2 * t)
  function frame(now) {
    if (!on) return
    raf = requestAnimationFrame(frame)
    // a frame timestamp can predate scene creation, so never step backwards
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(.25, raw); last = now
    if (raw < .5 && (slow = raw > .04 ? slow + 1 : Math.max(0, slow - 1)) > 25 && renderer.getPixelRatio() > .75) { slow = 0; renderer.setPixelRatio(renderer.getPixelRatio() * .75); size() }
    const t = Math.max(0, now - first) / 1000, p = ease(progress), tallScreen = cam.aspect < 1
    if (!drag) { yaw += yawV; yawV *= .93; yaw *= sel && p > .4 ? .95 : 1; if (Math.abs(yaw) > .9) yaw *= .985 }
    const intro = still ? 1 : Math.min(1, t / 3)
    const idle = still ? 0 : Math.sin(t * .22) * .13
    const land = 1 - (1 - intro) ** 3
    world.rotation.y = yaw + idle * (1 - p * .7) - (1 - land) * 1.9; world.position.y = (1 - land) * -1.2
    // fit the 8.8-unit-wide country to the viewport at any aspect ratio
    const tan = Math.tan(cam.fov * Math.PI / 360)
    const fitW = (tallScreen ? 5.2 : 5.4) / (tan * cam.aspect)
    const d0 = Math.max(fitW * (tallScreen ? .98 : 1.14), tallScreen ? 9 : 9.5)
    const d1 = Math.max(fitW * (tallScreen ? 1.15 : 1.38), 10)
    const a0 = tallScreen ? .62 : .40, a1 = tallScreen ? .95 : .86
    const a = a0 + (a1 - a0) * p, d = d0 + (d1 - d0) * p
    wantEye.set(0, Math.sin(a) * d, Math.cos(a) * d)
    const vis = d * tan
    // shift the frame so the map sits beside / above the copy
    wantLook.set((tallScreen ? 0 : .0 + p * vis * cam.aspect * .27), (tallScreen ? -vis * (.15 + .02 * p) : -vis * .07 * (1 - p)), 0)
    if (sel && p > .4 && byName[sel]) { byName[sel].g.getWorldPosition(v); const z = .22; wantLook.x += v.x * z; wantLook.z += v.z * z; wantEye.x += v.x * z; wantEye.z += v.z * z; wantEye.multiplyScalar(.95) }
    wantEye.x += wantLook.x * p + par.x * .5; wantEye.y += par.y * -.25 + (tallScreen ? wantLook.y * .4 : 0)
    const q = 1 - Math.exp(-dt * (t < 2.4 ? 3 : 4.5))
    if (!started) { started = true; eye.copy(wantEye).multiplyScalar(1.7); look.copy(wantLook) }
    if (still) { eye.copy(wantEye); look.copy(wantLook) } else { eye.lerp(wantEye, q); look.lerp(wantLook, q) }
    cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld(); world.updateMatrixWorld()

    U.uTime.value = t
    if (!still) U.uSun.value.set(Math.sin(t * .16 - 1.1), .48, -.35 + Math.cos(t * .16 - 1.1) * .25)
    if (sel && byName[sel]) U.uSel.value.copy(byName[sel].g.position); else U.uSel.value.set(99, 0, 99)
    beacons.forEach((b, i) => {
      const act = b.name === sel || b.name === hov
      b.k += ((act ? 1.9 : 1) - b.k) * .14
      const grow = ease(THREE.MathUtils.clamp(intro * 2.2 - i * .05, 0, 1))
      b.beam.scale.set(act ? 1.8 : 1, Math.max(.001, b.tall * grow * (act ? 1.35 : 1)), act ? 1.8 : 1); b.dot.scale.setScalar(b.k * (1 + (still ? 0 : Math.sin(t * 2 + i) * .1)))
    })
    links.forEach(l => { l.p.position.copy(l.curve.getPoint(still ? .5 : (t * .16 + l.o) % 1)) })
    stars.position.copy(eye); if (!still) stars.rotation.y = t * .004
    renderer.render(scene, cam)
    onFrame?.(name => { const b = byName[name]; if (!b) return null; b.g.getWorldPosition(v); v.y += b.tall * 1.3 + .08; v.project(cam); return [(v.x * .5 + .5) * w, (-v.y * .5 + .5) * h] })
  }
  raf = requestAnimationFrame(frame)

  const io = new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) raf = requestAnimationFrame(frame) }); io.observe(canvas)
  return {
    setProgress: p => { progress = p }, select: n => { sel = n },
    dispose() { on = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave'].forEach((k, i) => canvas.removeEventListener(k, [dn, mv, up, lv, lv][i])); scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.() }); renderer.dispose() },
  }
}
