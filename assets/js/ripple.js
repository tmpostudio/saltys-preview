/* Saltys footer water — SAVED, NOT LOADED (Dec 2026: footer uses boat.js). To bring it back, point site.js section 6 at ripple.js.
   A height-field wave sim (2D wave equation with damping) runs on a coarse grid on the CPU,
   and a WebGL2 shader lights its slopes over the navy. Sleeps when the water is calm or offscreen. */
(() => {
  const foot = document.querySelector('.site-footer');
  const cv = document.createElement('canvas');
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!foot || !gl) return;                                 // no WebGL2: the plain navy footer stays

  const C2 = 0.05, DAMP = 0.993;                           // slow, lazy waves: wave speed² per step (stable below .5), damping per step
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;' + src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'in vec2 p;out vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0,1);}'));
  // Painted look: the lit and shaded sides of each ripple become flat tones with hard, slightly wobbly edges
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `
    uniform sampler2D h;uniform vec2 px;uniform float k;in vec2 uv;out vec4 o;
    float H(vec2 d){return texture(h,uv+d*px).r;}
    float r(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(r(i),r(i+vec2(1,0)),f.x),mix(r(i+vec2(0,1)),r(i+1.),f.x),f.y);}
    void main(){
      vec2 g=vec2(H(vec2(1.5,0))-H(vec2(-1.5,0)),H(vec2(0,1.5))-H(vec2(0,-1.5)));
      float l=dot(g,vec2(-.6,-.8));                                         // slope facing the light (top left)
      float t=.05*(.75+.5*n(gl_FragCoord.xy*k));                           // brush wobble on the edge
      float w=fwidth(l)*.7;
      vec3 navy=vec3(33,59,116)/255.;
      vec3 c=mix(navy,vec3(.98)*.055+navy*.945,smoothstep(t-w,t+w,l));        // light tone
      o=vec4(mix(c,navy*.935,smoothstep(t-w,t+w,-l*1.2)),1);                  // shadow tone
    }`));
  gl.bindAttribLocation(prog, 0, 'p');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const uPx = gl.getUniformLocation(prog, 'px'), uK = gl.getUniformLocation(prog, 'k');

  let W = 0, Hh = 0, cell = 5, hgt, vel, raf = 0, seen = false, last = null, calm = 0;

  const size = () => {
    const r = foot.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    cell = Math.max(6, Math.sqrt(r.width * r.height / 30000));   // ~30k cells at most
    W = Math.ceil(r.width / cell) + 2; Hh = Math.ceil(r.height / cell) + 2;
    hgt = new Float32Array(W * Hh); vel = new Float32Array(W * Hh);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(uPx, 1 / W, 1 / Hh);
    gl.uniform1f(uK, 1 / (7 * dpr));                            // wobble grain ~7 CSS px
    draw();
  };

  const step = () => {
    let e = 0;
    for (let y = 1; y < Hh - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
      const v = (vel[i] + C2 * (hgt[i - 1] + hgt[i + 1] + hgt[i - W] + hgt[i + W] - 4 * hgt[i])) * DAMP;
      vel[i] = v; e += v * v;
    }
    for (let i = 0; i < hgt.length; i++) hgt[i] += vel[i];
    return e;
  };

  const draw = () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, W, Hh, 0, gl.RED, gl.FLOAT, hgt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const tick = () => {
    raf = 0;
    const e = step();
    draw();
    calm = e < 1e-7 * W * Hh ? calm + 1 : 0;
    if (calm > 30) { hgt.fill(0); vel.fill(0); draw(); return; }   // water is flat again: stop spending frames
    if (seen) raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && seen) raf = requestAnimationFrame(tick); };

  // A small soft dent in the surface, like a fingertip dragged through water
  const drop = (cx, cy, amt) => {
    const r = 2, r0 = Math.floor(cx - r), r1 = Math.ceil(cx + r), c0 = Math.floor(cy - r), c1 = Math.ceil(cy + r);
    for (let y = Math.max(1, c0); y <= Math.min(Hh - 2, c1); y++) for (let x = Math.max(1, r0); x <= Math.min(W - 2, r1); x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1) hgt[y * W + x] -= amt * (0.5 + 0.5 * Math.cos(Math.PI * d));
    }
  };
  const move = (clientX, clientY) => {
    const r = foot.getBoundingClientRect();
    const x = (clientX - r.left) / r.width * W - 0.5, y = (clientY - r.top) / r.height * Hh - 0.5;   // in cells
    if (last) {
      const dx = x - last[0], dy = y - last[1], dist = Math.hypot(dx, dy);
      if (dist > 40) { last = [x, y]; return; }                  // a jump, not a drag
      const amt = Math.min(dist, 4) * 0.08, n = Math.ceil(dist);
      for (let k = 1; k <= n; k++) drop(last[0] + dx * k / n, last[1] + dy * k / n, amt / Math.sqrt(n));
    }
    last = [x, y];
    wake();
  };

  foot.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'touch') move(ev.clientX, ev.clientY); }, { passive: true });
  foot.addEventListener('pointerleave', () => { last = null; }, { passive: true });
  foot.addEventListener('touchstart', (ev) => { last = null; move(ev.touches[0].clientX, ev.touches[0].clientY); }, { passive: true });
  foot.addEventListener('touchmove', (ev) => move(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });
  foot.addEventListener('touchend', () => { last = null; }, { passive: true });

  cv.className = 'site-footer__water';
  cv.setAttribute('aria-hidden', 'true');
  cv.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); cv.remove(); });
  foot.prepend(cv);
  size();
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = 0; size(); }).observe(foot);
  new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen) wake(); else { cancelAnimationFrame(raf); raf = 0; } }).observe(foot);
})();
