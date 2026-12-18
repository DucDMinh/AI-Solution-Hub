// Smoke Layer 0 qua Chrome DevTools Protocol (không cần dependency).
// Cần `pnpm dev` đang chạy + DB đã seed. Dùng: node e2e/smoke-cdp.mjs
// CHROME_PATH đổi đường dẫn Chrome nếu khác mặc định Windows.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFileSync, rmSync } from 'node:fs';

const out = mkdtempSync(join(tmpdir(), 'aih-e2e-'));
const BASE = 'http://localhost:3000';
const port = 9334;
rmSync(`${out}/e2e-profile`, { recursive: true, force: true });
const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${out}/e2e-profile`, '--no-first-run', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'} ${label} ${extra}`); };

try {
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    await sleep(300);
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 200));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
    pending.get(d.id)?.(d);
  };
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const until = async (expr, ms = 60000) => { for (let t = 0; t < ms; t += 300) { if (await js(expr)) return true; await sleep(300); } return false; };
  const go = async (path) => { await send('Page.navigate', { url: BASE + path }); await sleep(800); await until(`document.readyState==='complete'`); };
  const rect = (selector) => js(`(()=>{const e=${selector};if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  const click = async (selector) => {
    const point = await rect(selector);
    if (!point) return check(`element exists ${selector}`, false);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: point[0], y: point[1], button: 'left', clickCount: 1 });
    await sleep(500);
  };
  const type = async (selector, text) => { await click(selector); await send('Input.insertText', { text }); await sleep(100); };
  const key = async (k, code, vk) => { for (const t of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: t, key: k, code, windowsVirtualKeyCode: vk }); await sleep(400); };
  const shot = async (name) => writeFileSync(`${out}/${name}.png`, Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'));
  const noOverflow = async (label) => check(`${label} không cuộn ngang`, await js(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`));
  const byText = (tag, text) => `[...document.querySelectorAll('${tag}')].find(e=>e.textContent.trim()==='${text}')`;
  const cards = `document.querySelectorAll('a[aria-label^="Xem chi tiết:"]').length`;

  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');

  for (const width of [1280, 375]) {
    console.log(`--- ${width}px`);
    await send('Network.clearBrowserCookies');
    await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });

    await go('/');
    check('mở / vào thẳng thư viện', (await js('location.pathname')) === '/');
    check('thấy 8 giải pháp', await until(`${cards}===8`, 45000), `(${await js(cards)})`);
    await sleep(800);
    await noOverflow('library'); await shot(`${width}-library`);
    check('stat tổng = 8', await until(`[...document.querySelectorAll('p')].some(p=>p.textContent==='Tổng giải pháp'&&p.nextElementSibling?.textContent==='8')`, 15000));

    await type(`document.querySelector('input[type=search]')`, 'Huế');
    check('search lọc còn 1', await until(`${cards}===1`, 15000), `(${await js(cards)})`);
    await go('/');
    await until(`${cards}===8`);

    const href = await js(`document.querySelectorAll('a[aria-label^="Xem chi tiết:"]')[1].getAttribute('href')`);
    // Bấm thường mở xem nhanh (R-55); sang trang đầy đủ bằng "Xem đầy đủ" trong bảng.
    await click(`document.querySelectorAll('a[aria-label^="Xem chi tiết:"]')[1]`);
    const panelLabel = await js(`document.querySelectorAll('a[aria-label^="Xem chi tiết:"]')[1].getAttribute('aria-label').replace('Xem chi tiết:', 'Xem nhanh:')`);
    check('bấm Xem chi tiết mở đúng xem nhanh', await until(`!!document.querySelector('aside[aria-label=${JSON.stringify(panelLabel)}]')`, 15000));
    await click(byText('a', 'Xem đầy đủ'));
    check('mở detail', await until(`location.pathname==='${href}' && !!document.querySelector('article h1')`, 45000));
    await send('Page.reload'); await sleep(1000);
    check('deep-link reload detail', await until(`!!document.querySelector('article h1') && location.pathname==='${href}'`, 45000));
    await sleep(1500);
    await noOverflow('detail'); await shot(`${width}-detail`);
    const title = await js(`document.querySelector('article h1').textContent`);
    await click(byText('a', 'Giải pháp sau'));
    check('next đổi giải pháp', await until(`document.querySelector('article h1') && document.querySelector('article h1').textContent!==${JSON.stringify(title)}`, 30000));

    await go('/solutions/khong-ton-tai');
    check('detail not-found', await until(`document.querySelector('h1')?.textContent==='Không tìm thấy giải pháp'`, 30000));

    if (width === 375) {
      await go('/');
      await until(`${cards}===8`);
      const menu = `document.querySelector('button[aria-label="Mở điều hướng"]')`;
      await click(menu);
      check('drawer mở', await js(`document.querySelector('dialog#sidebar').open && ${menu}.getAttribute('aria-expanded')==='true'`));
      await shot('375-drawer');
      await key('Escape', 'Escape', 27);
      check('drawer Esc đóng, focus về nút menu', await js(`!document.querySelector('dialog#sidebar').open && document.activeElement===${menu}`));
    }
  }
  console.log('--- console errors:', errors.length);
  [...new Set(errors)].slice(0, 8).forEach((e) => console.log('  ', e));
  console.log(`--- failures: ${failures}`);
  console.log(`screenshots: ${out}`);
  process.exitCode = failures || errors.length ? 1 : 0;
  ws.close();
} finally {
  chrome.kill();
}
