// Tiny local server — no dependencies. Run: node serve.js  →  http://localhost:5173
// Serves this folder, lists ./photos for auto-load, and encodes video clips with ffmpeg.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 5173;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
};
const IMG = /\.(png|jpe?g|webp|gif|avif)$/i;

// ---- video jobs: frames (JPEG) are piped into ffmpeg in order ----
const jobs = new Map();
let jobSeq = 0;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

async function handleRender(req, res, url) {
  const parts = url.split('/').filter(Boolean); // api, render, ...
  if (parts[2] === 'start' && req.method === 'POST') {
    const { fps = 30 } = JSON.parse((await readBody(req)).toString() || '{}');
    const id = String(++jobSeq);
    const out = path.join(os.tmpdir(), `clip-${process.pid}-${id}.mp4`);
    const proc = spawn('ffmpeg', [
      '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
    ]);
    let err = '';
    proc.stderr.on('data', (d) => (err += d));
    const job = { proc, out, err: () => err, done: new Promise((r) => proc.on('close', r)) };
    proc.on('error', (e) => (err += String(e)));
    jobs.set(id, job);
    return json(res, 200, { id });
  }
  const job = jobs.get(parts[2]);
  if (!job) return json(res, 404, { error: 'no such job' });
  if (parts[3] === 'frame' && req.method === 'POST') {
    const buf = await readBody(req);
    if (!job.proc.stdin.write(buf)) await new Promise((r) => job.proc.stdin.once('drain', r));
    return json(res, 200, { ok: true });
  }
  if (parts[3] === 'audio' && req.method === 'POST') {
    job.audio = job.out.replace(/\.mp4$/, '.wav');
    fs.writeFileSync(job.audio, await readBody(req));
    return json(res, 200, { ok: true });
  }
  if (parts[3] === 'end' && req.method === 'POST') {
    job.proc.stdin.end();
    const code = await job.done;
    jobs.delete(parts[2]);
    if (code !== 0 || !fs.existsSync(job.out)) return json(res, 500, { error: 'ffmpeg failed: ' + job.err() });
    let file = job.out;
    if (job.audio) {
      const muxed = job.out.replace(/\.mp4$/, '-av.mp4');
      const mcode = await new Promise((resolve) => {
        const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', job.out, '-i', job.audio,
          '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', muxed]);
        p.on('close', resolve);
        p.on('error', () => resolve(1));
      });
      fs.unlink(job.audio, () => {});
      if (mcode === 0) { fs.unlink(job.out, () => {}); file = muxed; }
    }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': fs.statSync(file).size });
    const s = fs.createReadStream(file);
    s.pipe(res);
    s.on('close', () => fs.unlink(file, () => {}));
    return;
  }
  if (parts[3] === 'cancel') {
    try { job.proc.kill(); } catch (e) {}
    jobs.delete(parts[2]);
    return json(res, 200, { ok: true });
  }
  json(res, 400, { error: 'bad request' });
}

http.createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  try {
    if (url === '/api/ping') return json(res, 200, { ok: true });
    if (url.startsWith('/api/render/')) return await handleRender(req, res, url);
    if (url === '/api/photos') {
      const dir = path.join(ROOT, 'photos');
      const files = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => IMG.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        : [];
      return json(res, 200, files.map((f) => 'photos/' + encodeURIComponent(f)));
    }
  } catch (e) {
    return json(res, 500, { error: String(e) });
  }
  const file = path.normalize(path.join(ROOT, url === '/' ? 'index.html' : url));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Collage studio →  http://localhost:${PORT}\n  Video clips    →  http://localhost:${PORT}/clips.html\n`);
});
