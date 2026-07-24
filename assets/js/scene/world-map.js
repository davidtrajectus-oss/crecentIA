/* =========================================================
   CrecentIA — Mapa mundial 2D con hubs y arcos animados
   (sección "Red y visión global", estética del prototipo)

   Canvas 2D sin dependencias: proyecta los mismos puntos de
   tierra del globo (globe-dots.json) en equirectangular,
   resalta los hubs y dibuja arcos que viajan entre ellos
   mientras la sección está en el viewport.

   Uso: <div class="world-map" data-dots="assets/data/globe-dots.json">
          <canvas aria-hidden="true"></canvas>
        </div>
        <script src="assets/js/scene/world-map.js" defer></script>
   ========================================================= */

(function () {
  "use strict";

  var container = document.querySelector(".world-map");
  if (!container) return;
  var canvas = container.querySelector("canvas");
  if (!canvas) return;

  var prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Rango de latitud visible (coincide con los datos generados: -60..85)
  var LAT_MAX = 85;
  var LAT_MIN = -60;

  // Hubs [lat, lon] — mismos que el globo 3D
  var HUBS = [
    [40.42, -3.7], [51.51, -0.13], [40.71, -74.01], [19.43, -99.13],
    [-23.55, -46.63], [-34.61, -58.38], [6.52, 3.38], [25.2, 55.27],
    [1.35, 103.82], [35.68, 139.69], [-33.87, 151.21],
  ];

  var COLOR_DOT = "rgba(110, 140, 210, 0.4)";
  var COLOR_HUB = "#9dc4ff";
  var COLOR_ARC = "rgba(138, 180, 255, 0.75)";
  var COLOR_PULSE = "#eaf3ff";

  var ctx = canvas.getContext("2d");
  var dots = [];
  var width = 0, height = 0, dpr = 1;
  var running = false;
  var rafId = null;

  function project(lat, lon) {
    return {
      x: ((lon + 180) / 360) * width,
      y: ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * height,
    };
  }

  function resize() {
    var rect = container.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---- Arcos: ciclo continuo entre pares de hubs al azar ---- */

  var arcs = [];
  var MAX_ARCS = 3;
  var spawnCooldown = 0;

  function spawnArc() {
    var i = Math.floor(Math.random() * HUBS.length);
    var j = Math.floor(Math.random() * HUBS.length);
    if (j === i) j = (j + 1) % HUBS.length;
    var a = project(HUBS[i][0], HUBS[i][1]);
    var b = project(HUBS[j][0], HUBS[j][1]);
    var mx = (a.x + b.x) / 2;
    var dist = Math.hypot(b.x - a.x, b.y - a.y);
    var my = Math.min(a.y, b.y) - dist * 0.22 - height * 0.06;
    arcs.push({
      a: a, b: b, c: { x: mx, y: my },
      t: 0,
      draw: 1.6 + Math.random() * 0.9,   // segundos de trazado
      hold: 1.0 + Math.random() * 0.8,   // pulso recorriendo
      fade: 0.9,
    });
  }

  function bezier(p, a, c, b) {
    var u = 1 - p;
    return {
      x: u * u * a.x + 2 * u * p * c.x + p * p * b.x,
      y: u * u * a.y + 2 * u * p * c.y + p * p * b.y,
    };
  }

  function drawArcPath(arc, upTo) {
    ctx.beginPath();
    var steps = 48;
    for (var s = 0; s <= steps * upTo; s++) {
      var pt = bezier(s / steps, arc.a, arc.c, arc.b);
      if (s === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
  }

  /* ---- Render ---- */

  var last = 0;

  function render(now) {
    if (!running) return;
    rafId = requestAnimationFrame(render);

    var dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;

    ctx.clearRect(0, 0, width, height);

    // Puntos de tierra
    var r = Math.max(width / 640, 0.9);
    ctx.fillStyle = COLOR_DOT;
    for (var i = 0; i < dots.length; i++) {
      var p = project(dots[i][0], dots[i][1]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hubs con halo pulsante
    var time = now / 1000;
    for (var h = 0; h < HUBS.length; h++) {
      var hp = project(HUBS[h][0], HUBS[h][1]);
      var pulse = prefersReducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2 + h * 1.7);
      var glow = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, r * 7);
      glow.addColorStop(0, "rgba(157, 196, 255, " + (0.5 + pulse * 0.35) + ")");
      glow.addColorStop(1, "rgba(157, 196, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, r * 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLOR_HUB;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, r * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Arcos
    ctx.lineWidth = Math.max(width / 900, 1);
    if (!prefersReducedMotion) {
      spawnCooldown -= dt;
      if (spawnCooldown <= 0 && arcs.length < MAX_ARCS) {
        spawnArc();
        spawnCooldown = 0.8 + Math.random() * 1.2;
      }

      for (var k = arcs.length - 1; k >= 0; k--) {
        var arc = arcs[k];
        arc.t += dt;
        var alpha, head;

        if (arc.t < arc.draw) {
          var pr = arc.t / arc.draw;
          var eased = 1 - Math.pow(1 - pr, 3);
          ctx.strokeStyle = COLOR_ARC;
          ctx.globalAlpha = Math.min(1, pr * 4);
          drawArcPath(arc, eased);
          head = bezier(eased, arc.a, arc.c, arc.b);
        } else if (arc.t < arc.draw + arc.hold) {
          ctx.strokeStyle = COLOR_ARC;
          ctx.globalAlpha = 1;
          drawArcPath(arc, 1);
          head = bezier((arc.t - arc.draw) / arc.hold, arc.a, arc.c, arc.b);
        } else if (arc.t < arc.draw + arc.hold + arc.fade) {
          alpha = 1 - (arc.t - arc.draw - arc.hold) / arc.fade;
          ctx.strokeStyle = COLOR_ARC;
          ctx.globalAlpha = alpha;
          drawArcPath(arc, 1);
        } else {
          arcs.splice(k, 1);
          continue;
        }

        if (head) {
          ctx.globalAlpha = 1;
          var pg = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, r * 5);
          pg.addColorStop(0, COLOR_PULSE);
          pg.addColorStop(1, "rgba(234, 243, 255, 0)");
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(head.x, head.y, r * 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    } else {
      // Reduced motion: tres arcos estáticos representativos
      ctx.strokeStyle = COLOR_ARC;
      ctx.globalAlpha = 0.5;
      [[0, 2], [0, 8], [2, 4]].forEach(function (pair) {
        var a = project(HUBS[pair[0]][0], HUBS[pair[0]][1]);
        var b = project(HUBS[pair[1]][0], HUBS[pair[1]][1]);
        var dist = Math.hypot(b.x - a.x, b.y - a.y);
        var arc = { a: a, b: b, c: { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - dist * 0.22 } };
        drawArcPath(arc, 1);
      });
      ctx.globalAlpha = 1;
    }
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    rafId = requestAnimationFrame(render);
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
  }

  /* ---- Arranque: solo anima cuando la sección está en pantalla ---- */

  fetch(container.dataset.dots || "assets/data/globe-dots.json")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      dots = data;
      resize();
      window.addEventListener("resize", function () { resize(); });

      var inView = true;
      if ("IntersectionObserver" in window) {
        inView = false;
        new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              inView = entry.isIntersecting;
              if (inView && !document.hidden) start();
              else stop();
            });
          },
          { threshold: 0.1 }
        ).observe(container);
      } else {
        start();
      }

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) stop();
        else if (inView) start();
      });

      // Referencia interna para depuración (renderiza un frame manualmente)
      window.__crecentiaMap = {
        step: function (t) {
          var wasRunning = running;
          running = true;
          render(typeof t === "number" ? t : performance.now());
          cancelAnimationFrame(rafId);
          running = wasRunning;
        },
      };
    })
    .catch(function () {
      container.classList.add("is-hidden");
    });
})();
