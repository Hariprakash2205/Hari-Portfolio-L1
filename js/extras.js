/* Extra effects. Delete this file and extras.css to remove them. */
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const all = (s) => [...document.querySelectorAll(s)];

  /* Rotating job titles */
  const roles = all('.rotator span');
  let current = 0;
  if (!calm) setInterval(() => {
    roles[current].classList.remove('on');
    current = (current + 1) % roles.length;
    roles[current].classList.add('on');
  }, 2400);

  /* Numbers count up the first time they are seen */
  const counter = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    counter.unobserve(target);
    const end = Number(target.dataset.count), suffix = target.dataset.suffix || '';
    let begin;
    function step(time) {
      begin ??= time;
      const part = Math.min(1, (time - begin) / 1200);
      target.textContent = Math.round(end * (1 - (1 - part) ** 3)) + suffix;
      if (part < 1) requestAnimationFrame(step);
    }
    if (!calm) requestAnimationFrame(step);
  }), { threshold: .6 });
  all('[data-count]').forEach((el) => counter.observe(el));

  /* Project filter */
  all('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    const wanted = button.dataset.filter;
    const apply = () => {
      all('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      document.querySelector('.bento').dataset.view = wanted;
      all('[data-tags]').forEach((card) => {
        card.hidden = wanted !== 'all' && !card.dataset.tags.split(' ').includes(wanted);
        card.classList.add('shown');
      });
    };
    if (calm || !document.startViewTransition) apply();
    else document.startViewTransition(apply);
  }));

  /* Connected points behind the hero, drawn toward the pointer */
  const canvas = document.getElementById('network');
  const ctx = canvas.getContext('2d');
  const hero = canvas.parentElement;
  let width, height, nodes = [], pointer = null, visible = true, frame, colour;

  const readColour = () => { colour = getComputedStyle(document.documentElement).getPropertyValue('--teal').trim(); };

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    nodes = Array.from({ length: Math.min(80, Math.round(width * height / 15000)) }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35,
    }));
    draw();
  }

  function line(a, b, reach) {
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > reach) return;
    ctx.globalAlpha = (1 - d / reach) * .6;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = colour;
    nodes.forEach((n, i) => {
      ctx.globalAlpha = .8;
      ctx.beginPath(); ctx.arc(n.x, n.y, 2, 0, Math.PI * 2); ctx.fill();
      for (let j = i + 1; j < nodes.length; j++) line(n, nodes[j], 130);
      if (pointer) line(n, pointer, 200);
    });
  }

  function loop() {
    nodes.forEach((n) => {
      if (pointer && Math.hypot(pointer.x - n.x, pointer.y - n.y) < 200) {
        n.x += (pointer.x - n.x) * .004;
        n.y += (pointer.y - n.y) * .004;
      }
      n.x += n.vx; n.y += n.vy;
      if (n.x < 0 || n.x > width) n.vx *= -1;
      if (n.y < 0 || n.y > height) n.vy *= -1;
    });
    draw();
    frame = visible ? requestAnimationFrame(loop) : null;
  }

  hero.addEventListener('pointermove', (e) => {
    const box = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - box.left, y: e.clientY - box.top };
  });
  ['pointerleave', 'pointerup', 'pointercancel'].forEach((n) => hero.addEventListener(n, () => { pointer = null; }));
  addEventListener('themechange', () => { readColour(); draw(); });
  readColour();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !calm && !frame) frame = requestAnimationFrame(loop);
  }).observe(canvas);
})();
