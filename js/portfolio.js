const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* 1. Scroll story: points that rearrange into different views */
const canvas = $('#plot');
const ctx = canvas.getContext('2d');
const COUNT = 210;
const MODES = ['raw', 'trend', 'bars', 'clusters'];
// Seeded random numbers, so every view looks the same on each visit
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Positions are stored from 0 to 1 and scaled to the canvas size
const layouts = { raw: [], trend: [], bars: [], clusters: [] };
const heights = [8, 14, 20, 26, 33, 22, 36, 51]; // add up to COUNT
const centres = [[.25, .3], [.72, .4], [.45, .76]];
let column = 0, used = 0;
for (let i = 0; i < COUNT; i++) {
  layouts.raw.push([.04 + rand() * .92, .04 + rand() * .92]);
  const x = .05 + .9 * (i / COUNT);
  layouts.trend.push([x, .9 - .8 * x + (rand() - .5) * .17]);
  if (used === heights[column]) { column++; used = 0; }
  layouts.bars.push([.07 + column * .116 + (used % 3) * .025, .95 - Math.floor(used / 3) * .048]);
  used++;
  const [cx, cy] = centres[i % 3];
  const angle = rand() * Math.PI * 2, radius = Math.sqrt(rand()) * .16;
  layouts.clusters.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
}

const points = layouts.raw.map(([x, y]) => ({ x, y }));
let mode = 'raw', visible = true, frame, pointer = null;
let width = 0, height = 0, colours = [];

function readColours() {
  const style = getComputedStyle(root);
  colours = ['--teal', '--accent', '--pink', '--line'].map((v) => style.getPropertyValue(v).trim());
}

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw(0);
}

function draw(time) {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = colours[3];
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(0, height * i / 5); ctx.lineTo(width, height * i / 5); ctx.stroke();
  }
  points.forEach((p, i) => {
    let [tx, ty] = layouts[mode][i];
    if (!calm && mode === 'raw') {
      tx += Math.sin(time / 900 + i) * .018;
      ty += Math.cos(time / 1100 + i * 2) * .018;
    }
    if (pointer) {
      const dx = tx - pointer.x, dy = ty - pointer.y, d = Math.hypot(dx, dy);
      if (d < .17 && d > 0) { tx += dx / d * (.17 - d); ty += dy / d * (.17 - d); }
    }
    const ease = calm ? 1 : .04 + (i % 9) * .006;
    p.x += (tx - p.x) * ease;
    p.y += (ty - p.y) * ease;
    const group = mode === 'bars' ? 0 : i % 3;
    ctx.fillStyle = colours[group];
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, Math.max(2.4, width / 125), 0, Math.PI * 2);
    ctx.fill();
  });
  if (mode === 'trend') {
    ctx.strokeStyle = colours[1];
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(.05 * width, .86 * height); ctx.lineTo(.95 * width, .14 * height); ctx.stroke();
  }
}

function loop(time) {
  draw(time);
  frame = visible && !calm ? requestAnimationFrame(loop) : null;
}
function start() { if (visible && !calm && !frame) frame = requestAnimationFrame(loop); }

const story = $('#story');
const steps = $$('.steps li');
// The story stays pinned only on screens large enough to hold it
const roomy = matchMedia('(min-width: 861px) and (min-height: 640px)');

function setMode(next) {
  mode = next;
  $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === next)));
  steps.forEach((s, i) => s.classList.toggle('on', MODES[i] === next));
  if (calm) draw(0);
}

// While pinned, scrolling through the section moves from one view to the next
function storyScroll() {
  if (!story.classList.contains('pinned')) return;
  const box = story.getBoundingClientRect();
  const done = Math.min(.999, Math.max(0, -box.top / (box.height - innerHeight)));
  const next = MODES[Math.floor(done * MODES.length)];
  if (next !== mode) setMode(next);
}

function pin() {
  story.classList.toggle('pinned', roomy.matches && !calm);
  storyScroll();
}

$$('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  if (!story.classList.contains('pinned')) return setMode(b.dataset.mode);
  const index = MODES.indexOf(b.dataset.mode);
  const travel = story.offsetHeight - innerHeight;
  scrollTo({ top: story.offsetTop + travel * (index + .5) / MODES.length, behavior: 'smooth' });
}));

canvas.addEventListener('pointermove', (e) => {
  const box = canvas.getBoundingClientRect();
  pointer = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  if (calm) draw(0);
});
['pointerleave', 'pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, () => { pointer = null; }));

readColours();
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); }).observe(canvas);
roomy.addEventListener('change', pin);
addEventListener('scroll', storyScroll, { passive: true });
pin();
if (calm) setMode('trend'); else start();

/* 2. Light and dark theme */
const themeButton = $('#theme');
function labelTheme() { themeButton.textContent = root.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'; }
function switchTheme() {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  labelTheme(); readColours(); draw(0);
  dispatchEvent(new Event('themechange'));
}
themeButton.addEventListener('click', () => {
  // Newer browsers reveal the new theme in a growing circle from the button
  if (calm || !document.startViewTransition) return switchTheme();
  const box = themeButton.getBoundingClientRect();
  root.style.setProperty('--tx', `${box.left + box.width / 2}px`);
  root.style.setProperty('--ty', `${box.top + box.height / 2}px`);
  root.classList.add('theming');
  document.startViewTransition(switchTheme).finished.finally(() => root.classList.remove('theming'));
});
labelTheme();

/* 3. Sections appear as you scroll */
root.classList.add('js');
const revealer = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('shown'); revealer.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach((el) => revealer.observe(el));

/* 4. Scroll progress, timeline fill and active menu link */
const timeline = $('.timeline');
function onScroll() {
  const max = root.scrollHeight - innerHeight;
  $('#progress').style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  const box = timeline.getBoundingClientRect();
  const line = innerHeight * .7;
  timeline.style.setProperty('--fill', Math.min(1, Math.max(0, (line - box.top) / box.height)));
  $$('.job').forEach((job) => job.classList.toggle('reached', job.getBoundingClientRect().top < line));
  let current = '';
  $$('section[id], footer[id]').forEach((s) => { if (s.getBoundingClientRect().top < innerHeight * .4) current = s.id; });
  if (max - scrollY < 4) current = 'contact';
  $$('nav a').forEach((a) => a.hash === '#' + current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* 5. Pointer glow and tilt on project cards, depth on the portrait */
const fine = matchMedia('(pointer: fine)').matches && !calm;
// Returns the pointer position inside an element, from -0.5 to 0.5
function offset(el, e) {
  const box = el.getBoundingClientRect();
  return [(e.clientX - box.left) / box.width - .5, (e.clientY - box.top) / box.height - .5, box];
}
function tilt(target, x, y, degrees) {
  target.style.setProperty('--rx', `${-y * degrees}deg`);
  target.style.setProperty('--ry', `${x * degrees}deg`);
}
$$('.card').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const [x, y, box] = offset(card, e);
    card.style.setProperty('--x', `${e.clientX - box.left}px`);
    card.style.setProperty('--y', `${e.clientY - box.top}px`);
    // The wide SmartRx card stays flat so its table is easy to read
    if (fine && !card.classList.contains('c-rx')) tilt(card, x, y, 7);
  });
  card.addEventListener('pointerleave', () => tilt(card, 0, 0, 0));
});
const portrait = $('.portrait');
function movePortrait(x, y) {
  tilt($('.frame'), x, y, 9);
  $$('.float').forEach((chip, i) => {
    chip.style.setProperty('--px', x * (18 + i * 8));
    chip.style.setProperty('--py', y * (18 + i * 8));
  });
}
if (fine) {
  portrait.addEventListener('pointermove', (e) => movePortrait(...offset(portrait, e).slice(0, 2)));
  portrait.addEventListener('pointerleave', () => movePortrait(0, 0));
}

/* 6. SmartRx demo */
const read = $('#read'), result = $('#result');
read.addEventListener('click', () => {
  if (!result.hidden) {
    result.hidden = true;
    read.textContent = 'Extract medicines';
    read.setAttribute('aria-expanded', 'false');
    return;
  }
  read.disabled = true;
  read.closest('.pad').classList.add('scanning');
  setTimeout(() => {
    read.closest('.pad').classList.remove('scanning');
    result.hidden = false;
    read.disabled = false;
    read.textContent = 'Hide result';
    read.setAttribute('aria-expanded', 'true');
  }, calm ? 0 : 1100);
});

/* 7. Copy email */
$('#copy').addEventListener('click', async (e) => {
  try {
    await navigator.clipboard.writeText('hprakashkathirvel@gmail.com');
    e.target.textContent = 'Email copied';
  } catch {
    e.target.textContent = 'Select the address above to copy';
  }
  setTimeout(() => { e.target.textContent = 'Copy email'; }, 2500);
});
