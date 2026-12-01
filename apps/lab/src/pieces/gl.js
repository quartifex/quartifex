// Shared WebGL 2 scaffolding for the shader-drawn phenomena: programs, float targets, the frame
// loop, sizing and the pointer. Each piece keeps its own shaders and state.

export const QUAD_VS = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export function setup(canvas, { float = false, dprCap = 2 } = {}) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("unsupported");
  if (float && !gl.getExtension("EXT_color_buffer_float")) throw new Error("unsupported");
  const floatLinear = !!gl.getExtension("OES_texture_float_linear");
  const ac = new AbortController();
  const on = (target, type, fn, opts) =>
    target.addEventListener(type, fn, { ...opts, signal: ac.signal });
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  /** A program whose uniforms are set by name; textures are bound to units in the order given. */
  function program(fs, vs = QUAD_VS) {
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const locs = new Map();
    const loc = (name) => {
      if (!locs.has(name)) locs.set(name, gl.getUniformLocation(prog, name));
      return locs.get(name);
    };
    return {
      use(uniforms = {}) {
        // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
        gl.useProgram(prog);
        let unit = 0;
        for (const [name, v] of Object.entries(uniforms)) {
          const l = loc(name);
          if (l === null) continue;
          if (v instanceof WebGLTexture) {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, v);
            gl.uniform1i(l, unit++);
          } else if (typeof v === "number") gl.uniform1f(l, v);
          else if (v.length === 2) gl.uniform2fv(l, v);
          else if (v.length === 3) gl.uniform3fv(l, v);
          else if (v.length === 4) gl.uniform4fv(l, v);
          else if (v.length === 9) gl.uniformMatrix3fv(l, false, v);
          else gl.uniform1fv(l, v);
        }
      },
    };
  }

  /** A texture to draw into. `kind`: "8" for bytes, "16f" (filterable) or "32f" for data. */
  function target(w, h, kind = "16f", linear = true) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const [internal, type] =
      kind === "8"
        ? [gl.RGBA8, gl.UNSIGNED_BYTE]
        : kind === "32f"
          ? [gl.RGBA32F, gl.FLOAT]
          : [gl.RGBA16F, gl.HALF_FLOAT];
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
    const filter = linear && (kind !== "32f" || floatLinear) ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, w, h };
  }
  /** Two targets that trade places: read from one, write to the other. */
  function pair(w, h, kind, linear) {
    const p = { read: target(w, h, kind, linear), write: target(w, h, kind, linear) };
    p.swap = () => {
      [p.read, p.write] = [p.write, p.read];
    };
    return p;
  }
  /** Bind where to draw: a target, or the screen when null. */
  function into(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
  }
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  /* pointer, in 0..1 with y up */
  const pointer = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, down: false, inside: false, moved: 0 };
  const place = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = (e.clientX - r.left) / r.width;
    pointer.y = 1 - (e.clientY - r.top) / r.height;
    pointer.inside = true;
  };
  on(canvas, "pointerdown", (e) => {
    place(e);
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.down = true;
    pointer.moved = 0;
    canvas.setPointerCapture(e.pointerId);
    pointer.onDown?.(e);
  });
  on(canvas, "pointermove", (e) => {
    place(e);
    pointer.moved += Math.hypot(pointer.x - pointer.px, pointer.y - pointer.py);
    pointer.onMove?.(e);
  });
  on(canvas, "pointerup", (e) => {
    pointer.down = false;
    pointer.onUp?.(e);
  });
  on(canvas, "pointercancel", () => {
    pointer.down = false;
  });
  on(canvas, "pointerleave", () => {
    pointer.inside = false;
  });

  let raf = 0;
  let disposed = false;
  let onResize = null;
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      onResize?.(w, h);
    }
  }
  /** Run `frame(dt, time)` every animation frame; dt is capped so a stalled tab does not leap. */
  function loop(frame, resize) {
    onResize = resize ?? null;
    fit();
    onResize?.(canvas.width, canvas.height);
    let last = performance.now();
    let time = 0;
    const tick = (now) => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      fit();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      time += dt;
      frame(dt, time);
    };
    raf = requestAnimationFrame(tick);
  }
  function dispose() {
    disposed = true;
    cancelAnimationFrame(raf);
    ac.abort();
  }
  return { gl, on, program, target, pair, into, quad, pointer, loop, dispose };
}

/** Rotation about x then y, as a column-major mat3. */
export function rotation(ax, ay) {
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  const cy = Math.cos(ay);
  const sy = Math.sin(ay);
  return [cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx];
}
