// The starlings on the log-in page. Each bird steers by three rules: head for the flock's
// wandering centre, match its neighbours' direction, and keep a little distance from them.

const NEAR = 40;
const MAX_SPEED = 2.2;

export function startFlock(canvas) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let sun = { x: 0, y: 0 };
  let roam = 0; // how far the flock wanders from the sun
  let birds = [];
  let tick = 0;

  const resize = () => {
    const scale = devicePixelRatio || 1;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // The stylesheet decides where the sun is, as percentages.
    const style = getComputedStyle(canvas);
    sun = {
      x: (parseFloat(style.getPropertyValue('--sun-x')) / 100) * width,
      y: (parseFloat(style.getPropertyValue('--sun-y')) / 100) * height,
    };
    roam = Math.min(width, height) * 0.16;
  };

  const scatter = () => {
    birds = Array.from({ length: width < 600 ? 60 : 150 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.sqrt(Math.random()) * roam;
      return {
        x: sun.x + Math.cos(angle) * distance,
        y: sun.y + Math.sin(angle) * distance,
        vx: MAX_SPEED,
        vy: 0,
        size: 3 + Math.random() * 3.5,
        flap: Math.random() * Math.PI * 2,
      };
    });
  };

  const step = () => {
    tick += 1;
    const targetX = sun.x + roam * Math.sin(tick / 170);
    const targetY = sun.y + roam * 0.5 * Math.sin(tick / 110);
    for (const bird of birds) {
      let ax = (targetX - bird.x) * 0.0016;
      let ay = (targetY - bird.y) * 0.002;
      for (const other of birds) {
        const dx = bird.x - other.x;
        const dy = bird.y - other.y;
        const squared = dx * dx + dy * dy;
        if (other === bird || squared > NEAR * NEAR) continue;
        ax += (other.vx - bird.vx) * 0.004 + (dx / (squared + 8)) * 0.4;
        ay += (other.vy - bird.vy) * 0.004 + (dy / (squared + 8)) * 0.4;
      }
      bird.vx += ax;
      bird.vy += ay;
      const slow = Math.min(1, MAX_SPEED / Math.hypot(bird.vx, bird.vy));
      bird.vx *= slow;
      bird.vy *= slow;
      bird.x += bird.vx;
      bird.y += bird.vy;
      bird.flap += 0.3;
    }
  };

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = '#0a1c24';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const { x, y, vx, vy, size, flap } of birds) {
      const heading = Math.atan2(vy, vx);
      const spread = 2 + Math.sin(flap) * 0.45; // angle of each wing, measured from the beak
      for (const side of [-1, 1]) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(heading + spread * side) * size, y + Math.sin(heading + spread * side) * size);
      }
    }
    ctx.stroke();
  };

  const frame = () => {
    if (!canvas.isConnected) return; // the page was closed, so stop
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
    if (!still) step();
    draw();
    requestAnimationFrame(frame);
  };

  // Wait until the canvas is on the page and has a size, then start with the flock already formed.
  requestAnimationFrame(() => {
    resize();
    scatter();
    for (let i = 0; i < 120; i += 1) step();
    frame();
  });
}
