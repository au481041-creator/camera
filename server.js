const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const WIDTH = 160;
const HEIGHT = 120;
const EXPECTED_BYTES = WIDTH * HEIGHT * 2; // 38400
const OUT_PATH = path.join(__dirname, 'latest.jpg');

app.use('/latest.jpg', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.static(__dirname));

app.post('/upload', express.raw({ type: '*/*', limit: '200kb' }), (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length !== EXPECTED_BYTES) {
    return res.status(400).send(`Expected ${EXPECTED_BYTES} bytes, got ${buf ? buf.length : 0}`);
  }

  const rowSize = Math.floor((WIDTH * 24 + 31) / 32) * 4;
  const pixelArraySize = rowSize * HEIGHT;
  const fileSize = 54 + pixelArraySize;
  const bmp = Buffer.alloc(fileSize);

  bmp.write('BM', 0);
  bmp.writeUInt32LE(fileSize, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(WIDTH, 18);
  bmp.writeInt32LE(HEIGHT, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(pixelArraySize, 34);

  for (let y = 0; y < HEIGHT; y++) {
    const srcY = HEIGHT - 1 - y;
    for (let x = 0; x < WIDTH; x++) {
      const idx = (srcY * WIDTH + x) * 2;
      const b0 = buf[idx];
      const b1 = buf[idx + 1];
      const rgb565 = (b0 << 8) | b1;

      let r = ((rgb565 >> 11) & 0x1f) << 3;
      let g = ((rgb565 >> 5) & 0x3f) << 2;
      let b = (rgb565 & 0x1f) << 3;

      r |= r >> 5;
      g |= g >> 6;
      b |= b >> 5;

      const dstIdx = 54 + y * rowSize + x * 3;
      bmp[dstIdx] = b;
      bmp[dstIdx + 1] = g;
      bmp[dstIdx + 2] = r;
    }
  }

  fs.writeFile(OUT_PATH, bmp, (err) => {
    if (err) return res.status(500).send('Write error');
    res.status(200).send('OK');
  });
});

app.get('/', (req, res) => {
  res.send(
    '<h3>RC Car Cam</h3>' +
    '<img id="cam" src="/latest.jpg" style="width:480px;max-width:100%;border:1px solid #333;" />' +
    '<script>setInterval(()=>{const img=document.getElementById("cam");const next=new Image();next.onload=()=>{img.src=next.src;};next.src="/latest.jpg?t="+Date.now();},750);</script>'
  );
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
