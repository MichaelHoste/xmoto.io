// Records the video of the README (web/images/demo.webp): a run of level 943
// on a phone (the jump, a flip and the looping), played with the touch
// controls from the keys of run.json.
//
//   node test/demo_video/record.js [output.webp]
//
// Requires the dev server running (node server.js → http://localhost:3001),
// ffmpeg and img2webp (brew install ffmpeg webp). About 1 minute.
//
// The game doesn't run in real time: each frame of the video is 1/30s of the
// clock of the page (requestAnimationFrame, performance.now, the CSS
// transitions), however long its screenshot takes.
//
// run.json: "keys" are [throttle (1) or brake (-1), lean back (1) or forward
// (-1)], each held for "steps_per_key" steps of the physics; "turns": the
// steps where a tap turns the bike. The run depends on the physics: after a
// change of the physics that moves the bike, it has to be found again.
const { chromium }  = require('playwright');
const { execFileSync } = require('child_process');
const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { manual_clock, start_run } = require('./page');

const BASE   = process.env.XMOTO_URL || 'http://localhost:3001';
const ROOT   = path.join(__dirname, '..', '..');
const OUTPUT = path.resolve(process.argv[2] || path.join(ROOT, 'web', 'images', 'demo.webp'));
const RUN    = JSON.parse(fs.readFileSync(path.join(__dirname, 'run.json')));

const FROM    = 18.9; // seconds of the run: the video starts before the jump
const TO      = 31.5; // and ends after the looping
const FPS     = 30;
const WIDTH   = 800;
const HEIGHT  = 370;
const ZOOM    = 1.3;  // of the camera: closer than the game
const QUALITY = 35;   // of the WebP

(async () => {
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'xmoto-demo-'));
  fs.mkdirSync(path.join(frames, 'full'));
  fs.mkdirSync(path.join(frames, 'small'));

  // (drawn by the graphics chip, like on a phone)
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page    = await context.newPage();
  page.on('pageerror', (error) => console.log('Page error:', error.message));

  await page.addInitScript(manual_clock);
  await page.goto(`${BASE}/?level=${RUN.level}&mobile=true`);
  await page.waitForFunction(() => window.xmoto_level && xmoto_level.scene && xmoto_level.moto.physics, null, { timeout: 20000, polling: 100 });
  await page.waitForTimeout(600);
  // (the level without its heart: less to look at)
  await page.addStyleTag({ content: '#level-favorite { display: none !important } #levels-block { padding-right: 14px !important }' });
  await page.evaluate(() => document.querySelector('.start-play').click()); // "Tap to play"
  await page.waitForTimeout(600);
  await page.evaluate(start_run, { run: RUN, zoom: ZOOM });

  let saved = 0;
  for (let frame = 1; frame <= Math.round(TO * FPS); frame++) {
    await page.evaluate((ms) => { window.__frame(ms); window.__animate(ms); }, 1000 / FPS);
    if (frame / FPS >= FROM) await page.screenshot({ path: path.join(frames, 'full', `${String(saved++).padStart(4, '0')}.png`) });
  }

  const end = await page.evaluate(() => ({ steps: window.__steps(), dead: xmoto_level.moto.dead, x: xmoto_level.moto.physics.state.center.x }));
  await browser.close();
  console.log(`${saved} frames, ${end.steps} steps, the bike at x = ${end.x.toFixed(2)}`);
  if (end.dead) throw new Error('The bike is dead: the run of run.json no longer fits the physics');

  execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(frames, 'full', '%04d.png'), '-vf', `scale=${WIDTH}:-2:flags=lanczos`, path.join(frames, 'small', '%04d.png')]);
  const small = fs.readdirSync(path.join(frames, 'small')).sort().map((file) => path.join(frames, 'small', file));
  // (-kmin 0 -kmax 1: every frame is a key frame)
  execFileSync('img2webp', ['-loop', '0', '-kmin', '0', '-kmax', '1', '-lossy', '-q', String(QUALITY), '-m', '4', '-d', String(Math.round(1000 / FPS)), ...small, '-o', OUTPUT], { stdio: 'ignore' });
  fs.rmSync(frames, { recursive: true });
  console.log(`${OUTPUT}: ${(fs.statSync(OUTPUT).size / 1e6).toFixed(1)} MB`);
})();
