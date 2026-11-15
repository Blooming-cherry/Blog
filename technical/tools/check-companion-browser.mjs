import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const siteRoot = process.env.COMPANION_SITE_ROOT;
const root = siteRoot ? resolve(siteRoot) : fileURLToPath(new URL('../source/', import.meta.url));
const requests = [], errors = [], revisionFailures = [], menuMetrics = [];
const revisionCheck = (condition, message) => { if (!condition) revisionFailures.push(message); };
const html = siteRoot ? await readFile(join(root, 'index.html'), 'utf8') : `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--ctl-ink:#212121;--ctl-surface:#fff;--ctl-line:#ddd;--ctl-muted:#666;--ctl-bg:#f6f6f6;--ctl-accent:#426ea5}</style><link rel="stylesheet" href="/js/companion/companion.css"></head><body><main><h1>文章测试</h1><p>正文先可读</p><input id="search" aria-label="搜索"></main><script src="/js/companion/preferences.js"></script><script src="/js/companion/voice.js"></script><script src="/js/companion/rig-renderer.js"></script><script src="/js/companion/renderer.js"></script><script src="/js/companion/controller.js"></script><script>window.BlogCompanion&&BlogCompanion.bootstrap();</script></body></html>`;
const types = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://test').pathname); requests.push(pathname);
  if (pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); return; }
  const target = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
  if (!target.startsWith(resolve(root) + sep)) { res.writeHead(403); res.end(); return; }
  try { const data = await readFile(target); res.writeHead(200, { 'Content-Type': (types[extname(target)] || 'application/octet-stream') + '; charset=utf-8' }); res.end(data); }
  catch { res.writeHead(404); res.end('missing'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const delay = ms => new Promise(done => setTimeout(done, ms));
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(edge);
const profile = await mkdtemp(join(tmpdir(), 'blog-companion-check-'));
const child = spawn(edge, ['--headless=new', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
let socket;
try {
  let port;
  for (let i = 0; i < 150; i++) { try { port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); if (port) break; } catch {} await delay(100); }
  assert.ok(port, 'Edge CDP starts');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.addEventListener('open', done, { once: true }); socket.addEventListener('error', fail, { once: true }); });
  let id = 0; const pending = new Map();
  socket.addEventListener('message', event => {
    const result = JSON.parse(String(event.data));
    if (result.id && pending.has(result.id)) { const p = pending.get(result.id); pending.delete(result.id); clearTimeout(p.timer); result.error ? p.fail(new Error(result.error.message)) : p.done(result.result); }
    if (result.method === 'Runtime.exceptionThrown') errors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text);
  });
  const call = (method, params = {}) => new Promise((done, fail) => { const requestId = ++id; const timer = setTimeout(() => fail(new Error(method + ' timeout')), 20000); pending.set(requestId, { done, fail, timer }); socket.send(JSON.stringify({ id: requestId, method, params })); });
  const evaluate = async expression => { const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const wait = async (expression, ms = 15000) => { const until = Date.now() + ms; do { if (await evaluate(expression)) return; await delay(100); } while (Date.now() < until); throw new Error('Timeout: ' + expression); };
  await call('Runtime.enable'); await call('Page.enable'); await call('Page.bringToFront');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await call('Emulation.setTouchEmulationEnabled', { enabled: true });
  await call('Page.navigate', { url: base }); await wait("Boolean(window.__blogCompanion)", 30000);
  assert.equal(await evaluate("document.querySelectorAll('#blog-companion').length"), 1, 'One controller mounts');
  assert.equal(requests.some(p => p.includes('/vendor/') || p.endsWith('.moc3') || p.endsWith('manifest.json')), false, 'Mobile first view makes no dynamic resource requests');
  const box = selector => evaluate(`(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}})()`);
  const initial = await box('#blog-companion');
  assert.ok(initial.right <= 18.1 && initial.right > 0, 'Default mobile tucked figure exposes at most 18px');
  const tap = async (x,y) => { await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]}); await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await delay(100); };
  await tap(9,initial.y+initial.height/2);
  await wait("window.__blogCompanion.state==='ready'||window.__blogCompanion.state==='error'");
  const modelState = await evaluate("({state:__blogCompanion.state,error:__blogCompanion.lastError&&__blogCompanion.lastError.message})");
  assert.equal(modelState.state, 'ready', JSON.stringify(modelState));
  assert.equal(await evaluate("document.querySelectorAll('#blog-companion canvas').length"), 1);
  const expanded = await box('#blog-companion');
  assert.equal(expanded.width,115,'Mobile full form has half prior width');
  assert.equal(expanded.height,115,'Mobile full form has half prior height');
  for (const [width,height] of [[390,844],[320,568],[667,320]]) {
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true}); await delay(100);
    const trigger=await box('[data-companion-more]'); await tap(trigger.x+22,trigger.y+22); await delay(250);
    assert.equal(await evaluate('__blogCompanion.menu.hidden'),false,'Phone ellipsis opens settings by real touch');
    const figure=await box('#blog-companion'), menu=await box('#companion-menu');
    menuMetrics.push({viewport:[width,height],menu,figure});
    revisionCheck(await evaluate("getComputedStyle(__blogCompanion.more).backgroundColor==='rgba(0, 0, 0, 0)'"),'Mobile ellipsis remains bare while the menu is active');
    const more = await box('[data-companion-more]');
    revisionCheck(more.x>=figure.x && more.y>=figure.y && more.right<=figure.right && more.bottom<=figure.bottom,'Mobile ellipsis hit area stays inside the avatar upper left');
    revisionCheck(more.x<=figure.x+8 && more.y<=figure.y+8,'Mobile ellipsis starts at the avatar upper left');
    if (width === 390 || width === 320) {
      revisionCheck(menu.height <= (width === 390 ? 300 : 320),`Compact menu height fits ${width}px phone: ${menu.height}`);
      revisionCheck(await evaluate("[...__blogCompanion.menu.querySelectorAll('.companion-actions button')].every(b=>{const h=b.getBoundingClientRect().height;return h>=28&&h<=30})"),'Mobile action rows are 28–30px tall');
      revisionCheck(await evaluate("(()=>{const h=__blogCompanion.menu.querySelector('.companion-menu-head').getBoundingClientRect().height;return h>=28&&h<=30})()"),'Mobile heading is 28–30px tall');
    }
    assert.ok(menu.bottom<=figure.y-7.9,'Menu remains above head without overlap: '+JSON.stringify({width,height,figure,menu}));
    assert.ok(Math.abs(menu.width-Math.min(width*.5,220))<1,'Menu is half viewport width');
    assert.ok(menu.x>=7.9&&menu.right<=width-7.9&&menu.y>=7.9,'Menu stays in viewport');
    assert.equal(await evaluate(`(()=>{const m=document.querySelector('#companion-menu');return m.scrollWidth<=m.clientWidth})()`),true,'Compact controls do not overflow');
    if (process.env.COMPANION_SCREENSHOT_DIR) {
      await mkdir(process.env.COMPANION_SCREENSHOT_DIR,{recursive:true});
      const shot=await call('Page.captureScreenshot',{format:'png'});
      await writeFile(join(process.env.COMPANION_SCREENSHOT_DIR,`revision-companion-${width}x${height}.png`),Buffer.from(shot.data,'base64'));
    }
    await evaluate("window.dispatchEvent(new CustomEvent('blog:float-menu-open',{detail:{source:'music'}}))");
    assert.equal(await evaluate('__blogCompanion.menu.hidden'),true,'Music opening closes companion menu');
  }
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true}); await delay(100);
  await evaluate('__blogCompanion.setMenu(true)');
  for (const [size,expected] of [[220,110],[270,115]]) {
    const control=await box(`[data-size="${size}"]`); await tap(control.x+control.width/2,control.y+control.height/2);
    assert.equal((await box('#blog-companion')).width,expected,'Phone size selector responds to real touch');
  }
  await evaluate('__blogCompanion.setMenu(false)');
  const dragTo=async(x,y,cancel=false)=>{const r=await box('#blog-companion');const a={x:Math.max(2,Math.min(388,r.x+r.width/2)),y:r.y+r.height/2};await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});for(let i=1;i<=6;i++)await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(x-a.x)*i/6,y:a.y+(y-a.y)*i/6}]});await call('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await delay(400);};
  await dragTo(195,450); const free=await box('#blog-companion'); assert.ok(free.x>70&&free.x<200,'Touch drag keeps free position');
  await dragTo(389,450); const right=await box('#blog-companion'); assert.ok(right.x>=372,'Release near right edge tucks');
  revisionCheck(right.width===44 && right.height===44,'Tucked phone avatar becomes a 44px poster hit area');
  revisionCheck(await evaluate("getComputedStyle(__blogCompanion.stage).visibility==='hidden'&&getComputedStyle(__blogCompanion.root.querySelector('img')).visibility!=='hidden'"),'Tucked phone avatar shows poster instead of canvas');
  revisionCheck(await evaluate("__blogCompanion.renderer.rig ? __blogCompanion.renderer.rig.paused : !__blogCompanion.renderer.app.ticker.started"),'Tucked phone renderer pauses');
  await tap(381,right.y+right.height/2); assert.equal((await box('#blog-companion')).width,115,'Edge tap restores expanded mode');
  revisionCheck(await evaluate("__blogCompanion.renderer.rig ? !__blogCompanion.renderer.rig.paused : __blogCompanion.renderer.app.ticker.started"),'Restoring tucked phone resumes renderer');
  await evaluate('__blogCompanion.setMenu(true)');
  assert.ok(await evaluate('parseFloat(__blogCompanion.menu.style.left)<0'),'Right anchored mobile menu exercises horizontal offset');
  await call('Emulation.setTouchEmulationEnabled',{enabled:false});
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false}); await delay(250);
  const switchedMenu=await box('#companion-menu');
  revisionCheck(await evaluate("__blogCompanion.menu.style.left===''&&__blogCompanion.menu.style.maxHeight===''"),'Switching open mobile menu to desktop clears mobile offsets');
  revisionCheck(switchedMenu.x>=0 && switchedMenu.right<=1280 && switchedMenu.width===232,'Desktop menu after mobile switch remains visible at desktop width: '+JSON.stringify(switchedMenu));
  revisionCheck((await box('#blog-companion')).width===270,'Mobile tuck never collapses desktop avatar');
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true}); await delay(100); await evaluate('__blogCompanion.setMenu(false)');
  await dragTo(1,450); const left=await box('#blog-companion'); assert.ok(left.right<=18.1,'Release near left edge tucks');
  await tap(9,left.y+left.height/2);
  await dragTo(195,400,true); assert.ok((await box('#blog-companion')).x>=8,'Pointer cancel does not tuck');
  assert.equal(await evaluate('Boolean(__blogCompanion.suppressClick)'),false,'Cancel does not swallow next click');
  assert.equal(await evaluate("(()=>{const p=JSON.parse(localStorage.getItem('blog-companion-v1')).mobilePosition;return p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1})()"),true,'Mobile position is persisted normalized');
  const desktopBefore=await evaluate('JSON.stringify(__blogCompanion.preferences.value.position)');
  await evaluate("__blogCompanion.root.style.setProperty('--companion-safe-left','24px');__blogCompanion.root.style.setProperty('--companion-safe-right','20px');__blogCompanion.root.style.setProperty('--companion-safe-top','12px');__blogCompanion.root.style.setProperty('--companion-safe-bottom','18px');__blogCompanion.apply()");
  const safe=await box('#blog-companion'); assert.ok(safe.x>=32&&safe.right<=362&&safe.y>=20&&safe.bottom<=818,'Safe-area clamp preserves internal inset');
  await evaluate("__blogCompanion.collapse()"); const safeTuck=await box('#blog-companion'); assert.ok(safeTuck.right<=42.1,'Tuck adds exposed width only after actual safe area');
  assert.equal(await evaluate('JSON.stringify(__blogCompanion.preferences.value.position)'),desktopBefore,'Mobile never changes desktop position');
  await evaluate("for(const side of ['left','right','top','bottom'])__blogCompanion.root.style.removeProperty('--companion-safe-'+side);__blogCompanion.expand()");
  await evaluate("for(let i=0;i<5;i++){document.dispatchEvent(new Event('pjax:send'));document.dispatchEvent(new Event('pjax:success'));BlogCompanion.bootstrap();}void 0");
  assert.equal(await evaluate("document.querySelectorAll('#blog-companion').length"), 1, 'PJAX and bootstrap stay single-instance');
  await evaluate("document.querySelector('[data-companion-more]').click()");
  assert.equal(await evaluate("document.activeElement.closest('[data-companion-menu]')!==null"), true, 'Menu gets keyboard focus');
  assert.equal(await evaluate("document.querySelector('[data-companion-voice-controls]').hidden"), true, 'Unavailable voice controls stay hidden');
  assert.match(await evaluate("document.querySelector('[data-companion-voice-notice]').textContent"), /(尚未|未|暂无).*语音|语音.*(尚未|未|暂无)/, 'Menu explains that no companion voice is available');
  await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  assert.equal(await evaluate("document.activeElement.hasAttribute('data-companion-more')"), true, 'Escape restores trigger focus');
  await evaluate("if(!document.querySelector('#search')){const input=document.createElement('input');input.id='search';document.body.append(input);}document.querySelector('[data-companion-more]').click();document.querySelector('#search').focus()");
  assert.equal(await evaluate("document.querySelector('[data-companion-menu]').hidden"), true, 'Search focus closes menu');
  await evaluate("__blogCompanion.collapse()");
  assert.equal(await evaluate("(__blogCompanion.renderer.rig ? !__blogCompanion.renderer.rig.paused && !__blogCompanion.renderer.rig.reduced : __blogCompanion.renderer.app.ticker.started)"), false, 'Collapsed rendering pauses');
  await evaluate("__blogCompanion.expand()");
  await wait("__blogCompanion.state==='ready'");
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await wait("(__blogCompanion.renderer.rig ? !__blogCompanion.renderer.rig.paused && !__blogCompanion.renderer.rig.reduced : __blogCompanion.renderer.app.ticker.started)===false");
  assert.equal(await evaluate("(__blogCompanion.renderer.rig ? !__blogCompanion.renderer.rig.paused && !__blogCompanion.renderer.rig.reduced : __blogCompanion.renderer.app.ticker.started)"), false, 'Reduced motion stops continuous ticker');
  await evaluate("__blogCompanion.destroy();BlogCompanion.bootstrap();void 0");
  assert.equal(await evaluate("document.querySelectorAll('#blog-companion').length"), 1, 'Destroy and remount cleanly');
  await evaluate("localStorage.removeItem('blog-companion-v1')");
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await call('Emulation.setTouchEmulationEnabled', { enabled: false });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__nativeFetch=window.fetch;window.__nativeAudio=window.Audio;' });
  await call('Page.navigate', { url: base });
  await wait("window.__blogCompanion?.state==='ready'", 30000);
  assert.equal((await box('#blog-companion')).width,270,'Desktop size remains 270px');
  assert.equal(await evaluate("document.querySelectorAll('#blog-companion canvas').length"), 1, 'Desktop automatically loads one real model');
  assert.equal(await evaluate("window.fetch===window.__nativeFetch&&window.Audio===window.__nativeAudio"), true, 'Page preserves native fetch and Audio');
  assert.equal(await evaluate("document.querySelectorAll('#waifu,#live2d').length"), 0, 'Old widget is absent');
  await evaluate('__blogCompanion.collapse()');
  assert.equal((await box('#blog-companion')).width,40,'Desktop collapse preserves its 40px in-place avatar');
  assert.equal(await evaluate("__blogCompanion.root.classList.contains('is-tucked')"),false,'Desktop collapse never applies mobile edge fold');
  await evaluate('__blogCompanion.expand()');
  if (siteRoot) {
    assert.equal(await evaluate("Boolean(window.__vinyl?.audio)&&window.__vinyl.audio.paused&&!window.__vinyl.audio.getAttribute('src')"), true, 'Existing music stays paused without eager audio loading');
    await wait("typeof window.Pjax==='function'", 30000);
    const targetPath = await evaluate("Array.from(document.querySelectorAll('a.post-title-link[href]')).map(a=>new URL(a.href,location.href)).find(u=>u.origin===location.origin&&u.pathname!=='/'&&u.pathname.endsWith('/')&&!u.pathname.startsWith('/music'))?.pathname");
    assert.ok(targetPath, 'Actual blog navigation target exists');
    await evaluate("window.__companionBefore=window.__blogCompanion;window.__musicBefore=window.__vinyl;window.__pjaxDone=0;document.addEventListener('pjax:success',()=>window.__pjaxDone++);new Pjax({elements:'a',selectors:['title','#pjax']}).loadUrl(" + JSON.stringify(base + targetPath) + ");void 0");
    try { await wait("window.__pjaxDone>0", 15000); } catch(error) { console.log(JSON.stringify({requests:requests.slice(-15),errors,state:await evaluate("({url:location.href,done:window.__pjaxDone,body:document.body.innerText.slice(0,80)})")})); throw error; }
    assert.equal(await evaluate("window.__blogCompanion===window.__companionBefore&&window.__vinyl===window.__musicBefore&&document.querySelectorAll('#blog-companion canvas').length===1"), true, 'Actual PJAX preserves model and music singletons');
  }
  if (siteRoot) {
    await evaluate("new Pjax({elements:'a',selectors:['title','#pjax']}).loadUrl(" + JSON.stringify(base + '/') + ");void 0");
    await wait("window.__pjaxDone>1", 15000);
    assert.equal(await evaluate("window.__blogCompanion===window.__companionBefore&&window.__vinyl===window.__musicBefore&&document.querySelectorAll('#blog-companion canvas').length===1&&document.querySelectorAll('#waifu,#live2d').length===0"), true, 'Actual article round trip preserves singleton');
  }
  assert.deepEqual(errors, [], 'No uncaught runtime errors');
  assert.deepEqual(revisionFailures, [], 'Mobile finish regressions');
  console.log('PASS real Edge: mobile delayed fetch; same-origin real model ready; one canvas; 5 PJAX cycles; keyboard Escape/focus; search; collapse; reduced motion; destroy/remount.');
  console.log(JSON.stringify({ requests: requests.length, model: modelState, exceptions: errors.length, desktopAutoLoad: true, nativeApisPreserved: true, builtSite: Boolean(siteRoot), actualPjaxRoundTrip: Boolean(siteRoot),menuMetrics }));
} finally {
  if (socket) socket.close();
  child.kill(); await delay(400);
  server.closeAllConnections(); await new Promise(done => server.close(done));
  const target = resolve(profile);
  assert.ok(target.startsWith(resolve(tmpdir()) + sep) && target.includes('blog-companion-check-'));
  await rm(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
