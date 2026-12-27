"use strict";
/* The second half of the pictures (game-data.mjs leaves them packed as the graphics card reads them): the card unpacks each one in
   a hidden window, and it's saved in data/pictures/ as .webp. Run with Electron: electron reader/pictures.js */
const { app, BrowserWindow } = require("electron"), fs = require("fs"), path = require("path"), os = require("os");
const DATA = path.join(__dirname, "..", "data"), OUT = path.join(DATA, "pictures"), BIN = path.join(DATA, "pictures.bin"), LIST = path.join(DATA, "pictures.json");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "rc-pictures-")));
/** In the page: one picture, unpacked by WebGL, as a .webp's base64. */
const page = `(() => {
  const c = document.createElement("canvas"), g = c.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true }); if (!g) return "no WebGL";
  const bc7 = g.getExtension("EXT_texture_compression_bptc"), s3 = g.getExtension("WEBGL_compressed_texture_s3tc"); if (!bc7 || !s3) return "the graphics card can't unpack them";
  const F = { PF_BC7: bc7.COMPRESSED_RGBA_BPTC_UNORM_EXT, PF_DXT1: s3.COMPRESSED_RGBA_S3TC_DXT1_EXT, PF_DXT5: s3.COMPRESSED_RGBA_S3TC_DXT5_EXT };
  const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram();
  g.attachShader(p, sh(g.VERTEX_SHADER, "#version 300 es\\nout vec2 u;void main(){vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1);u=vec2(v.x,1.-v.y);gl_Position=vec4(v*2.-1.,0,1);}"));
  g.attachShader(p, sh(g.FRAGMENT_SHADER, "#version 300 es\\nprecision highp float;in vec2 u;out vec4 o;uniform sampler2D t;void main(){o=texture(t,u);}")); g.linkProgram(p); g.useProgram(p);
  window.unpack = async (format, w, h, data) => {
    c.width = w; c.height = h; g.viewport(0, 0, w, h); const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.compressedTexImage2D(g.TEXTURE_2D, 0, F[format], w, h, 0, Uint8Array.from(atob(data), (x) => x.charCodeAt(0))); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    const e = g.getError(); g.deleteTexture(t); if (e) throw new Error("WebGL " + e); return c.toDataURL("image/webp", 0.86).split(",")[1];
  }; return ""; })()`;
app.whenReady().then(async () => {
  let code = 0;
  try {
    const all = JSON.parse(fs.readFileSync(LIST, "utf8")), bin = fs.readFileSync(BIN), w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } }); await w.loadURL("about:blank");
    const no = await w.webContents.executeJavaScript(page); if (no) throw new Error(no);
    fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT); let bytes = 0;
    for (const [name, format, width, height, at, len] of all.list) { const x = Buffer.from(await w.webContents.executeJavaScript(`unpack("${format}", ${width}, ${height}, "${bin.subarray(at, at + len).toString("base64")}")`), "base64"); bytes += x.length; fs.writeFileSync(path.join(OUT, name.toLowerCase() + ".webp"), x); }
    fs.writeFileSync(LIST, JSON.stringify({ of: Object.fromEntries(Object.entries(all.of).map(([c, n]) => [c, n.toLowerCase()])) })); fs.unlinkSync(BIN);
    console.log(`pictures: ${all.list.length} saved, ${(bytes / 1048576).toFixed(1)} MB`);
  } catch (err) { console.error("pictures: " + err.message); code = 1; }
  app.exit(code);
});
