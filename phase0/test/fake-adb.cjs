// A stand-in for adb, for android-dry.mjs: a copy of Node named adb loads this first. The "phone" is a
// folder and a desktop Chrome. It is loaded into the test under trial too, to interrupt it.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { pathToFileURL } = require('node:url');

const { FAKE_PHONE: folder, FAKE_PORT: port, FAKE_MODE: mode } = process.env;
const TOP = 150; // the page does not start at the top of a phone screen
const DPR = 2;
const download = () => path.join(folder, 'Download');

if (path.basename(process.execPath).toLowerCase().replace(/\.exe$/, '') === 'adb') {
  Module.runMain = () => answer().then(
    (out) => process.stdout.write(out ?? '', () => process.exit(0)),
    (error) => { process.stderr.write(String(error), () => process.exit(1)); },
  );
} else if (mode === 'interrupt') {
  const timer = setInterval(() => {
    if (!fs.existsSync(path.join(folder, 'interrupt'))) return;
    clearInterval(timer);
    process.emit('SIGINT');
  }, 100);
  timer.unref();
}

async function tab() {
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ours = tabs.filter((t) => t.type === 'page' && /^Playkiln check/.test(t.title)).at(0);
  const socket = new WebSocket(ours.webSocketDebuggerUrl);
  await new Promise((done, failed) => { socket.onopen = done; socket.onerror = failed; });
  const call = (method, params) => new Promise((done) => {
    socket.onmessage = (event) => done(JSON.parse(event.data).result);
    socket.send(JSON.stringify({ id: 1, method, params }));
  });
  return { call, close: () => socket.close() };
}

const show = (address) => fetch(`http://127.0.0.1:${port}/json/new?${address}`, { method: 'PUT' });

async function touch(x1, y1, x2, y2) {
  const page = await tab();
  const send = (type, x, y) => page.call('Input.dispatchTouchEvent',
    { type, touchPoints: x === undefined ? [] : [{ x: x / DPR, y: (y - TOP) / DPR }] });
  await send('touchStart', x1, y1);
  for (let i = 1; i <= 8; i++) await send('touchMove', x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8);
  await new Promise((done) => setTimeout(done, 80));
  await send('touchEnd');
  page.close();
}

async function screenshot() {
  const page = await tab();
  const { data } = await page.call('Page.captureScreenshot', {});
  const { result } = await page.call('Runtime.evaluate', {
    returnByValue: true,
    awaitPromise: true,
    expression: `(async () => {
      const image = new Image();
      image.src = 'data:image/png;base64,${data}';
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height + ${TOP};
      canvas.getContext('2d').drawImage(image, 0, ${TOP});
      return canvas.toDataURL().split(',')[1];
    })()`,
  });
  page.close();
  return Buffer.from(result.value, 'base64');
}

async function answer() {
  // Node has turned the first word into a path; only its last part was typed.
  const words = [path.basename(process.argv[1]), ...process.argv.slice(2)];
  const line = words.join(' ');
  fs.appendFileSync(path.join(folder, 'calls.log'), `${line}\n`);
  if (words[0] === 'devices') return 'List of devices attached\nFAKE\tdevice\n';
  if (words[0] === 'push') return void fs.copyFileSync(words[1], path.join(download(), path.posix.basename(words[2])));
  if (words[0] === 'forward') return words[1] === '--remove' ? '' : `${port}\n`;
  if (words[0] === 'reverse') return '';
  if (/^shell ls /.test(line)) return `${fs.readdirSync(download()).join('\n')}\n`;
  const removed = line.match(/^shell rm -f '\/sdcard\/Download\/(.*)'$/)?.[1];
  if (removed) return void fs.rmSync(path.join(download(), removed), { force: true });
  if (/getprop/.test(line)) return 'fake\n';
  if (/dumpsys package/.test(line)) return 'versionName=0.0\n';
  if (/wm size/.test(line)) return 'Physical size: 780x1838\n';
  if (/content query/.test(line)) return 'Row: 0 _id=7\n';
  if (/am start/.test(line)) {
    const address = words[words.indexOf('-d') + 1];
    const name = fs.readdirSync(download()).find((n) => /^playkiln-android-test-\w+\.html$/.test(n) && !n.includes('-old'));
    if (address.startsWith('http:')) await show(address);
    else if (mode === 'http') {
      // Both ways of opening from Download end on an error page, and one saves a second copy first.
      fs.copyFileSync(path.join(download(), name), path.join(download(), name.replace('.html', ' (1).html')));
      await show(`file:///sdcard/Download/${name}`);
    } else await show(pathToFileURL(path.join(download(), name)).href);
    return '';
  }
  if (words[1] === 'input' && words[2] === 'tap') return void await touch(+words[3], +words[4], +words[3], +words[4]);
  if (words[1] === 'input' && words[2] === 'swipe') return void await touch(+words[3], +words[4], +words[5], +words[6]);
  if (/screencap/.test(line)) return screenshot();
  return '';
}
