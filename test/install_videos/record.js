// Records the 2 videos that show how to install the game on a phone
// (web/videos/install-android.mp4 and install-ios.mp4, shown by
// web/install_help.js): the start screen of the game, in the browser of a phone
// drawn by phone.html.
//
//   node test/install_videos/record.js             # both
//   node test/install_videos/record.js ios         # only one
//   node test/install_videos/record.js ios --at=5  # only an image, at this second: /tmp/install-ios.png
//
// Requires the dev server running (node server.js → http://localhost:3001),
// ffmpeg, and the Internet (the font of Android).
const { chromium }     = require('playwright');
const { execFile }     = require('child_process');
const { promisify }    = require('util');
const fs   = require('fs');
const os   = require('os');
const path = require('path');

const BASE    = process.env.XMOTO_URL || 'http://localhost:3001';
const run     = promisify(execFile);
const VIDEOS  = path.join(__dirname, '..', '..', 'web', 'videos');
const FPS     = 30;
const PAGES   = 3;   // filming together, per video
const WIDTH   = 390;
const HEIGHT  = 844; // (phone.html)
const at      = (process.argv.find((arg) => arg.startsWith('--at=')) || '').slice(5);
const systems = ['android', 'ios'].filter((system) => !process.argv.slice(2).some((arg) => !arg.startsWith('--')) || process.argv.includes(system));

// The height of the page of the game: in the browser, and installed
const GAME = { android: { browser: HEIGHT - 90, app: HEIGHT }, ios: { browser: HEIGHT - 54, app: HEIGHT - 54 } };

const film_game = async (browser, height) => {
  const page = await browser.newPage({ viewport: { width: WIDTH, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(`${BASE}/?mobile=true`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.xmoto_level && xmoto_level.scene && xmoto_level.moto.physics, null, { polling: 100 });
  await page.waitForTimeout(1500);
  const image = await page.screenshot({ type: 'png' });
  await page.close();
  return `data:image/png;base64,${image.toString('base64')}`;
};

const open_phone = async (browser, system, images) => {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => console.log('Page error:', error.message));
  await page.goto(`${BASE}/test/install_videos/phone.html?system=${system}`, { waitUntil: 'networkidle' });
  await page.evaluate(async (images) => {
    for (const name in images) document.getElementById(`game-${name}`).src = images[name];
    await Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode())]);
  }, images);
  return page;
};

const record = async (browser, system) => {
  const [in_browser, app] = await Promise.all([film_game(browser, GAME[system].browser), film_game(browser, GAME[system].app)]);
  const images = { browser: in_browser, app };
  if (at) {
    const page = await open_phone(browser, system, images);
    await page.evaluate((time) => seek(time), +at);
    return page.screenshot({ path: `/tmp/install-${system}.png` });
  }

  // (an image only depends on its time: several pages film a part each)
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'xmoto-install-'));
  let count;
  await Promise.all(Array.from({ length: PAGES }, async (_, part) => {
    const page = await open_phone(browser, system, images);
    count = Math.round(await page.evaluate(() => LENGTH) * FPS);
    for (let frame = Math.floor(count * part / PAGES); frame < Math.floor(count * (part + 1) / PAGES); frame++) {
      await page.evaluate((time) => seek(time), frame / FPS);
      await page.screenshot({ path: path.join(frames, `${String(frame).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 96 });
    }
    await page.close();
  }));

  // (twice the size it's shown at: sharp on a Retina screen)
  const output = path.join(VIDEOS, `install-${system}.mp4`);
  fs.mkdirSync(VIDEOS, { recursive: true });
  await run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(frames, '%04d.jpg'),
    '-vf', 'scale=600:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '24',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', output]);
  fs.rmSync(frames, { recursive: true });
  console.log(`${output}: ${count / FPS}s, ${Math.round(fs.statSync(output).size / 1000)} KB`);
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  await Promise.all(systems.map((system) => record(browser, system)));
  await browser.close();
})();
