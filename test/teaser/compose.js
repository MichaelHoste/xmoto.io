// Makes the teaser from the shots recorded by record.js: the titles and the
// frames (compose.html), the music (music.js), then the video.
//
//   node test/teaser/compose.js [--frames=dir] [output.mp4]
//   node test/teaser/compose.js --at=4.5,37     # only these seconds, as images
//   node test/teaser/compose.js --sound         # only the sound of the video is replaced
//
// --no-engine: without the sound of the engine of the bike.
//
// Requires ffmpeg. The titles use Avenir Next (macOS).
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs    = require('fs');
const os    = require('os');
const path  = require('path');
const shots = require('./shots');
const music = require('./music');

const args   = process.argv.slice(2);
const option = (name, value) => (args.find((arg) => arg.startsWith(`--${name}=`)) || `--${name}=${value}`).slice(name.length + 3);
const FRAMES = path.resolve(option('frames', path.join(os.tmpdir(), 'xmoto-teaser')));
const AT     = option('at', '');
const OUTPUT = path.resolve(args.find((arg) => !arg.startsWith('--')) || 'xmoto-io-teaser.mp4');
const LOGO   = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'images', 'logo.svg'), 'utf8');
const FPS    = 60;

const WAV    = path.join(FRAMES, 'music.wav');

const replace_sound = () => {
  const silent = path.join(FRAMES, 'previous.mp4');
  fs.copyFileSync(OUTPUT, silent);
  music(shots, FRAMES, WAV, { engine: !args.includes('--no-engine') });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', silent, '-i', WAV, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', OUTPUT]);
};

(async () => {
  if (args.includes('--sound')) return replace_sound();

  const total  = shots.reduce((sum, shot) => sum + shot.length, 0) * FPS;
  const frames = AT ? AT.split(',').map((second) => Math.round(second * FPS)) : [...Array(total).keys()];
  const images = path.join(FRAMES, AT ? 'check' : 'video');
  fs.rmSync(images, { recursive: true, force: true });
  fs.mkdirSync(images, { recursive: true });

  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const workers = 6;
  await Promise.all([...Array(workers).keys()].map(async (worker) => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (error) => console.log('Page error:', error.message));
    await page.goto(`file://${path.join(__dirname, 'compose.html')}`);
    await page.evaluate(([shots, frames, logo]) => setup(shots, frames, logo), [shots, FRAMES, LOGO]);
    const share = frames.slice(Math.floor(frames.length * worker / workers), Math.floor(frames.length * (worker + 1) / workers));
    for (const frame of share) {
      await page.evaluate((time) => render(time), frame / FPS);
      await page.screenshot({ path: path.join(images, `${String(frame).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
    }
  }));
  await browser.close();
  if (AT) return console.log(images);

  music(shots, FRAMES, WAV, { engine: !args.includes('--no-engine') });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(images, '%04d.jpg'), '-i', WAV,
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', OUTPUT]);
  console.log(`${OUTPUT}: ${(fs.statSync(OUTPUT).size / 1e6).toFixed(1)} MB`);
})();
