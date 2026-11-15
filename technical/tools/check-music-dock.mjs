import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.mp3', 'audio/mpeg'],
  ['.ogg', 'audio/ogg'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml; charset=utf-8'],
  ['.wav', 'audio/wav'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2']
]);

function createSilentWav(durationSeconds = 20, sampleRate = 8_000) {
  const bytesPerSample = 2;
  const dataSize = durationSeconds * sampleRate * bytesPerSample;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * bytesPerSample, 28);
  wav.writeUInt16LE(bytesPerSample, 32);
  wav.writeUInt16LE(bytesPerSample * 8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  return wav;
}

const audioFixture = createSilentWav();

const delay = milliseconds => new Promise(resolveDelay => setTimeout(resolveDelay, milliseconds));

function findEdge() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  const edgePath = candidates.find(candidate => existsSync(candidate));
  assert.ok(edgePath, `Microsoft Edge was not found at a standard path:\n${candidates.join('\n')}`);
  return edgePath;
}

async function resolveRequestPath(requestUrl) {
  const url = new URL(requestUrl, 'http://127.0.0.1');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }

  const relativePath = pathname.replace(/^\/+/, '');
  let filePath = resolve(publicRoot, relativePath);
  if (filePath !== publicRoot && !filePath.startsWith(`${publicRoot}${sep}`)) return null;

  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = join(filePath, 'index.html');
  } catch {
    return null;
  }

  try {
    const info = await stat(filePath);
    return info.isFile() ? filePath : null;
  } catch {
    return null;
  }
}

async function startStaticServer() {
  assert.ok(existsSync(join(publicRoot, 'index.html')), 'Generated public/index.html is missing; run npm run build first.');

  const server = createServer(async (request, response) => {
    const requestUrl = new URL(request.url || '/', 'http://127.0.0.1');
    if (requestUrl.pathname === '/audio/125042') {
      const rangeMatch = /^bytes=(\d+)-(\d*)$/i.exec(request.headers.range || '');
      const start = rangeMatch ? Number(rangeMatch[1]) : 0;
      if (start >= audioFixture.length) {
        response.writeHead(416, { 'content-range': `bytes */${audioFixture.length}` });
        response.end();
        return;
      }
      const requestedEnd = rangeMatch?.[2] ? Number(rangeMatch[2]) : audioFixture.length - 1;
      const end = Math.min(requestedEnd, audioFixture.length - 1);
      const body = audioFixture.subarray(start, end + 1);
      const headers = {
        'accept-ranges': 'bytes',
        'cache-control': 'no-store',
        'content-length': body.length,
        'content-type': 'audio/wav'
      };
      if (rangeMatch) headers['content-range'] = `bytes ${start}-${end}/${audioFixture.length}`;
      response.writeHead(rangeMatch ? 206 : 200, headers);
      response.end(request.method === 'HEAD' ? undefined : body);
      return;
    }

    const filePath = await resolveRequestPath(request.url || '/');
    if (!filePath) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    response.writeHead(200, {
      'cache-control': 'no-store',
      'content-type': contentTypes.get(extname(filePath).toLowerCase()) || 'application/octet-stream'
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(filePath).on('error', error => response.destroy(error)).pipe(response);
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return {
    baseUrl: `http://127.0.0.1:${address.port}/`,
    close: () => new Promise((resolveClose, rejectClose) => {
      server.closeAllConnections();
      server.close(error => error ? rejectClose(error) : resolveClose());
    })
  };
}

class CdpClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();

    socket.addEventListener('message', event => this.handleMessage(event.data));
    socket.addEventListener('close', () => {
      for (const { rejectCall } of this.pending.values()) rejectCall(new Error('Edge CDP connection closed.'));
      this.pending.clear();
    });
  }

  static async connect(webSocketDebuggerUrl) {
    const socket = new WebSocket(webSocketDebuggerUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      socket.addEventListener('open', resolveOpen, { once: true });
      socket.addEventListener('error', () => rejectOpen(new Error('Could not connect to Edge CDP.')), { once: true });
    });
    return new CdpClient(socket);
  }

  handleMessage(rawMessage) {
    const message = JSON.parse(String(rawMessage));
    if (message.id) {
      const pendingCall = this.pending.get(message.id);
      if (!pendingCall) return;
      this.pending.delete(message.id);
      clearTimeout(pendingCall.timeout);
      if (message.error) pendingCall.rejectCall(new Error(`${pendingCall.method}: ${message.error.message}`));
      else pendingCall.resolveCall(message.result);
      return;
    }
    for (const listener of this.listeners.get(message.method) || []) listener(message.params);
  }

  call(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveCall, rejectCall) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        rejectCall(new Error(`${method} timed out.`));
      }, 30_000);
      this.pending.set(id, { method, resolveCall, rejectCall, timeout });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) || [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  close() {
    this.socket.close();
  }
}

async function waitForDevToolsPort(profileDirectory, edgeProcess, stderr) {
  const portFile = join(profileDirectory, 'DevToolsActivePort');
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (edgeProcess.exitCode !== null) {
      throw new Error(`Edge exited before CDP became ready (code ${edgeProcess.exitCode}).\n${stderr.value}`);
    }
    try {
      const [port] = (await readFile(portFile, 'utf8')).trim().split(/\r?\n/);
      if (/^\d+$/.test(port)) return Number(port);
    } catch {
      // Edge creates the port file after its temporary profile is initialized.
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for Edge CDP.\n${stderr.value}`);
}

async function waitForPageTarget(cdpPort) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
      const targets = await response.json();
      const target = targets.find(candidate => candidate.type === 'page');
      if (target?.webSocketDebuggerUrl) return target.webSocketDebuggerUrl;
    } catch {
      // The discovery endpoint can lag slightly behind DevToolsActivePort.
    }
    await delay(100);
  }
  throw new Error('Edge opened CDP but did not expose a page target.');
}

async function launchEdge() {
  const profileDirectory = await mkdtemp(join(tmpdir(), 'blog-music-dock-'));
  const stderr = { value: '' };
  const edgeProcess = spawn(findEdge(), [
    '--headless=new',
    '--disable-background-networking',
    '--disable-features=msEdgeFirstRunExperience',
    '--no-default-browser-check',
    '--no-first-run',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDirectory}`,
    'about:blank'
  ], {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true
  });
  edgeProcess.stderr.setEncoding('utf8');
  edgeProcess.stderr.on('data', chunk => {
    stderr.value = `${stderr.value}${chunk}`.slice(-8_000);
  });

  try {
    const cdpPort = await waitForDevToolsPort(profileDirectory, edgeProcess, stderr);
    const webSocketDebuggerUrl = await waitForPageTarget(cdpPort);
    const client = await CdpClient.connect(webSocketDebuggerUrl);
    return { client, edgeProcess, profileDirectory };
  } catch (error) {
    edgeProcess.kill();
    await rm(profileDirectory, { force: true, recursive: true, maxRetries: 5, retryDelay: 100 });
    throw error;
  }
}

async function closeEdge({ client, edgeProcess, profileDirectory }) {
  client.close();
  if (edgeProcess.exitCode === null) {
    const exited = new Promise(resolveExit => edgeProcess.once('exit', resolveExit));
    edgeProcess.kill();
    await Promise.race([exited, delay(5_000)]);
  }
  await rm(profileDirectory, { force: true, recursive: true, maxRetries: 10, retryDelay: 100 });
}

async function evaluate(client, expression) {
  const result = await client.call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

async function waitFor(client, expression, description, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(client, expression)) return;
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  if (/audio|playback|resume/.test(description)) {
    console.error('AUDIO WAIT STATE',JSON.stringify(await evaluate(client,`(() => { const a=window.__vinyl?.audio;return a?{state:__vinyl.getState().status,src:a.currentSrc,paused:a.paused,time:a.currentTime,ready:a.readyState,network:a.networkState,error:a.error?{code:a.error.code,message:a.error.message}:null,playError:window.__dockPlayError,loads:window.__dockLoads,inputs:window.__dockInputs}:null; })()`)));
  }
  throw new Error(`Timed out waiting for ${description}.${lastError ? ` Last error: ${lastError.message}` : ''}`);
}

async function clickThroughPjax(client, selector, destinationDescription) {
  const startingUrl = await evaluate(client, 'location.href');
  const clicked = await evaluate(client, `(() => {
    window.__runtimeCheckPjaxCompleted = false;
    const runtimeCheckHandler = () => {
      window.__runtimeCheckPjaxCompleted = true;
    };
    runtimeCheckHandler.__runtimeCheckIgnore = true;
    document.addEventListener('pjax:success', runtimeCheckHandler, { once: true });
    const target = document.querySelector(${JSON.stringify(selector)});
    if (!target) return false;
    target.click();
    return true;
  })()`);
  assert.equal(clicked, true, `Could not find ${selector} for the ${destinationDescription} PJAX transition.`);
  await waitFor(
    client,
    `location.href !== ${JSON.stringify(startingUrl)} && window.__runtimeCheckPjaxCompleted === true`,
    `${destinationDescription} PJAX transition`
  );
}

// Regression contract: removing fold/drag state must fail these real input/geometry checks.
const rect = id => `(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return { x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2 }; })()`;
async function mouse(client, id, touch = false) {
  const r = await evaluate(client, rect(id));
  assert.ok(r.w > 0 && r.h > 0, `${id} must be visible before input`);
  if (touch) {
    await client.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.cx,y:r.cy}]});
    await client.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await delay(80); return;
  }
  await client.call('Input.dispatchMouseEvent', {type:'mousePressed', x:r.cx,y:r.cy,button:'left',clickCount:1});
  await client.call('Input.dispatchMouseEvent', {type:'mouseReleased', x:r.cx,y:r.cy,button:'left',clickCount:1});
}
async function reloadDock(client, description) {
  await evaluate(client, 'window.__dockPreviousDocument = true');
  await client.call('Page.reload');
  await waitFor(client, '!window.__dockPreviousDocument && document.readyState === "complete" && !!window.__musicDock', description);
}
async function drag(client, id, dx, dy, touch = false) {
  const r = await evaluate(client, rect(id));
  if (touch) {
    await client.call('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:r.cx,y:r.cy}]});
    for(let i=1;i<=8;i++) await client.call('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:r.cx+dx*i/8,y:r.cy+dy*i/8}]});
    await client.call('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  } else {
    await client.call('Input.dispatchMouseEvent', {type:'mousePressed',x:r.cx,y:r.cy,button:'left',buttons:1,clickCount:1});
    for(let i=1;i<=8;i++) await client.call('Input.dispatchMouseEvent', {type:'mouseMoved',x:r.cx+dx*i/8,y:r.cy+dy*i/8,button:'left',buttons:1});
    await client.call('Input.dispatchMouseEvent', {type:'mouseReleased',x:r.cx+dx,y:r.cy+dy,button:'left',clickCount:1});
  }
  await delay(350);
}
async function screenshot(client, label) {
  if (!process.env.MUSIC_DOCK_SCREENSHOT_DIR) return;
  await delay(1200);
  await waitFor(client,`(() => { const block=document.querySelector('.post-block'); if(!block || block.getBoundingClientRect().height < 50) return false; for(let el=block;el;el=el.parentElement) { const style=getComputedStyle(el); if(style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < .95) return false; } return true; })()`,'visible settled blog content before screenshot');
  const directory=process.env.MUSIC_DOCK_SCREENSHOT_DIR;
  assert.ok(/^(?:[A-Za-z]:[\\/]|\/)/.test(directory),'screenshot directory must be absolute');
  await mkdir(directory,{recursive:true});
  const shot=await client.call('Page.captureScreenshot',{format:'png'});
  await writeFile(join(directory,`${label}.png`),Buffer.from(shot.data,'base64'));
}

async function runDock(name, profile, baseUrl) {
  const edge=await launchEdge(), c=edge.client, audioRequests=[];
  try {
    await c.call('Page.enable'); await c.call('Runtime.enable');
    await c.call('Page.addScriptToEvaluateOnNewDocument',{source:`(() => { const play=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){return play.apply(this,arguments).catch(error=>{window.__dockPlayError={name:error.name,message:error.message};throw error;});}; })()`});
    await c.call('Network.enable');
    c.on('Network.requestWillBeSent',event=>{ const path=new URL(event.request.url).pathname; if(path.startsWith('/audio/'))audioRequests.push(path); });
    await c.call('Emulation.setDeviceMetricsOverride',profile);
    await c.call('Emulation.setTouchEmulationEnabled',{enabled:profile.mobile,maxTouchPoints:5});
    await c.call('Page.navigate',{url:baseUrl});
    await waitFor(c,`document.readyState==='complete' && !!window.__musicDock`,'dock');
    assert.equal(await evaluate(c,`!!document.getElementById('mpDockHandle')`),false,'no adjacent permanent handle');
    assert.equal(await evaluate(c,`!!document.getElementById('mpRecover')`),false,'record itself is recovery');
    const tap=async id=>mouse(c,id,profile.mobile);
    if(profile.mobile) {
      assert.equal(await evaluate(c,`miniPlayer.dataset.mode`),'collapsed');
      await screenshot(c,'revision-music-mobile-reading'+(name==='mobile-landscape'?'-landscape':''));
      const tucked=await evaluate(c,rect('mpExpand'));
      assert.ok(profile.width-tucked.x<=18.1,'only 18px intrudes into article margin');
      // Tap the visible portion: the record center is outside the viewport when tucked.
      await c.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:profile.width-8,y:tucked.cy}]});
      await c.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await delay(400);
      assert.equal(await evaluate(c,'mpPlaylist.hidden'),false,'single recovery tap also opens playlist');
      assert.equal(await evaluate(c,'mpOverlay.hidden'),true,'mobile has no blocking overlay');
      const menu=await evaluate(c,rect('mpPlaylist'));
      assert.ok(menu.w<=220 && Math.abs(menu.w-Math.min(220,profile.width/2))<=1,'phone panel is half viewport');
      assert.equal(await evaluate(c,'mpRestore.hidden'),true,'phone never offers capsule');
      await screenshot(c,'revision-music-mobile-open'+(name==='mobile-landscape'?'-landscape':''));
      await evaluate(c,`localStorage.setItem('vinyl-dock-v1:mobile',JSON.stringify({mode:'expanded',x:.5,y:.7}))`);
      await reloadDock(c,'legacy state reload');
      assert.equal(await evaluate(c,'miniPlayer.dataset.mode'),'collapsed','legacy expanded cannot create phone capsule');
      await tap('mpExpand');
      assert.equal(await evaluate(c,'__vinyl.getIdx()'),0,'opening a panel over the touch location must not select its underlying track');
    } else {
      await screenshot(c,'revision-music-desktop-expanded');
      const full=await evaluate(c,rect('miniPlayer'));
      await tap('mpFold');
      await delay(100);
      const intermediate=await evaluate(c,`({p:Number(miniPlayer.dataset.progress),color:getComputedStyle(document.getElementById('mpShell')).backgroundColor,clip:getComputedStyle(document.getElementById('mpShell')).clipPath})`);
      assert.ok(intermediate.p>0 && intermediate.p<1,'spring has measurable intermediate frame');
      const rgb=intermediate.color.match(/\d+/g).map(Number);
      assert.ok(rgb[0]>21 && rgb[0]<255,'white-gray-black intermediate shell');
      console.log('MOTION SAMPLE',JSON.stringify(intermediate));
      if(process.env.MUSIC_DOCK_SCREENSHOT_DIR) {
        const shot=await c.call('Page.captureScreenshot',{format:'png'});
        await writeFile(join(process.env.MUSIC_DOCK_SCREENSHOT_DIR,'revision-music-desktop-intermediate.png'),Buffer.from(shot.data,'base64'));
      }
      await delay(1000);
      const compact=await evaluate(c,rect('miniPlayer')),disc=await evaluate(c,rect('mpDisc'));
      assert.ok(Math.abs(full.cx-compact.cx)<1 && Math.abs(full.cy-compact.cy)<1,'center preserved');
      assert.ok(Math.abs(disc.w-42)<.1 && Math.abs(disc.cx-compact.cx)<1,'one centered 42px disc');
      await screenshot(c,'revision-music-desktop-collapsed');
      await tap('mpExpand'); await delay(300);
      await tap('mpRestore'); await delay(70);
      const reversing=await evaluate(c,'Number(miniPlayer.dataset.progress)');
      await tap('mpFold'); await delay(60);
      assert.ok(await evaluate(c,'Number(miniPlayer.dataset.progress)')<reversing,'reversal preserves incoming spring velocity');
      const moving=await evaluate(c,rect('mpExpand'));
      await c.call('Input.dispatchMouseEvent',{type:'mousePressed',x:moving.cx,y:moving.cy,button:'left',clickCount:1});
      const pressedProgress=await evaluate(c,'Number(miniPlayer.dataset.progress)');
      assert.ok(pressedProgress>.05&&pressedProgress<.95,'a menu tap does not snap the running spring');
      await c.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:moving.cx,y:moving.cy,button:'left',clickCount:1});
      await tap('mpRestore'); await delay(1100);
      assert.equal(await evaluate(c,'miniPlayer.dataset.mode'),'expanded','spring reversals settle at latest destination');
      await tap('mpFold'); await delay(1000); await tap('mpExpand');
    }
    await delay(350);
    assert.equal(await evaluate(c,'mpPlaylist.hidden'),false);
    const triggerBounds=await evaluate(c,rect('mpExpand')),panelBounds=await evaluate(c,rect('mpPlaylist'));
    assert.ok(panelBounds.x+panelBounds.w<=triggerBounds.x || triggerBounds.x+triggerBounds.w<=panelBounds.x || panelBounds.y+panelBounds.h<=triggerBounds.y || triggerBounds.y+triggerBounds.h<=panelBounds.y,'the open menu must leave the record reachable for dragging');
    // Audio continuity uses the existing local deterministic WAV fixture.
    await evaluate(c,`window.__vinyl.play(); window.__dockAudio=window.__vinyl.audio`);
    await waitFor(c,'!window.__vinyl.audio.paused && window.__vinyl.audio.currentTime>.1','audio fixture');
    const before=await evaluate(c,rect('miniPlayer'));
    await drag(c,'mpExpand',-65,-70,profile.mobile);
    const after=await evaluate(c,rect('miniPlayer'));
    console.log('DRAG',name,JSON.stringify({before,after,state:await evaluate(c,`({mode:miniPlayer.dataset.mode,edge:miniPlayer.dataset.edge,progress:miniPlayer.dataset.progress})`)}));
    assert.ok(after.cx<before.cx-35 && after.cy<before.cy-40,'record drag moves dock');
    assert.equal(await evaluate(c,'mpPlaylist.hidden'),false,'drag never toggles playlist');
    await drag(c,'mpVolume',15,0,profile.mobile);
    const range=await evaluate(c,rect('miniPlayer'));
    assert.ok(Math.abs(range.cx-after.cx)<1,'range controls do not drag dock');
    if(profile.mobile) {
      // Both edge directions, plus safe-area override (cheap browser fixture).
      await evaluate(c,`miniPlayer.style.setProperty('--mp-safe-left','30px'); miniPlayer.style.setProperty('--mp-safe-right','24px')`);
      let r=await evaluate(c,rect('mpExpand'));
      await drag(c,'mpExpand',-r.cx+35,0,true);
      assert.equal(await evaluate(c,'miniPlayer.dataset.edge'),'left');
      let edgeRect=await evaluate(c,rect('mpExpand'));
      assert.ok(Math.abs(edgeRect.x+edgeRect.w-48)<1,'left exposed area measured from safe edge');
      await c.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:39,y:edgeRect.cy}]});
      await c.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await delay(100);
      assert.equal(await evaluate(c,'mpPlaylist.hidden'),false);
      r=await evaluate(c,rect('mpExpand'));
      await drag(c,'mpExpand',profile.width-28-r.cx,0,true);
      assert.equal(await evaluate(c,'miniPlayer.dataset.edge'),'right');
      edgeRect=await evaluate(c,rect('mpExpand'));
      assert.ok(Math.abs(edgeRect.x-(profile.width-24-18))<1,'right exposed area measured from safe edge');
      await c.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:profile.width-38,y:edgeRect.cy}]});
      await c.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await waitFor(c,'!mpPlaylist.hidden','right safe-edge recovery',3000);
      assert.equal(await evaluate(c,"miniPlayer.dataset.edge"),'','recovery clears the tucked state');
      assert.equal(await evaluate(c,"!__vinyl.audio.paused && getComputedStyle(mpDisc).animationPlayState==='running'"),true,'both recoveries occur during rotating audio playback');
      await tap('mpPanelPlay'); assert.equal(await evaluate(c,'__vinyl.audio.paused'),true,'a rapid new tap on the panel is not swallowed by recovery suppression');
      await tap('mpPanelPlay'); await waitFor(c,'!__vinyl.audio.paused','rapid panel resume');
      // This starts within the previous tap's 400ms compatibility-click guard.
      await tap('mpExpand'); assert.equal(await evaluate(c,'mpPlaylist.hidden'),true,'the next rapid physical tap is not swallowed');
      await tap('mpExpand'); assert.equal(await evaluate(c,'mpPlaylist.hidden'),false,'a second rapid tap still toggles exactly once');
      for (const side of ['left','right']) {
        const from=await evaluate(c,rect('mpExpand'));
        await drag(c,'mpExpand',(side==='left'?35:profile.width-28)-from.cx,0,true);
        assert.equal(await evaluate(c,'miniPlayer.dataset.edge'),side,'repeated edge drag tucks on the requested side');
        const edge=await evaluate(c,rect('mpExpand'));
        await c.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:side==='left'?39:profile.width-38,y:edge.cy}]});
        await c.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        assert.equal(await evaluate(c,"miniPlayer.dataset.edge==='' && !mpPlaylist.hidden"),true,'repeated '+side+' recovery opens controls in one gesture');
        assert.equal(await evaluate(c,'__vinyl.getIdx()'),0,'edge recovery does not activate a track underneath the old touch location');
      }
      const h=await evaluate(c,rect('mpExpand'));
      await c.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:h.cx,y:h.cy}]});
      await c.call('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
      assert.equal(await evaluate(c,'mpPlaylist.hidden'),false,'touch cancellation does not activate the record');
      await tap('mpExpand'); assert.equal(await evaluate(c,'mpPlaylist.hidden'),true,'cancel leaves next tap functional');

    } else {
      await drag(c,'mpExpand',-1500,0);
      assert.equal(await evaluate(c,'miniPlayer.dataset.edge'),'','desktop never auto-tucks');
      await evaluate(c,'mpExpand.focus()');
      const r=await evaluate(c,rect('miniPlayer'));
      await c.call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});
      assert.ok((await evaluate(c,rect('miniPlayer'))).cx>r.cx+5,'focused record arrow movement');
    }
    await c.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await evaluate(c,`mpFold.click()`);
    assert.equal(await evaluate(c,'Number(miniPlayer.dataset.progress)'),1,'reduced motion snaps geometry');
    assert.equal(await evaluate(c,'window.__vinyl.audio===window.__dockAudio && !window.__vinyl.audio.paused'),true,'audio identity survives geometry');
    await evaluate(c,'window.__pjaxDock=window.__musicDock; window.__pjaxAudio=window.__vinyl.audio');
    await clickThroughPjax(c,'.post-title-link','article');
    await clickThroughPjax(c,'.site-title','home');
    assert.equal(await evaluate(c,'window.__pjaxDock===window.__musicDock && window.__pjaxAudio===window.__vinyl.audio && !window.__vinyl.audio.paused'),true,'PJAX preserves singleton and playback');
    assert.ok(audioRequests.length>0 && audioRequests.every(path=>path==='/audio/125042'),'opening/recovery/PJAX must not request another track: '+audioRequests.join(', '));
    await c.call('Page.navigate',{url:new URL('music/',baseUrl).href});
    await waitFor(c,`document.readyState==='complete' && !!document.getElementById('musicStage')`,'music page');
    assert.equal(await evaluate(c,'miniPlayer.hidden && mpPlaylist.hidden && mpOverlay.hidden'),true,'music page excludes dock');
    console.log(`PASS ${name}: real mouse/touch, spring samples, compact geometry, dragging, safe edges, audio, PJAX`);
  } finally {await closeEdge(edge);}
}

// These review cases catch unreachable pause, coarse-pointer desktop branches,
// positional-transform collisions, oversized geometry and real menu overflow.
async function runReviewRegressions(baseUrl) {
  const edge=await launchEdge(), c=edge.client, failures=[];
  async function check(name, fn) { try { await fn(); console.log('PASS review:',name); } catch(error) {
    failures.push(name+': '+error.message); console.error('FAIL review:',name,error.message);
    console.error('REVIEW STATE',JSON.stringify(await evaluate(c,`(() => { const a=__vinyl.audio,b=mpPanelPlay.getBoundingClientRect();return {panelHidden:mpPlaylist.hidden,button:{x:b.x,y:b.y,w:b.width,h:b.height},hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.outerHTML,audio:{src:a.currentSrc,paused:a.paused,time:a.currentTime,ready:a.readyState,error:a.error?.code},status:__vinyl.getState().status}; })()`)));
  } }
  try {
    await c.call('Page.enable'); await c.call('Runtime.enable');
    await c.call('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    await c.call('Page.navigate',{url:baseUrl});
    await waitFor(c,`document.readyState==='complete' && !!window.__musicDock && !!window.__ctlMotion`,'review page');
    await check('desktop capsule is compact',async()=>{
      const r=await evaluate(c,rect('mpShell')); assert.ok(r.w>=238&&r.w<=242&&r.h>=50&&r.h<=54,JSON.stringify(r));
    });
    await check('opening panel preserves expanded record position',async()=>{
      const before=await evaluate(c,rect('mpExpand')); await mouse(c,'mpExpand'); await delay(140);
      const after=await evaluate(c,rect('mpExpand')); assert.ok(Math.abs(before.cx-after.cx)<1&&Math.abs(before.cy-after.cy)<1,JSON.stringify({before,after}));
    });
    await delay(1600); await mouse(c,'mpClose');
    await check('manual dark mode keeps white capsule legible',async()=>{
      await evaluate(c,`document.body.classList.add('darkmode--activated')`); await delay(250);
      const colors=await evaluate(c,`({bg:getComputedStyle(mpShell).backgroundColor,ink:getComputedStyle(mpTitle).color,button:getComputedStyle(mpBtn).backgroundColor})`);
      const channels=x=>x.match(/[\d.]+/g).map(Number); const bg=channels(colors.bg), ink=channels(colors.ink);
      assert.ok(Math.abs(bg[0]-ink[0])>100,JSON.stringify(colors));
      await evaluate(c,`document.body.classList.remove('darkmode--activated')`);
    });
    await check('pointer media change collapses a wide viewport without resize',async()=>{
      await c.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
      await delay(250); assert.equal(await evaluate(c,`matchMedia('(pointer:coarse)').matches`),true);
      assert.equal(await evaluate(c,'miniPlayer.dataset.mode'),'collapsed');
      assert.equal(await evaluate(c,'mpRestore.hidden'),true);
      await c.call('Emulation.setTouchEmulationEnabled',{enabled:false}); await delay(100);
      assert.equal(await evaluate(c,'miniPlayer.dataset.mode'),'expanded');
    });
    await c.call('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    await c.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await reloadDock(c,'landscape phone');
    await check('844px coarse phone remains a single record',async()=>{
      assert.equal(await evaluate(c,'miniPlayer.dataset.mode'),'collapsed'); assert.equal(await evaluate(c,'mpRestore.hidden'),true);
      assert.ok(Math.abs((await evaluate(c,rect('mpDisc'))).w-42)<.1);
    });
    await c.call('Emulation.setDeviceMetricsOverride',{width:320,height:740,deviceScaleFactor:1,mobile:true});
    // The previous dock saves on resize. Let that event finish before seeding the
    // reload fixture, otherwise it overwrites edge:'' and input lands offscreen.
    await evaluate(c, 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await evaluate(c,`localStorage.setItem('vinyl-dock-v1:mobile',JSON.stringify({mode:'expanded',edge:'',x:.6,y:.85}))`);
    await reloadDock(c,'small phone');
    assert.equal(await evaluate(c, 'miniPlayer.dataset.edge'), '', 'reload uses the seeded visible-record fixture');
    await mouse(c,'mpExpand',true); await delay(1600);
    assert.equal(await evaluate(c, 'mpPlaylist.hidden'), false, 'open the panel before checking or using its controls');
    await check('320px phone panel has no horizontal overflow',async()=>{
      const overflow=await evaluate(c,`({w:mpPlaylist.clientWidth,scroll:mpPlaylist.scrollWidth,offenders:[...mpPlaylist.children].filter(e=>e.getBoundingClientRect().right>mpPlaylist.getBoundingClientRect().right-7).map(e=>e.className)})`);
      assert.ok(overflow.scroll<=overflow.w+1,JSON.stringify(overflow));
    });
    await check('panel pause and resume preserves audio position and synchronizes both buttons',async()=>{
      assert.equal(await evaluate(c,`!!document.getElementById('mpPanelPlay')`),true,'panel playback toggle is reachable');
      await mouse(c,'mpPanelPlay',true); await waitFor(c,'!__vinyl.audio.paused && __vinyl.audio.currentTime>.3','panel playback');
      await evaluate(c,`window.__reviewAudio=__vinyl.audio;window.__reviewTime=__vinyl.audio.currentTime`);
      await mouse(c,'mpPanelPlay',true); await delay(120);
      assert.equal(await evaluate(c,`__vinyl.audio.paused && mpPanelPlay.getAttribute('aria-pressed')==='false' && mpBtn.getAttribute('aria-pressed')==='false'`),true,'pause synchronizes UI');
      const paused=await evaluate(c,'__vinyl.audio.currentTime'); await mouse(c,'mpPanelPlay',true);
      await waitFor(c,'!__vinyl.audio.paused','panel resume');
      assert.equal(await evaluate(c,`__vinyl.audio===__reviewAudio && mpPanelPlay.getAttribute('aria-pressed')==='true' && mpBtn.getAttribute('aria-pressed')==='true'`),true);
      assert.ok((await evaluate(c,'__vinyl.audio.currentTime'))>=paused-.05,'resume must not reload/reset');
      await evaluate(c,'__vinyl.toggle()');
    });
    assert.deepEqual(failures,[],'review regressions');
  } finally { await closeEdge(edge); }
}

let server;
try {
  server=await startStaticServer();
  if (!process.env.MUSIC_DOCK_PROFILE) await runReviewRegressions(server.baseUrl);
  if (!process.env.MUSIC_DOCK_REVIEW_ONLY) {
  if (!process.env.MUSIC_DOCK_PROFILE || process.env.MUSIC_DOCK_PROFILE==='desktop') await runDock('desktop',{width:1280,height:900,deviceScaleFactor:1,mobile:false},server.baseUrl);
  if (!process.env.MUSIC_DOCK_PROFILE || process.env.MUSIC_DOCK_PROFILE==='mobile') await runDock('mobile',{width:390,height:844,deviceScaleFactor:1,mobile:true},server.baseUrl);
  if (!process.env.MUSIC_DOCK_PROFILE || process.env.MUSIC_DOCK_PROFILE==='mobile-landscape') await runDock('mobile-landscape',{width:844,height:390,deviceScaleFactor:1,mobile:true},server.baseUrl);
  }
} finally {if(server) await server.close();}
