/* =========================================================
   CrecentIA — Motor de escena 3D (globo + estrellas + arcos)

   Globo de puntos luminosos estilo prototipo: los continentes
   se dibujan como partículas, con halo atmosférico, campo de
   estrellas con constelaciones y arcos animados entre hubs.
   La rotación y el encuadre se dirigen con el scroll de la
   página (suavizado con lerp).

   Uso: <canvas id="globe-canvas" aria-hidden="true"></canvas>
        <script type="module" src="assets/js/scene/globe-scene.js"></script>

   Requisitos cubiertos:
   - prefers-reduced-motion: escena estática (sin deriva, sin pulsos)
   - Sin WebGL: se oculta el canvas y queda el fondo CSS
   - DPR limitado a 2, pausa con pestaña oculta, resize fluido
   ========================================================= */

import * as THREE from "../vendor/three.module.min.js";

/* ---------- Configuración ---------- */

const CONFIG = {
  radius: 1,
  cameraZ: 3.1,
  colors: {
    dotDim: 0x33549e,     // punto de tierra en zona de sombra
    dotLit: 0xc4dbff,     // punto de tierra iluminado
    sphere: 0x050d20,     // esfera interior: océano azul profundo
    atmosphere: 0x2f62e0, // borde fresnel de la esfera
    halo: 0x2c5cff,       // resplandor exterior
    star: 0xcfe0ff,
    constellation: 0x5f7fd8,
    arc: 0x6ea2ff,
    hub: 0x9dc4ff,
    pulse: 0xeaf3ff,
  },
  // Hubs "red global": [lat, lon]
  hubs: [
    [40.42, -3.7],    // Madrid
    [51.51, -0.13],   // Londres
    [40.71, -74.01],  // Nueva York
    [19.43, -99.13],  // CDMX
    [-23.55, -46.63], // São Paulo
    [-34.61, -58.38], // Buenos Aires
    [6.52, 3.38],     // Lagos
    [25.2, 55.27],    // Dubái
    [1.35, 103.82],   // Singapur
    [35.68, 139.69],  // Tokio
    [-33.87, 151.21], // Sídney
  ],
  maxArcs: 4,
  starCount: 1100,
  constellationCount: 9,
};

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

/* ---------- Utilidades ---------- */

function latLonToVec3(lat, lon, r) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- Globo: puntos de tierra ---------- */

function createLandDots(dots) {
  const count = dots.length;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const v = latLonToVec3(dots[i][0], dots[i][1], CONFIG.radius * 1.002);
    positions.set([v.x, v.y, v.z], i * 3);
    sizes[i] = 0.85 + Math.random() * 0.5;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      // Dirección de luz en espacio de cámara: la cara visible siempre
      // queda iluminada aunque el globo rote (estética del prototipo)
      uLightDir: { value: new THREE.Vector3(0.42, 0.35, 0.84).normalize() },
      uDim: { value: new THREE.Color(CONFIG.colors.dotDim) },
      uLit: { value: new THREE.Color(CONFIG.colors.dotLit) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec3 uLightDir;
      varying float vLight;
      varying float vTwinkle;

      void main() {
        // La normal del punto es su propia dirección sobre la esfera,
        // llevada a espacio de vista para iluminar siempre la cara visible
        vec3 viewNormal = normalize(normalMatrix * normalize(position));
        vLight = clamp(dot(viewNormal, uLightDir), 0.0, 1.0);
        vTwinkle = 0.85 + 0.15 * sin(uTime * 0.8 + aPhase);

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (4.6 / -mvPosition.z) * 2.05;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDim;
      uniform vec3 uLit;
      varying float vLight;
      varying float vTwinkle;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        float alpha = smoothstep(0.5, 0.28, d);
        if (alpha < 0.01) discard;

        vec3 color = mix(uDim, uLit, pow(vLight, 1.4));
        float intensity = (0.35 + 0.75 * vLight) * vTwinkle;
        gl_FragColor = vec4(color * (0.9 + 0.6 * vLight), alpha * intensity);
      }
    `,
  });

  return new THREE.Points(geometry, material);
}

/* ---------- Globo: esfera interior con borde atmosférico ---------- */

function createInnerSphere() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(CONFIG.colors.sphere) },
      uRim: { value: new THREE.Color(CONFIG.colors.atmosphere) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase;
      uniform vec3 uRim;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - clamp(dot(vNormal, vViewDir), 0.0, 1.0), 2.2);
        vec3 color = uBase + uRim * fresnel * 1.05;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(CONFIG.radius * 0.994, 64, 64), material);
}

/* ---------- Globo: halo exterior (atmósfera) ---------- */

function createHalo() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(CONFIG.colors.halo) } },
    vertexShader: /* glsl */ `
      varying float vIntensity;
      void main() {
        vec3 n = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vIntensity = pow(0.72 + dot(n, normalize(-mvPosition.xyz)), 3.5);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vIntensity;
      void main() {
        gl_FragColor = vec4(uColor, clamp(vIntensity, 0.0, 1.0) * 0.55);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(CONFIG.radius * 1.22, 48, 48), material);
}

/* ---------- Anillo orbital decorativo (como el trazo del prototipo) ---------- */

function createOrbitRing(tiltX, tiltZ, scale) {
  const points = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * scale, 0, Math.sin(a) * scale * 0.62));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: CONFIG.colors.arc,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Line(geometry, material);
  ring.rotation.set(tiltX, 0, tiltZ);
  return ring;
}

/* ---------- Hubs: marcadores pulsantes ---------- */

function createHubs() {
  const group = new THREE.Group();
  const hubTexture = makeGlowTexture();
  const vectors = CONFIG.hubs.map(([lat, lon]) =>
    latLonToVec3(lat, lon, CONFIG.radius * 1.008)
  );

  vectors.forEach((v) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: hubTexture,
        color: CONFIG.colors.hub,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.position.copy(v);
    sprite.scale.setScalar(0.052);
    sprite.userData.baseScale = 0.052;
    sprite.userData.phase = Math.random() * Math.PI * 2;
    group.add(sprite);
  });

  return { group, vectors };
}

function makeGlowTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(220,235,255,0.85)");
  g.addColorStop(0.6, "rgba(140,180,255,0.25)");
  g.addColorStop(1, "rgba(120,160,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/* ---------- Arcos animados entre hubs ---------- */

const ARC_SEGMENTS = 72;

class Arc {
  constructor(parent, pulseTexture) {
    this.parent = parent;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array((ARC_SEGMENTS + 1) * 3), 3)
    );
    this.line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({
        color: 0x8ab4ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    // Las posiciones se rellenan en start(): sin esto, Three.js cachea una
    // bounding sphere vacía y puede descartar la línea por frustum culling
    this.line.frustumCulled = false;
    this.pulse = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pulseTexture,
        color: CONFIG.colors.pulse,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.pulse.scale.setScalar(0.05);
    parent.add(this.line);
    parent.add(this.pulse);
    this.active = false;
  }

  start(from, to) {
    // Curva sobre el gran círculo, elevada según la distancia entre puntos
    const dist = from.distanceTo(to);
    const lift = CONFIG.radius * (1 + 0.18 + dist * 0.16);
    const mid = from.clone().add(to).multiplyScalar(0.5).normalize().multiplyScalar(lift);
    this.curve = new THREE.QuadraticBezierCurve3(from, mid, to);

    const positions = this.line.geometry.attributes.position;
    const pts = this.curve.getPoints(ARC_SEGMENTS);
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      positions.setXYZ(i, pts[i].x, pts[i].y, pts[i].z);
    }
    positions.needsUpdate = true;
    this.line.geometry.computeBoundingSphere();
    this.line.geometry.setDrawRange(0, 0);

    this.t = 0;
    this.duration = 2.6 + Math.random() * 1.4; // dibujo
    this.hold = 1.4 + Math.random() * 1.2;     // pulso viajando
    this.fade = 1.1;                           // desvanecido
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    const { t, duration, hold, fade } = this;

    if (t < duration) {
      // Fase 1: el arco se dibuja desde el origen
      const p = t / duration;
      const eased = 1 - Math.pow(1 - p, 3);
      this.line.geometry.setDrawRange(0, Math.max(2, Math.floor(eased * ARC_SEGMENTS)));
      this.line.material.opacity = 0.85 * Math.min(1, p * 4);
      const head = this.curve.getPoint(eased);
      this.pulse.position.copy(head);
      this.pulse.material.opacity = 0.9;
    } else if (t < duration + hold) {
      // Fase 2: arco completo, un pulso recorre el camino
      this.line.geometry.setDrawRange(0, ARC_SEGMENTS + 1);
      this.line.material.opacity = 0.85;
      const p = (t - duration) / hold;
      this.pulse.position.copy(this.curve.getPoint(p));
      this.pulse.material.opacity = 0.9 * (1 - Math.abs(p - 0.5) * 0.4);
    } else if (t < duration + hold + fade) {
      // Fase 3: desvanecido
      const p = (t - duration - hold) / fade;
      this.line.material.opacity = 0.85 * (1 - p);
      this.pulse.material.opacity = 0;
    } else {
      this.active = false;
      this.line.material.opacity = 0;
    }
  }
}

class ArcDirector {
  constructor(parent, hubVectors) {
    this.hubVectors = hubVectors;
    this.pulseTexture = makeGlowTexture();
    this.arcs = Array.from({ length: CONFIG.maxArcs }, () => new Arc(parent, this.pulseTexture));
    this.cooldown = 0;
  }

  update(dt) {
    this.cooldown -= dt;
    if (this.cooldown <= 0) {
      const idle = this.arcs.find((a) => !a.active);
      if (idle) {
        const i = Math.floor(Math.random() * this.hubVectors.length);
        let j = Math.floor(Math.random() * this.hubVectors.length);
        if (j === i) j = (j + 1) % this.hubVectors.length;
        idle.start(this.hubVectors[i].clone(), this.hubVectors[j].clone());
      }
      this.cooldown = 0.55 + Math.random() * 0.9;
    }
    this.arcs.forEach((a) => a.update(dt));
  }

  /* Modo estático para reduced-motion: arcos fijos ya dibujados */
  freezeStatic() {
    this.arcs.forEach((arc, k) => {
      const i = (k * 3) % this.hubVectors.length;
      const j = (k * 3 + 5) % this.hubVectors.length;
      arc.start(this.hubVectors[i].clone(), this.hubVectors[j].clone());
      arc.line.geometry.setDrawRange(0, ARC_SEGMENTS + 1);
      arc.line.material.opacity = 0.4;
      arc.pulse.material.opacity = 0;
      arc.active = false;
    });
  }
}

/* ---------- Red neuronal (soluciones.html) ----------
   Grafo de nodos conectados con pulsos de luz viajando por
   las aristas: misma familia visual que el globo (puntos,
   líneas y glow azules) y mismo comportamiento de scroll. */

function createNetwork() {
  const group = new THREE.Group();
  const glowTexture = makeGlowTexture();

  // Nodos: nube esférica irregular
  const NODE_COUNT = 56;
  const nodes = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < NODE_COUNT; i++) {
    v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
      .normalize()
      .multiplyScalar(0.5 + Math.random() * 0.62);
    nodes.push(v.clone());
  }

  const nodeSprites = nodes.map((p, i) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: i % 5 === 0 ? CONFIG.colors.pulse : CONFIG.colors.hub,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.position.copy(p);
    sprite.userData.baseScale = i % 5 === 0 ? 0.075 : 0.038 + Math.random() * 0.022;
    sprite.userData.phase = Math.random() * Math.PI * 2;
    sprite.scale.setScalar(sprite.userData.baseScale);
    group.add(sprite);
    return sprite;
  });

  // Aristas: cada nodo se conecta con sus 2 vecinos más cercanos
  const edgeSet = new Set();
  const edges = [];
  nodes.forEach((p, i) => {
    const byDist = nodes
      .map((q, j) => ({ j, d: i === j ? Infinity : p.distanceTo(q) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    byDist.forEach(({ j }) => {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push([nodes[i], nodes[j]]);
      }
    });
  });

  const linePositions = new Float32Array(edges.length * 6);
  edges.forEach(([a, b], k) => {
    linePositions.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
  });
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
  group.add(
    new THREE.LineSegments(
      lineGeometry,
      new THREE.LineBasicMaterial({
        color: CONFIG.colors.arc,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );

  // Pulsos que recorren aristas al azar
  const pulses = Array.from({ length: 6 }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: CONFIG.colors.pulse,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.scale.setScalar(0.045);
    group.add(sprite);
    return { sprite, edge: null, t: 0, speed: 1, delay: Math.random() * 2 };
  });

  function update(dt, elapsed) {
    nodeSprites.forEach((sprite) => {
      const s = sprite.userData.baseScale * (1 + 0.25 * Math.sin(elapsed * 1.8 + sprite.userData.phase));
      sprite.scale.setScalar(s);
    });

    pulses.forEach((pulse) => {
      if (pulse.delay > 0) {
        pulse.delay -= dt;
        return;
      }
      if (!pulse.edge) {
        pulse.edge = edges[Math.floor(Math.random() * edges.length)];
        pulse.t = 0;
        pulse.speed = 0.55 + Math.random() * 0.7;
      }
      pulse.t += dt * pulse.speed;
      if (pulse.t >= 1) {
        pulse.edge = null;
        pulse.sprite.material.opacity = 0;
        pulse.delay = 0.3 + Math.random() * 1.2;
        return;
      }
      const [a, b] = pulse.edge;
      pulse.sprite.position.lerpVectors(a, b, pulse.t);
      pulse.sprite.material.opacity = 0.95 * Math.sin(pulse.t * Math.PI);
    });
  }

  return { group, update };
}

/* ---------- Señal orbital (contacto.html) ----------
   Núcleo emisor con anillos de partículas orbitando y ondas
   que se expanden: metáfora de conexión/comunicación. */

function createOrbits() {
  const group = new THREE.Group();
  const glowTexture = makeGlowTexture();

  // Núcleo brillante
  const core = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: CONFIG.colors.pulse,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  core.scale.setScalar(0.42);
  group.add(core);

  // Anillos de partículas orbitando (inclinaciones distintas)
  const rings = [
    { radius: 0.52, count: 26, tiltX: 0.5, tiltZ: 0.15, speed: 0.35 },
    { radius: 0.78, count: 38, tiltX: -0.35, tiltZ: 0.5, speed: -0.22 },
    { radius: 1.06, count: 48, tiltX: 0.25, tiltZ: -0.6, speed: 0.14 },
  ].map((cfg) => {
    const ring = new THREE.Group();
    ring.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

    // Trayectoria tenue
    const circlePts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      circlePts.push(new THREE.Vector3(Math.cos(a) * cfg.radius, 0, Math.sin(a) * cfg.radius));
    }
    ring.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(circlePts),
        new THREE.LineBasicMaterial({
          color: CONFIG.colors.arc,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );

    // Partículas del anillo (una destacada por anillo, como "satélite")
    const spinner = new THREE.Group();
    for (let i = 0; i < cfg.count; i++) {
      const a = (i / cfg.count) * Math.PI * 2;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: i === 0 ? CONFIG.colors.pulse : CONFIG.colors.hub,
          transparent: true,
          opacity: i === 0 ? 1 : 0.55 + Math.random() * 0.35,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      sprite.position.set(Math.cos(a) * cfg.radius, 0, Math.sin(a) * cfg.radius);
      sprite.scale.setScalar(i === 0 ? 0.06 : 0.02 + Math.random() * 0.018);
      spinner.add(sprite);
    }
    ring.add(spinner);
    group.add(ring);
    return { spinner, speed: cfg.speed };
  });

  // Ondas expansivas (señal emitiéndose desde el núcleo)
  const wavePts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    wavePts.push(new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.35, Math.sin(a) * 0.55));
  }
  const waves = Array.from({ length: 3 }, (_, k) => {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(wavePts),
      new THREE.LineBasicMaterial({
        color: CONFIG.colors.halo,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    group.add(line);
    return { line, t: k * 1.1 };
  });

  function update(dt, elapsed) {
    core.scale.setScalar(0.42 * (1 + 0.08 * Math.sin(elapsed * 2.4)));
    rings.forEach((ring) => {
      ring.spinner.rotation.y += ring.speed * dt;
    });
    waves.forEach((wave) => {
      wave.t += dt;
      const cycle = 3.2;
      const p = (wave.t % cycle) / cycle;
      const scale = 0.15 + p * 1.5;
      wave.line.scale.setScalar(scale);
      wave.line.material.opacity = 0.45 * (1 - p);
    });
  }

  return { group, update };
}

/* ---------- Cerebro digital (index.html) ----------
   Dos hemisferios de puntos con corteza arrugada, sinapsis
   parpadeando y pulsos recorriendo las conexiones: un cerebro
   de IA de la misma familia visual que el globo. */

function createBrain() {
  const group = new THREE.Group();
  const glowTexture = makeGlowTexture();

  // Ruido suave y determinista para las circunvoluciones
  function wrinkle(d) {
    return (
      0.055 * Math.sin(d.x * 7.3 + 1.7) * Math.sin(d.y * 5.9 - 0.6) +
      0.045 * Math.sin(d.y * 9.1 + 3.1) * Math.sin(d.z * 6.7 + 0.9) +
      0.035 * Math.sin(d.z * 11.3 - 1.2) * Math.sin(d.x * 8.9 + 2.2)
    );
  }

  // Puntos sobre un elipsoide "cerebral" (espiral de Fibonacci)
  const COUNT = 620;
  const RX = 0.92, RY = 0.74, RZ = 1.12; // ancho, alto, largo
  const brainPoints = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < COUNT; i++) {
    const y = 1 - (i / (COUNT - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const theta = golden * i;
    const d = new THREE.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad);

    if (d.y < -0.72) continue; // base plana (tronco)

    const r = 1 + wrinkle(d);
    const p = new THREE.Vector3(d.x * RX * r, d.y * RY * r, d.z * RZ * r);

    // Fisura longitudinal: separa los dos hemisferios
    const gap = Math.max(0, 0.1 - Math.abs(p.x)) * 3;
    p.x += Math.sign(p.x || 1) * 0.06;
    p.y -= gap * 0.05;

    brainPoints.push(p);
  }

  // Nube de puntos con brillo sináptico (parpadeo por punto)
  const positions = new Float32Array(brainPoints.length * 3);
  const sizes = new Float32Array(brainPoints.length);
  const phases = new Float32Array(brainPoints.length);
  brainPoints.forEach((p, i) => {
    positions.set([p.x, p.y, p.z], i * 3);
    sizes[i] = 0.8 + Math.random() * 0.9;
    phases[i] = Math.random() * Math.PI * 2;
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const pointsMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uDim: { value: new THREE.Color(CONFIG.colors.dotDim) },
      uLit: { value: new THREE.Color(CONFIG.colors.dotLit) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vFire;
      void main() {
        // "Sinapsis": cada punto respira con fase propia
        vFire = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.6 + aPhase), 2.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (4.6 / -mvPosition.z) * 2.2;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDim;
      uniform vec3 uLit;
      varying float vFire;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float alpha = smoothstep(0.5, 0.24, length(uv));
        if (alpha < 0.01) discard;
        vec3 color = mix(uDim, uLit, vFire);
        gl_FragColor = vec4(color, alpha * (0.4 + 0.6 * vFire));
      }
    `,
  });
  group.add(new THREE.Points(geometry, pointsMaterial));

  // Corteza: conexiones entre puntos vecinos (submuestreo)
  const subset = brainPoints.filter((_, i) => i % 3 === 0);
  const edges = [];
  const edgeSet = new Set();
  subset.forEach((p, i) => {
    const near = subset
      .map((q, j) => ({ j, d: i === j ? Infinity : p.distanceTo(q) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    near.forEach(({ j, d }) => {
      if (d > 0.42) return; // no cruzar la fisura entre hemisferios
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push([subset[i], subset[j]]);
      }
    });
  });

  const linePositions = new Float32Array(edges.length * 6);
  edges.forEach(([a, b], k) => {
    linePositions.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
  });
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
  group.add(
    new THREE.LineSegments(
      lineGeometry,
      new THREE.LineBasicMaterial({
        color: CONFIG.colors.arc,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );

  // Núcleo interior: resplandor tenue "pensando"
  const core = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: CONFIG.colors.halo,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  core.scale.setScalar(1.15);
  group.add(core);

  // Pulsos sinápticos viajando por la corteza
  const pulses = Array.from({ length: 7 }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: CONFIG.colors.pulse,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.scale.setScalar(0.05);
    group.add(sprite);
    return { sprite, edge: null, t: 0, speed: 1, delay: Math.random() * 1.5 };
  });

  function update(dt, elapsed) {
    pointsMaterial.uniforms.uTime.value = elapsed;
    core.material.opacity = 0.32 + 0.1 * Math.sin(elapsed * 1.3);

    pulses.forEach((pulse) => {
      if (pulse.delay > 0) {
        pulse.delay -= dt;
        return;
      }
      if (!pulse.edge) {
        pulse.edge = edges[Math.floor(Math.random() * edges.length)];
        pulse.t = 0;
        pulse.speed = 1.2 + Math.random() * 1.4;
      }
      pulse.t += dt * pulse.speed;
      if (pulse.t >= 1) {
        pulse.edge = null;
        pulse.sprite.material.opacity = 0;
        pulse.delay = 0.2 + Math.random() * 0.9;
        return;
      }
      const [a, b] = pulse.edge;
      pulse.sprite.position.lerpVectors(a, b, pulse.t);
      pulse.sprite.material.opacity = 0.9 * Math.sin(pulse.t * Math.PI);
    });
  }

  return { group, update };
}

/* ---------- Campo de estrellas + constelaciones ---------- */

function createStarfield() {
  const group = new THREE.Group();

  const positions = new Float32Array(CONFIG.starCount * 3);
  const sizes = new Float32Array(CONFIG.starCount);
  const phases = new Float32Array(CONFIG.starCount);
  const v = new THREE.Vector3();

  for (let i = 0; i < CONFIG.starCount; i++) {
    // Distribución uniforme en cáscara esférica lejana
    v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
      .normalize()
      .multiplyScalar(9 + Math.random() * 14);
    positions.set([v.x, v.y, v.z], i * 3);
    sizes[i] = 0.5 + Math.random() * 1.7;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uColor: { value: new THREE.Color(CONFIG.colors.star) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vAlpha = 0.45 + 0.55 * sin(uTime * 0.6 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (26.0 / -mvPosition.z) * 2.0;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = smoothstep(0.5, 0.12, d);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha * vAlpha * 0.85);
      }
    `,
  });

  group.add(new THREE.Points(geometry, material));

  // Constelaciones: pequeños grupos de estrellas unidas por líneas tenues
  const linePositions = [];
  for (let c = 0; c < CONFIG.constellationCount; c++) {
    const center = new THREE.Vector3(
      Math.random() * 2 - 1,
      Math.random() * 1.6 - 0.8,
      Math.random() * 2 - 1
    )
      .normalize()
      .multiplyScalar(10 + Math.random() * 8);

    const starCount = 4 + Math.floor(Math.random() * 4);
    let prev = null;
    for (let s = 0; s < starCount; s++) {
      const p = center
        .clone()
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 3.4,
            (Math.random() - 0.5) * 2.6,
            (Math.random() - 0.5) * 3.4
          )
        );
      if (prev) linePositions.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
    }
  }

  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(linePositions), 3)
  );
  const constellationLines = new THREE.LineSegments(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color: CONFIG.colors.constellation,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(constellationLines);

  return { group, material };
}

/* ---------- Escena principal ---------- */

async function initGlobeScene(canvas) {
  // Modos por página, misma familia visual y mismo scroll:
  // "globe" (nosotros), "network" (soluciones), "orbits" (contacto),
  // "brain" (inicio), "stars" (solo constelaciones de fondo)
  const MODES = ["globe", "stars", "network", "orbits", "brain"];
  const mode = MODES.includes(canvas.dataset.scene) ? canvas.dataset.scene : "globe";

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch (err) {
    canvas.classList.add("is-hidden");
    document.documentElement.classList.add("no-webgl");
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.z = CONFIG.cameraZ;

  // Grupo del globo: rota con el scroll y se recoloca según el viewport
  const globe = new THREE.Group();
  let landDots = null;
  let hubGroup = null;
  let arcDirector = null;
  let elementUpdate = null; // animación propia del elemento (network/orbits)

  if (mode === "network") {
    const network = createNetwork();
    globe.add(network.group);
    elementUpdate = network.update;
    scene.add(globe);
  } else if (mode === "brain") {
    const brain = createBrain();
    globe.add(brain.group);
    elementUpdate = brain.update;
    scene.add(globe);
  } else if (mode === "orbits") {
    const orbits = createOrbits();
    globe.add(orbits.group);
    elementUpdate = orbits.update;
    scene.add(globe);
  } else if (mode === "globe") {
    const dots = await fetch(canvas.dataset.dots || "assets/data/globe-dots.json").then(
      (r) => r.json()
    );
    landDots = createLandDots(dots);
    globe.add(createInnerSphere());
    globe.add(landDots);
    globe.add(createHalo());
    globe.add(createOrbitRing(Math.PI / 2.4, 0.4, 1.55));
    globe.add(createOrbitRing(Math.PI / 1.9, -0.55, 1.78));

    const hubs = createHubs();
    hubGroup = hubs.group;
    globe.add(hubGroup);
    arcDirector = new ArcDirector(globe, hubs.vectors);
    scene.add(globe);
  }

  const starfield = createStarfield();
  scene.add(starfield.group);

  // Rotación inicial: Atlántico/Europa de cara, como en el prototipo
  globe.rotation.y = -0.9;
  globe.rotation.x = 0.22;

  /* --- Estado dirigido por scroll y puntero --- */
  const state = {
    scroll: 0,        // progreso 0..1 suavizado
    scrollTarget: 0,
    pointerX: 0,
    pointerY: 0,
    pointerTargetX: 0,
    pointerTargetY: 0,
  };

  function readScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    state.scrollTarget = max > 0 ? window.scrollY / max : 0;
  }
  window.addEventListener("scroll", readScroll, { passive: true });
  readScroll();

  if (!prefersReducedMotion) {
    window.addEventListener(
      "pointermove",
      (e) => {
        state.pointerTargetX = (e.clientX / window.innerWidth) * 2 - 1;
        state.pointerTargetY = (e.clientY / window.innerHeight) * 2 - 1;
      },
      { passive: true }
    );

    // Móvil: parallax con el giroscopio (equivalente táctil del puntero).
    // En iOS 13+ requiere permiso explícito y simplemente no emite eventos
    // si no se concede; en Android funciona directamente.
    window.addEventListener(
      "deviceorientation",
      (e) => {
        if (e.gamma == null || e.beta == null) return;
        state.pointerTargetX = Math.max(-1, Math.min(1, e.gamma / 30));
        state.pointerTargetY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
      },
      { passive: true }
    );
  }

  /* --- Layout responsive del globo --- */
  const layout = { x: 0, y: 0, scale: 1 };

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    if (landDots) landDots.material.uniforms.uPixelRatio.value = dpr;
    starfield.material.uniforms.uPixelRatio.value = dpr;

    if (camera.aspect > 1.05) {
      layout.x = 0.98; layout.y = 0.05; layout.scale = 1;      // escritorio: elemento a la derecha
      layout.mobile = false;
    } else if (camera.aspect > 0.75) {
      layout.x = 0.45; layout.y = 0.35; layout.scale = 0.85;   // tablet
      layout.mobile = false;
    } else {
      // Móvil: mismo protagonismo que en escritorio — arriba, con la
      // silueta completa visible, y desciende al centro al hacer scroll
      layout.x = 0; layout.y = 0.66; layout.scale = 0.72;
      layout.mobile = true;
    }
  }
  window.addEventListener("resize", resize);
  resize();

  if (prefersReducedMotion && arcDirector) arcDirector.freezeStatic();

  /* --- Bucle de render --- */
  const clock = new THREE.Clock();
  let running = true;

  document.addEventListener("visibilitychange", () => {
    running = !document.hidden;
    if (running) {
      clock.getDelta(); // descarta el tiempo en segundo plano
      tick();
    }
  });

  function tick() {
    if (!running) return;
    requestAnimationFrame(tick);

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    // Suavizado de scroll y puntero
    state.scroll = lerp(state.scroll, state.scrollTarget, 0.06);
    state.pointerX = lerp(state.pointerX, state.pointerTargetX, 0.04);
    state.pointerY = lerp(state.pointerY, state.pointerTargetY, 0.04);

    // Rotación: deriva lenta constante + arrastre del scroll
    const drift = prefersReducedMotion ? 0 : elapsed * 0.03;
    globe.rotation.y = -0.9 + drift + state.scroll * 3.4;
    globe.rotation.x = 0.22 + state.scroll * 0.12;

    // Encuadre: en escritorio el elemento viaja de derecha a centro-izquierda
    // al bajar; en móvil desciende desde arriba hacia el centro (mismo
    // dinamismo, adaptado al eje disponible)
    const travel = Math.min(state.scroll * 1.6, 1);
    globe.position.x = lerp(layout.x, -layout.x * 0.35, travel);
    const yBase = layout.mobile ? lerp(layout.y, -0.18, travel) : layout.y;
    globe.position.y = yBase + Math.sin(elapsed * 0.4) * (prefersReducedMotion ? 0 : 0.02);
    const scale = layout.scale * lerp(1, 1.12, travel);
    globe.scale.setScalar(scale);

    // Parallax: estrellas giran más despacio (profundidad) + puntero
    starfield.group.rotation.y = drift * 0.4 + state.scroll * 1.1 + state.pointerX * 0.03;
    starfield.group.rotation.x = state.scroll * 0.18 + state.pointerY * 0.02;

    // Inclinación axial (realismo) + tilt sutil hacia el puntero
    globe.rotation.z = -0.09 + state.pointerX * -0.04;

    // Uniforms de tiempo y pulso de hubs
    if (landDots) landDots.material.uniforms.uTime.value = elapsed;
    starfield.material.uniforms.uTime.value = elapsed;

    if (!prefersReducedMotion && hubGroup) {
      hubGroup.children.forEach((sprite) => {
        const s =
          sprite.userData.baseScale * (1 + 0.3 * Math.sin(elapsed * 2.1 + sprite.userData.phase));
        sprite.scale.setScalar(s);
      });
      arcDirector.update(dt);
    }

    if (!prefersReducedMotion && elementUpdate) elementUpdate(dt, elapsed);

    renderer.render(scene, camera);
  }

  tick();

  // Referencia interna para depuración desde consola (no documentada)
  window.__crecentiaScene = {
    globe,
    arcDirector,
    state,
    // Avanza la simulación manualmente (útil con la pestaña en segundo plano,
    // donde requestAnimationFrame está pausado)
    step(dt = 1 / 60) {
      if (arcDirector) arcDirector.update(dt);
      renderer.render(scene, camera);
    },
  };
}

/* ---------- Arranque ---------- */

const canvas =
  document.getElementById("globe-canvas") || document.querySelector("canvas[data-scene]");
if (canvas) {
  initGlobeScene(canvas).catch(() => {
    canvas.classList.add("is-hidden");
    document.documentElement.classList.add("no-webgl");
  });
}
