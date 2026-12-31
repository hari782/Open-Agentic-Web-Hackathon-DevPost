// Visual effects: a drifting particle network on a canvas, 3D card tilt toward the
// pointer, and count-up numbers. Decoration only. Every effect is skipped when the person
// prefers reduced motion, and none of it can take focus or cover a control.

/**
 * Whether the person asked the system for less motion.
 *
 * :return: True when animations should be skipped.
 */
function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A slow particle network drawn behind the page.
 */
class Particles {
  /**
   * :param canvas: The full-page canvas.
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.dots = [];
    this.running = true;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => {
      this.running = !document.hidden;
      if (this.running) {
        this.frame();
      }
    });
    this.frame();
  }

  /**
   * Match the canvas to the window and re-seed the dots.
   */
  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = this.w * ratio;
    this.canvas.height = this.h * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(90, (this.w * this.h) / 18000));
    this.dots = Array.from({ length: count }, () => ({
      x: Math.random() * this.w, y: Math.random() * this.h,
      vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
      r: 1 + Math.random() * 1.6,
    }));
  }

  /**
   * Draw one frame and schedule the next.
   */
  frame() {
    if (!this.running) {
      return;
    }
    const { ctx, dots } = this;
    ctx.clearRect(0, 0, this.w, this.h);
    for (const dot of dots) {
      dot.x = (dot.x + dot.vx + this.w) % this.w;
      dot.y = (dot.y + dot.vy + this.h) % this.h;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(160, 175, 255, 0.8)";
      ctx.fill();
    }
    for (let i = 0; i < dots.length; i += 1) {
      for (let j = i + 1; j < dots.length; j += 1) {
        const dx = dots[i].x - dots[j].x;
        const dy = dots[i].y - dots[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < 130) {
          ctx.strokeStyle = `rgba(124, 108, 255, ${0.22 * (1 - dist / 130)})`;
          ctx.beginPath();
          ctx.moveTo(dots[i].x, dots[i].y);
          ctx.lineTo(dots[j].x, dots[j].y);
          ctx.stroke();
        }
      }
    }
    window.requestAnimationFrame(() => this.frame());
  }
}

/**
 * Tilt cards toward the pointer, and count numbers up.
 */
class Interactions {
  /**
   * Follow the pointer over any element with the "tilt" class.
   */
  static startTilt() {
    document.addEventListener("pointermove", (event) => {
      const card = event.target.closest?.(".tilt");
      if (!card || event.pointerType === "touch") {
        return;
      }
      const box = card.getBoundingClientRect();
      const px = (event.clientX - box.left) / box.width - 0.5;
      const py = (event.clientY - box.top) / box.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg) translateZ(6px)`;
    });
    document.addEventListener("pointerout", (event) => {
      const card = event.target.closest?.(".tilt");
      if (card) {
        card.style.transform = "";
      }
    });
  }

  /**
   * Count each [data-count] number up from zero after a screen draws.
   */
  static countUp() {
    for (const node of document.querySelectorAll("[data-count]")) {
      const target = Number(node.dataset.count);
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / 700);
        node.textContent = String(Math.round(target * (1 - (1 - t) ** 3)));
        if (t < 1) {
          window.requestAnimationFrame(step);
        }
      };
      window.requestAnimationFrame(step);
    }
  }
}

if (!reducedMotion()) {
  const canvas = document.querySelector("#fx-canvas");
  if (canvas) {
    new Particles(canvas);
  }
  Interactions.startTilt();
  document.addEventListener("handrail:rendered", Interactions.countUp);
}
