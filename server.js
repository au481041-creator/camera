const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;
const WIDTH = 160;
const HEIGHT = 120;
const EXPECTED_BYTES = WIDTH * HEIGHT * 2; // 38400

let latestRaw = null;

app.post('/upload', express.raw({ type: '*/*', limit: '200kb' }), (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length !== EXPECTED_BYTES) {
    return res.status(400).send(`Expected ${EXPECTED_BYTES} bytes, got ${buf ? buf.length : 0}`);
  }
  latestRaw = Buffer.from(buf);
  res.status(200).send('OK');
});

app.get('/frame.bin', (req, res) => {
  if (!latestRaw) return res.status(404).end();
  res.set('Content-Type', 'application/octet-stream');
  res.set('Cache-Control', 'no-store');
  res.send(latestRaw);
});

app.get('/', (req, res) => {
  res.send(`<!doctype html>
<html>
<body style="margin:0;background:#111;display:flex;justify-content:center;align-items:center;height:100vh;">
  <canvas id="c" width="160" height="120" style="width:640px;max-width:95vw;height:auto;image-rendering:auto;border:1px solid #444;"></canvas>
  <script>
    const canvas = document.getElementById("c");
    const ctx = canvas.getContext("2d");
    const imgData = ctx.createImageData(160, 120);
    const d = imgData.data;

    async function pullFrame() {
      try {
        const r = await fetch("/frame.bin?t=" + Date.now(), { cache: "no-store" });
        if (r.ok) {
          const ab = await r.arrayBuffer();
          if (ab.byteLength === 76800) {
            const u8 = new Uint8Array(ab);
            let p = 0;
            for (let i = 0; i < u8.length; i += 2) {
              const rgb565 = (u8[i] << 8) | u8[i + 1];
              let red = ((rgb565 >> 11) & 0x1f) << 3;
              let green = ((rgb565 >> 5) & 0x3f) << 2;
              let blue = (rgb565 & 0x1f) << 3;
              d[p++] = red | (red >> 5);
              d[p++] = green | (green >> 6);
              d[p++] = blue | (blue >> 5);
              d[p++] = 255;
            }
            ctx.putImageData(imgData, 0, 0);
          }
        }
      } catch (e) {}
      setTimeout(pullFrame, 250);
    }
    pullFrame();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
