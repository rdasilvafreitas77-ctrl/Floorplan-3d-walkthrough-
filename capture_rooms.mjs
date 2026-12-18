import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const ROOT = path.resolve(process.argv[2] || new URL('./glebe-road', import.meta.url).pathname);
const SHOTS = path.join(ROOT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    const mime = ext === '.html' ? 'text/html' : ext === '.json' ? 'application/json' : ext === '.png' ? 'image/png' : 'text/plain';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404); res.end('Not found');
  }
});

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const dbgPort = 9333;

  const chrome = spawn('google-chrome', [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--remote-debugging-port=' + dbgPort,
    '--window-size=390,844',
    'http://127.0.0.1:' + port + '/index.html'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    try {
      const resp = await fetch('http://127.0.0.1:' + dbgPort + '/json');
      const list = await resp.json();
      const page = list.find(t => t.type === 'page' && t.url.includes('127.0.0.1:' + port));
      if (page && page.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
  }
  if (!wsUrl) throw new Error('Chrome CDP did not start');

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 1;
  const pending = new Map();
  const errors = [];

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push('EXCEPTION: ' + JSON.stringify(msg.params.exceptionDetails));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push('LOG_ERR: ' + msg.params.entry.text);
    }
  };

  const cdp = (method, params = {}) => new Promise((res, rej) => {
    const id = seq++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await cdp('Runtime.enable');
  await cdp('Log.enable');
  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true
  });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    const r = await cdp('Runtime.evaluate', { expression: 'Boolean(window.__WALKTHROUGH__)', returnByValue: true });
    if (r.result && r.result.value === true) { ready = true; break; }
    await new Promise(r => setTimeout(r, 300));
  }
  console.log('WALKTHROUGH READY:', ready);

  if (ready) {
    await new Promise(r => setTimeout(r, 1200));
    const colTests = await cdp('Runtime.evaluate', {
      expression: "JSON.stringify({" +
        "blockedByLeftWall: window.__WALKTHROUGH__.testCollision(1.0, 5.5, -1.5, 5.5, 'ground')," +
        "blockedByRearWall: window.__WALKTHROUGH__.testCollision(0.8, 1.0, 0.8, -1.5, 'ground')," +
        "walkThroughFrenchDoors: window.__WALKTHROUGH__.testCollision(2.3, 1.2, 2.3, -2.0, 'ground')," +
        "walkThroughHallDoor: window.__WALKTHROUGH__.testCollision(4.3, 5.0, 2.8, 5.0, 'ground')," +
        "blockedByMasterBedWall: window.__WALKTHROUGH__.testCollision(1.5, 5.0, -1.0, 5.0, 'first')" +
      "})",
      returnByValue: true
    });
    console.log('COLLISION TESTS:', colTests.result.value);

    const rooms = [
      'living_room', 'kitchen_diner', 'entrance_hall',
      'master_bedroom', 'rear_bedroom', 'box_bedroom',
      'shower_room', 'garden_pool'
    ];
    for (const room of rooms) {
      await cdp('Runtime.evaluate', { expression: "window.__WALKTHROUGH__.jumpToRoom('" + room + "')" });
      await new Promise(r => setTimeout(r, 500));
      const shot = await cdp('Page.captureScreenshot', { format: 'png' });
      const outPath = path.join(SHOTS,  (room === 'garden_pool' ? 'garden' : room) + '.png');
      fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
      console.log('Captured:', outPath);
    }
  }

  console.log('ERRORS:', errors.length ? errors : 'NONE');
  ws.close();
  chrome.kill('SIGKILL');
  server.close();
}

main().catch(e => { console.error(e); process.exit(1); });