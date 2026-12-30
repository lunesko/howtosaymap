(() => {
  "use strict";

  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (edge0, edge1, x) => {
    const t = clamp((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  };

  /* -------------------------------------------------------------
     1. Scroll-driven 5-scene cinematic choreography with inertia
     ------------------------------------------------------------- */
  const storyTrack = document.getElementById("story");
  const header = document.getElementById("site-header");
  const rail = document.getElementById("chapter-rail");
  const railDots = Array.from(document.querySelectorAll(".rail-dot"));
  const globeViewport = document.getElementById("globe-viewport");
  const lightSweep = document.getElementById("light-sweep");

  const frames = [
    document.getElementById("frame1"),
    document.getElementById("frame2"),
    document.getElementById("frame3"),
    document.getElementById("frame4"),
    document.getElementById("frame5")
  ];

  const scenes = [
    document.getElementById("scene-1"),
    document.getElementById("scene-2"),
    document.getElementById("scene-3"),
    document.getElementById("scene-4"),
    document.getElementById("scene-5")
  ];

  const waveNyPath = document.getElementById("wave-ny");
  const waveLdnPath = document.getElementById("wave-ldn");

  const fxCanvas = document.getElementById("fx-canvas");
  const fxCtx = fxCanvas.getContext("2d");

  let targetProgress = 0;
  let currentProgress = 0;
  let time = 0;
  let isMobile = window.innerWidth <= 768;

  // Ambient dust particles in studio air
  const particles = Array.from({ length: 46 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.6 + Math.random() * 1.4,
    vx: (Math.random() - 0.5) * 0.008,
    vy: -0.004 - Math.random() * 0.008,
    alpha: 0.08 + Math.random() * 0.24,
    warm: Math.random() > 0.35
  }));

  function resizeFxCanvas() {
    isMobile = window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    fxCanvas.width = Math.floor(w * dpr);
    fxCanvas.height = Math.floor(h * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeFxCanvas();
  window.addEventListener("resize", resizeFxCanvas);

  function computeTargetProgress() {
    const rect = storyTrack.getBoundingClientRect();
    const totalScroll = Math.max(1, storyTrack.offsetHeight - window.innerHeight);
    targetProgress = clamp(-rect.top / totalScroll, 0, 1);

    header.classList.toggle("scrolled", window.scrollY > 40);
    const pastStory = rect.bottom < window.innerHeight * 0.45;
    rail.classList.toggle("hidden", pastStory);
  }

  window.addEventListener("scroll", computeTargetProgress, { passive: true });
  computeTargetProgress();

  // Click chapter rail dot -> smooth jump to scene calm pause
  const sceneCenters = [0.06, 0.27, 0.49, 0.71, 0.92];
  railDots.forEach((dot, idx) => {
    dot.addEventListener("click", () => {
      const totalScroll = storyTrack.offsetHeight - window.innerHeight;
      const y = storyTrack.offsetTop + totalScroll * sceneCenters[idx];
      window.scrollTo({ top: y, behavior: "smooth" });
    });
  });

  // Scene 2 quick button
  const scene2Btn = document.getElementById("scene2-try-btn");
  if (scene2Btn) {
    scene2Btn.addEventListener("click", () => {
      selectPhrase("Доброго ранку");
      document.getElementById("demo").scrollIntoView({ behavior: "smooth" });
    });
  }

  // Exact normalized beacon coordinates on 16:9 globe frames
  const BEACON_NY = { x: 0.4055, y: 0.3228 };
  const BEACON_LDN = { x: 0.5751, y: 0.2659 };

  // Helper to convert globe-local normalized coords to viewport pixels
  function globeToScreen(nx, ny) {
    const rect = globeViewport.getBoundingClientRect();
    return {
      x: rect.left + rect.width * nx,
      y: rect.top + rect.height * ny,
      scale: rect.width / 1344
    };
  }

  // Render live SVG waveform paths for Scene 3 (distinct rhythms!)
  function updateMiniWaves(t) {
    const buildPath = (freq, amp, speed, envelopePow) => {
      let d = "";
      for (let x = 0; x <= 180; x += 3) {
        const u = x / 180;
        const env = Math.pow(Math.sin(u * Math.PI), envelopePow);
        const y = 14 + Math.sin(u * Math.PI * freq - t * speed) * amp * env;
        d += (x === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(2) + " ";
      }
      return d;
    };
    // New York: wider, slower, softer rhythm
    waveNyPath.setAttribute("d", buildPath(5.5, 9.5, 2.8, 1.0));
    // London: crisper, tighter, slightly faster rhythm
    waveLdnPath.setAttribute("d", buildPath(11.5, 8.5, 4.6, 1.35));
  }

  // Window bell curve for each scene (opening -> peak pause -> gentle fade)
  function sceneOpacity(p, start, fadeInEnd, fadeOutStart, end) {
    const up = smoothstep(start, fadeInEnd, p);
    const down = 1 - smoothstep(fadeOutStart, end, p);
    return up * down;
  }

  function renderFrame() {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const easeFactor = reducedMotion ? 1 : 0.1;
    currentProgress = lerp(currentProgress, targetProgress, easeFactor);
    const p = currentProgress;
    time += reducedMotion ? 0 : 0.016;

    // Image crossfade opacities (pixel-aligned seamless transitions)
    const f1Op = 1 - smoothstep(0.14, 0.23, p);
    const f2Op = sceneOpacity(p, 0.14, 0.23, 0.36, 0.45);
    const f3Op = sceneOpacity(p, 0.36, 0.45, 0.58, 0.67);
    const f4Op = sceneOpacity(p, 0.58, 0.67, 0.80, 0.88);
    const f5Op = smoothstep(0.80, 0.88, p);

    frames[0].style.opacity = f1Op.toFixed(3);
    frames[1].style.opacity = f2Op.toFixed(3);
    frames[2].style.opacity = f3Op.toFixed(3);
    frames[3].style.opacity = f4Op.toFixed(3);
    frames[4].style.opacity = f5Op.toFixed(3);

    // Subtle cinematic camera zoom & vertical parallax (gentle on mobile too)
    let scale = 1.0;
    let ty = 0;
    if (p < 0.2) {
      scale = lerp(0.96, 1.02, p / 0.2);
      ty = lerp(8, 0, p / 0.2);
    } else if (p < 0.4) {
      scale = lerp(1.02, 1.12, (p - 0.2) / 0.2);
      ty = lerp(0, -10, (p - 0.2) / 0.2);
    } else if (p < 0.62) {
      scale = lerp(1.12, isMobile ? 1.14 : 1.24, smoothstep(0.4, 0.52, p));
      ty = lerp(-10, isMobile ? -12 : 18, smoothstep(0.4, 0.52, p));
    } else if (p < 0.82) {
      scale = lerp(isMobile ? 1.14 : 1.24, isMobile ? 0.88 : 1.02, smoothstep(0.60, 0.70, p));
      ty = lerp(isMobile ? -12 : 18, isMobile ? 38 : 0, smoothstep(0.60, 0.70, p));
    } else {
      scale = lerp(isMobile ? 0.94 : 1.02, 1.06, smoothstep(0.82, 0.98, p));
      ty = lerp(isMobile ? -10 : 0, -6, smoothstep(0.82, 0.98, p));
    }

    const baseTranslate = isMobile ? "translate(-50%, -50%)" : "translate(-50%, -50%)";
    globeViewport.style.transform = `${baseTranslate} translate3d(0, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;

    // Light sweep: glides gently across horizon in Scene 1, and diagonally in Scene 5
    const s1Sweep = sceneOpacity(p, 0.0, 0.03, 0.14, 0.19);
    const s5Sweep = sceneOpacity(p, 0.82, 0.88, 0.95, 1.0);
    const sweepCycle = (Math.sin(time * 0.45) * 0.5 + 0.5);
    const sweepX = s1Sweep > s5Sweep
      ? lerp(-36, 36, sweepCycle)
      : lerp(-42, 42, clamp((p - 0.80) / 0.2));
    lightSweep.style.opacity = Math.max(s1Sweep * 0.65, s5Sweep * 0.9).toFixed(3);
    lightSweep.style.transform = `translate3d(${sweepX.toFixed(1)}%, 0, 0)`;

    // Scene text overlays with crisp calm pause windows
    const ops = [
      1 - smoothstep(0.11, 0.18, p),
      sceneOpacity(p, 0.18, 0.24, 0.34, 0.40),
      sceneOpacity(p, 0.40, 0.46, 0.56, 0.62),
      sceneOpacity(p, 0.62, 0.68, 0.78, 0.84),
      smoothstep(0.84, 0.90, p)
    ];

    let activeIdx = 0;
    let maxOp = -1;
    scenes.forEach((el, idx) => {
      const o = ops[idx];
      el.style.opacity = o.toFixed(3);
      const drift = (1 - o) * 18;
      el.style.transform = `translate3d(0, ${drift.toFixed(1)}px, 0)`;
      el.classList.toggle("interactive", o > 0.35);
      if (o > maxOp) {
        maxOp = o;
        activeIdx = idx;
      }
    });

    railDots.forEach((d, i) => d.classList.toggle("active", i === activeIdx));

    // Update live mini waveforms in Scene 3
    if (ops[2] > 0.02) {
      updateMiniWaves(time);
    }

    // Canvas FX: subtle studio dust particles + live pulsing soundwaves
    const w = window.innerWidth;
    const h = window.innerHeight;
    fxCtx.clearRect(0, 0, w, h);

    // Particles
    particles.forEach((pt) => {
      pt.x += pt.vx * 0.12;
      pt.y += pt.vy * 0.12;
      if (pt.y < -0.02) pt.y = 1.02;
      if (pt.x < -0.02) pt.x = 1.02;
      if (pt.x > 1.02) pt.x = -0.02;
      const px = pt.x * w;
      const py = pt.y * h;
      fxCtx.fillStyle = pt.warm
        ? `rgba(244, 204, 127, ${(pt.alpha * 0.55).toFixed(3)})`
        : `rgba(235, 240, 248, ${(pt.alpha * 0.35).toFixed(3)})`;
      fxCtx.beginPath();
      fxCtx.arc(px, py, pt.r, 0, Math.PI * 2);
      fxCtx.fill();
    });

    // Scene 1 subtle awakening sparks on Atlantic cities
    if (f1Op > 0.1) {
      const ny = globeToScreen(BEACON_NY.x, BEACON_NY.y);
      const ldn = globeToScreen(BEACON_LDN.x, BEACON_LDN.y);
      const pulse = 0.45 + 0.55 * Math.sin(time * 2.1);
      [ny, ldn].forEach((pt, idx) => {
        const a = f1Op * (0.28 + 0.42 * (idx === 0 ? pulse : 1 - pulse));
        const g = fxCtx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 16 * pt.scale);
        g.addColorStop(0, `rgba(255, 232, 175, ${a.toFixed(3)})`);
        g.addColorStop(1, "rgba(226, 168, 75, 0)");
        fxCtx.fillStyle = g;
        fxCtx.beginPath();
        fxCtx.arc(pt.x, pt.y, 16 * pt.scale, 0, Math.PI * 2);
        fxCtx.fill();
      });
    }

    // Scene 3 live pulsing concentric soundwaves from London & New York (different rhythms!)
    if (f3Op > 0.05) {
      const ny = globeToScreen(BEACON_NY.x, BEACON_NY.y);
      const ldn = globeToScreen(BEACON_LDN.x, BEACON_LDN.y);

      // New York: wider, slower expanding amber rings
      for (let i = 0; i < 4; i++) {
        const phase = (time * 0.42 + i / 4) % 1;
        const radius = (14 + phase * 110) * ny.scale;
        const alpha = f3Op * (1 - phase) * 0.62;
        fxCtx.strokeStyle = `rgba(244, 204, 127, ${alpha.toFixed(3)})`;
        fxCtx.lineWidth = 1.6;
        fxCtx.beginPath();
        fxCtx.arc(ny.x, ny.y, radius, 0, Math.PI * 2);
        fxCtx.stroke();
      }

      // London: tighter, crisper, faster expanding rings
      for (let i = 0; i < 5; i++) {
        const phase = (time * 0.68 + i / 5) % 1;
        const radius = (10 + phase * 82) * ldn.scale;
        const alpha = f3Op * (1 - phase) * 0.72;
        fxCtx.strokeStyle = `rgba(255, 224, 150, ${alpha.toFixed(3)})`;
        fxCtx.lineWidth = 1.1;
        fxCtx.beginPath();
        fxCtx.arc(ldn.x, ldn.y, radius, 0, Math.PI * 2);
        fxCtx.stroke();
      }
    }

    requestAnimationFrame(renderFrame);
  }
  requestAnimationFrame(renderFrame);

  /* -------------------------------------------------------------
     2. Interactive Single-Screen Demo (Offline Map + Web Audio/Speech)
     ------------------------------------------------------------- */
  const cities = [
    {
      id: "london",
      name: "Лондон",
      country: "Велика Британія",
      dialect: "Англійська · британська вимова",
      lang: "en-GB",
      x: 50.0, y: 24.5,
      rate: 0.98, pitch: 1.04,
      toneHz: 392,
      phrases: {
        "Доброго ранку": { text: "Good morning", ipa: "/ɡʊd ˈmɔːnɪŋ/", note: "Чіткіший, компактний ритм без виразного «r» у кінці." },
        "Дякую": { text: "Thank you", ipa: "/ˈθæŋk juː/", note: "Стриманий тон із м’яким початком." },
        "Бувай": { text: "Cheers, bye", ipa: "/tʃɪəz baɪ/", note: "Поширений невимушений варіант прощання." }
      }
    },
    {
      id: "new-york",
      name: "Нью-Йорк",
      country: "США",
      dialect: "Англійська · американська вимова",
      lang: "en-US",
      x: 28.5, y: 31.0,
      rate: 0.9, pitch: 0.94,
      toneHz: 329.6,
      phrases: {
        "Доброго ранку": { text: "Good morning", ipa: "/ɡʊd ˈmɔːrnɪŋ/", note: "Ширша інтонація з виразним американським «r»." },
        "Дякую": { text: "Thank you", ipa: "/ˈθæŋk juː/", note: "Відкритіший голосний і плавніший спад." },
        "Бувай": { text: "See you later", ipa: "/siː juː ˈleɪtər/", note: "Дружня повсякденна форма прощання." }
      }
    },
    {
      id: "kyiv",
      name: "Київ",
      country: "Україна",
      dialect: "Українська · літературна норма",
      lang: "uk-UA",
      x: 58.6, y: 26.3,
      rate: 0.96, pitch: 1.0,
      toneHz: 349.2,
      phrases: {
        "Доброго ранку": { text: "Доброго ранку", ipa: "[ˈdɔbrɔɦɔ ˈrɑnku]", note: "Рівний мелодійний темп із м’яким фрикативним «г»." },
        "Дякую": { text: "Дякую", ipa: "[ˈdʲɑkuju]", note: "Легкий наголос на першому складі." },
        "Бувай": { text: "Бувай", ipa: "[buˈwɑj]", note: "Неформальне дружнє прощання." }
      }
    },
    {
      id: "lviv",
      name: "Львів",
      country: "Україна",
      dialect: "Українська · галицька інтонація",
      lang: "uk-UA",
      x: 56.6, y: 27.1,
      rate: 0.92, pitch: 1.06,
      toneHz: 415.3,
      phrases: {
        "Доброго ранку": { text: "Доброго ранку", ipa: "[ˈdɔbrɔɦɔ ˈrɑnku]", note: "Виразніша співуча мелодика фрази." },
        "Дякую": { text: "Дякую", ipa: "[ˈdʲɑkuju]", note: "М’який інтонаційний підйом у середині слова." },
        "Бувай": { text: "Па-па", ipa: "[pɑˈpɑ]", note: "Частий теплий побутовий варіант." }
      }
    },
    {
      id: "uzhhorod",
      name: "Ужгород",
      country: "Україна",
      dialect: "Українська · закарпатська інтонація",
      lang: "uk-UA",
      x: 56.2, y: 28.2,
      rate: 0.95, pitch: 0.98,
      toneHz: 370,
      phrases: {
        "Доброго ранку": { text: "Добрий ранок", ipa: "[ˈdɔbrej ˈrɑnɔk]", note: "У розмовній мові часто звучить скорочено й тепло." },
        "Дякую": { text: "Дякую", ipa: "[ˈdʲɑkuju]", note: "Спокійна, м’яка артикуляція." },
        "Бувай": { text: "Бувай", ipa: "[buˈwɑj]", note: "Прямий повсякденний варіант прощання." }
      }
    },
    {
      id: "paris",
      name: "Париж",
      country: "Франція",
      dialect: "Французька",
      lang: "fr-FR",
      x: 51.2, y: 26.8,
      rate: 0.96, pitch: 1.05,
      toneHz: 440,
      phrases: {
        "Доброго ранку": { text: "Bonjour", ipa: "/bɔ̃ʒuʁ/", note: "Носовий голосний і м’яке увулярне «r»." },
        "Дякую": { text: "Merci", ipa: "/mɛʁsi/", note: "Короткий чіткий ритм із наголосом на останній склад." },
        "Бувай": { text: "Au revoir", ipa: "/o ʁəvwaʁ/", note: "Зв’язне плавне звучання двох слів." }
      }
    },
    {
      id: "madrid",
      name: "Мадрид",
      country: "Іспанія",
      dialect: "Іспанська",
      lang: "es-ES",
      x: 49.0, y: 31.8,
      rate: 1.02, pitch: 1.02,
      toneHz: 392,
      phrases: {
        "Доброго ранку": { text: "Buenos días", ipa: "/ˈbwenos ˈðias/", note: "Жвавий ритм і м’яке міжзубне «d»." },
        "Дякую": { text: "Gracias", ipa: "/ˈɡɾaθjas/", note: "Характерний міжзубний звук «c» у кастильській вимові." },
        "Бувай": { text: "Adiós", ipa: "/aˈðjos/", note: "Чіткий наголос на фінальному складі." }
      }
    },
    {
      id: "berlin",
      name: "Берлін",
      country: "Німеччина",
      dialect: "Німецька",
      lang: "de-DE",
      x: 54.0, y: 24.4,
      rate: 0.94, pitch: 0.95,
      toneHz: 311.1,
      phrases: {
        "Доброго ранку": { text: "Guten Morgen", ipa: "/ˈɡuːtn̩ ˈmɔʁɡn̩/", note: "Виразний ритм і зібрані приголосні." },
        "Дякую": { text: "Danke", ipa: "/ˈdaŋkə/", note: "Коротка чітка форма подяки." },
        "Бувай": { text: "Tschüss", ipa: "/tʃʏs/", note: "Лаконічне дружнє прощання." }
      }
    },
    {
      id: "warsaw",
      name: "Варшава",
      country: "Польща",
      dialect: "Польська",
      lang: "pl-PL",
      x: 55.8, y: 24.7,
      rate: 0.97, pitch: 1.01,
      toneHz: 369.9,
      phrases: {
        "Доброго ранку": { text: "Dzień dobry", ipa: "/d͡ʑɛɲ ˈdɔbrɨ/", note: "Стабільний наголос на передостанньому складі." },
        "Дякую": { text: "Dziękuję", ipa: "/d͡ʑɛŋˈkujɛ/", note: "М’які шиплячі та легкий носовий відтінок." },
        "Бувай": { text: "Cześć", ipa: "/t͡ʂɛɕt͡ɕ/", note: "Універсальне неформальне привітання й прощання." }
      }
    },
    {
      id: "tokyo",
      name: "Токіо",
      country: "Японія",
      dialect: "Японська",
      lang: "ja-JP",
      x: 86.2, y: 33.8,
      rate: 0.96, pitch: 1.08,
      toneHz: 493.9,
      phrases: {
        "Доброго ранку": { text: "おはようございます", ipa: "/o.ha.joː ɡo.za.i.ma.sɯ/", note: "Рівномірні склади-мори та делікатна висота тону." },
        "Дякую": { text: "ありがとうございます", ipa: "/a.ɾi.ɡa.toː ɡo.za.i.ma.sɯ/", note: "Спокійна ритмічна послідовність без силового наголосу." },
        "Бувай": { text: "じゃあね", ipa: "/dʑaː ne/", note: "Невимушене дружнє прощання." }
      }
    }
  ];

  let activeCityId = "london";
  let activePhrase = "Доброго ранку";
  let isCustomPhrase = false;

  const mapFrame = document.getElementById("map-frame");
  const cityStrip = document.getElementById("city-strip");
  const customInput = document.getElementById("custom-phrase");
  const chips = Array.from(document.querySelectorAll(".chip"));

  const inspMeta = document.getElementById("insp-meta");
  const inspCity = document.getElementById("insp-city");
  const inspDialect = document.getElementById("insp-dialect");
  const inspSource = document.getElementById("insp-source");
  const inspTranslation = document.getElementById("insp-translation");
  const inspPhonetic = document.getElementById("insp-phonetic");
  const inspNote = document.getElementById("insp-note");

  const waveBarsEl = document.getElementById("demo-wave-bars");
  const playBtn = document.getElementById("play-voice-btn");
  const playBtnLabel = document.getElementById("play-btn-label");
  const audioStatus = document.getElementById("audio-status");

  // Build waveform bars
  for (let i = 0; i < 24; i++) {
    const bar = document.createElement("span");
    bar.className = "wave-bar";
    bar.style.setProperty("--amp", `${10 + ((i * 7) % 24)}px`);
    bar.style.setProperty("--dur", `${0.42 + ((i * 13) % 10) * 0.04}s`);
    bar.style.setProperty("--del", `${(i * 0.035).toFixed(3)}s`);
    waveBarsEl.appendChild(bar);
  }

  // Render map pins and quick city strip
  cities.forEach((city) => {
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "map-pin";
    pin.dataset.cityId = city.id;
    pin.style.left = `${city.x}%`;
    pin.style.top = `${city.y}%`;
    pin.setAttribute("aria-label", `${city.name}, ${city.country}`);
    pin.innerHTML = `<span class="pin-ring" aria-hidden="true"></span><span class="pin-label">${city.name}</span>`;
    pin.addEventListener("click", () => selectCity(city.id));
    mapFrame.appendChild(pin);

    const link = document.createElement("button");
    link.type = "button";
    link.className = "city-link";
    link.dataset.cityId = city.id;
    link.textContent = city.name;
    link.addEventListener("click", () => selectCity(city.id));
    cityStrip.appendChild(link);
  });

  function getActiveCity() {
    return cities.find((c) => c.id === activeCityId) || cities[0];
  }

  function updateInspector() {
    const city = getActiveCity();
    inspMeta.textContent = `${city.country} · ${city.lang}`;
    inspCity.textContent = city.name;
    inspDialect.textContent = city.dialect;
    inspSource.textContent = `Запит: «${activePhrase}»`;

    const preset = !isCustomPhrase && city.phrases[activePhrase];
    if (preset) {
      inspTranslation.textContent = preset.text;
      inspPhonetic.textContent = preset.ipa;
      inspNote.textContent = preset.note;
    } else {
      inspTranslation.textContent = activePhrase;
      inspPhonetic.textContent = "Власна фраза (локальний перегляд)";
      inspNote.textContent = `Офлайн-демо озвучить фразу з інтонаційним темпом для міста ${city.name}.`;
    }

    mapFrame.querySelectorAll(".map-pin").forEach((el) => {
      el.classList.toggle("active", el.dataset.cityId === city.id);
    });
    cityStrip.querySelectorAll(".city-link").forEach((el) => {
      el.classList.toggle("active", el.dataset.cityId === city.id);
    });
  }

  function selectCity(id) {
    activeCityId = id;
    stopAudioUI();
    updateInspector();
  }

  function selectPhrase(phrase, isCustom = false) {
    activePhrase = phrase.trim() || "Доброго ранку";
    isCustomPhrase = isCustom;
    chips.forEach((c) => {
      c.classList.toggle("active", !isCustom && c.dataset.phrase === activePhrase);
    });
    stopAudioUI();
    updateInspector();
  }

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      customInput.value = "";
      selectPhrase(chip.dataset.phrase, false);
    });
  });

  customInput.addEventListener("input", () => {
    const val = customInput.value.trim();
    if (val) {
      selectPhrase(val, true);
    } else {
      selectPhrase("Доброго ранку", false);
    }
  });

  let audioCtx = null;
  let stopTimer = null;

  function playHarmonicCue(baseHz, patternSpeed = 1) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();

      const now = audioCtx.currentTime;
      const notes = [baseHz, baseHz * 1.189, baseHz * 1.498];
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.14 * patternSpeed);
        gain.gain.setValueAtTime(0.0001, now + i * 0.14 * patternSpeed);
        gain.gain.exponentialRampToValueAtTime(0.055, now + i * 0.14 * patternSpeed + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 * patternSpeed + 0.55);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + i * 0.14 * patternSpeed);
        osc.stop(now + i * 0.14 * patternSpeed + 0.6);
      });
    } catch (_) {
      // Audio context blocked or unavailable — keep animation graceful
    }
  }

  function stopAudioUI() {
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    waveBarsEl.classList.remove("playing");
    mapFrame.querySelectorAll(".map-pin").forEach((el) => el.classList.remove("playing"));
    playBtnLabel.textContent = "Слухати";
    audioStatus.textContent = "Офлайн-відтворення готове";
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  playBtn.addEventListener("click", () => {
    const city = getActiveCity();
    const spokenText = inspTranslation.textContent.trim();

    if (waveBarsEl.classList.contains("playing")) {
      stopAudioUI();
      return;
    }

    stopAudioUI();
    waveBarsEl.classList.add("playing");
    const activePin = mapFrame.querySelector(`.map-pin[data-city-id="${city.id}"]`);
    if (activePin) activePin.classList.add("playing");
    playBtnLabel.textContent = "Зупинити";
    audioStatus.textContent = `Звучить: ${city.name}`;

    // Always give a soft acoustic chime (works offline everywhere)
    playHarmonicCue(city.toneHz, city.id === "new-york" ? 1.25 : 0.9);

    let usedSpeech = false;
    if ("speechSynthesis" in window) {
      try {
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.lang = city.lang;
        utter.rate = city.rate;
        utter.pitch = city.pitch;
        const voices = window.speechSynthesis.getVoices();
        const match = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(city.lang.slice(0, 2).toLowerCase()));
        if (match) utter.voice = match;
        utter.onend = stopAudioUI;
        utter.onerror = () => {
          stopTimer = setTimeout(stopAudioUI, 1600);
        };
        window.speechSynthesis.speak(utter);
        usedSpeech = true;
      } catch (_) {}
    }

    stopTimer = setTimeout(stopAudioUI, usedSpeech ? 2600 : 1800);
  });

  updateInspector();

  /* -------------------------------------------------------------
     3. Add Your Voice — Local Demo Form Validation & Confirmation
     ------------------------------------------------------------- */
  const form = document.getElementById("voice-form");
  const confirmBox = document.getElementById("form-confirm");
  const confirmList = document.getElementById("confirm-list");
  const audioFileInput = document.getElementById("f-audio");
  const testToneBtn = document.getElementById("test-tone-btn");
  const recordDemoBtn = document.getElementById("record-demo-btn");
  const audioSelectionLabel = document.getElementById("audio-selection-label");
  const confirmPlayBtn = document.getElementById("confirm-play-btn");
  const confirmResetBtn = document.getElementById("confirm-reset-btn");

  let selectedAudioDesc = "Не додано (зафіксовано лише текст)";
  let selectedAudioUrl = null;
  let mediaRecorder = null;
  let recordedChunks = [];

  audioFileInput.addEventListener("change", () => {
    const file = audioFileInput.files && audioFileInput.files[0];
    if (file) {
      selectedAudioUrl = URL.createObjectURL(file);
      selectedAudioDesc = `Локальний файл: ${file.name}`;
      audioSelectionLabel.textContent = selectedAudioDesc;
    }
  });

  testToneBtn.addEventListener("click", () => {
    selectedAudioUrl = null;
    selectedAudioDesc = "Вбудований тестовий звуковий сигнал";
    audioSelectionLabel.textContent = selectedAudioDesc;
    playHarmonicCue(392, 1.0);
  });

  recordDemoBtn.addEventListener("click", async () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      recordDemoBtn.textContent = "Записати з мікрофона";
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      selectedAudioDesc = "Тестовий сигнал (мікрофон недоступний у цьому режимі)";
      audioSelectionLabel.textContent = selectedAudioDesc;
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: "audio/webm" });
        selectedAudioUrl = URL.createObjectURL(blob);
        selectedAudioDesc = "Записане локальне аудіо з мікрофона";
        audioSelectionLabel.textContent = selectedAudioDesc;
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorder.start();
      recordDemoBtn.textContent = "Зупинити запис";
      audioSelectionLabel.textContent = "Йде запис… натисніть ще раз, щоб зупинити.";
    } catch (_) {
      selectedAudioDesc = "Доступ до мікрофона не надано — можна вибрати файл або тестовий сигнал.";
      audioSelectionLabel.textContent = selectedAudioDesc;
    }
  });

  function setFieldError(name, msg) {
    const field = form.querySelector(`.field[data-field="${name}"]`);
    const errEl = document.getElementById(`err-${name}`);
    if (field) field.classList.toggle("has-error", Boolean(msg));
    if (errEl) errEl.textContent = msg || "";
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const cityVal = document.getElementById("f-city").value.trim();
    const dialectVal = document.getElementById("f-dialect").value.trim();
    const phraseVal = document.getElementById("f-phrase").value.trim();
    const nameVal = document.getElementById("f-name").value.trim();

    let hasErr = false;
    if (!cityVal) {
      setFieldError("city", "Вкажіть назву міста.");
      hasErr = true;
    } else setFieldError("city", "");

    if (!dialectVal) {
      setFieldError("dialect", "Вкажіть мову або діалект.");
      hasErr = true;
    } else setFieldError("dialect", "");

    if (!phraseVal) {
      setFieldError("phrase", "Введіть слово або коротку фразу.");
      hasErr = true;
    } else setFieldError("phrase", "");

    if (hasErr) return;

    confirmList.innerHTML = "";
    const rows = [
      ["Місто", cityVal],
      ["Мова або діалект", dialectVal],
      ["Слово або фраза", phraseVal],
      ["Ім'я", nameVal || "Не вказано"],
      ["Аудіо", selectedAudioDesc]
    ];
    rows.forEach(([k, v]) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="k">${k}</span><span class="v"></span>`;
      li.querySelector(".v").textContent = v;
      confirmList.appendChild(li);
    });

    form.style.display = "none";
    confirmBox.classList.add("visible");
  });

  confirmPlayBtn.addEventListener("click", () => {
    if (selectedAudioUrl) {
      const a = new Audio(selectedAudioUrl);
      a.play().catch(() => playHarmonicCue(392, 1.0));
    } else {
      playHarmonicCue(392, 1.0);
    }
  });

  confirmResetBtn.addEventListener("click", () => {
    form.reset();
    selectedAudioUrl = null;
    selectedAudioDesc = "Не додано (зафіксовано лише текст)";
    audioSelectionLabel.textContent = "Аудіо ще не вибрано — можна просто зафіксувати вибір.";
    ["city", "dialect", "phrase"].forEach((k) => setFieldError(k, ""));
    confirmBox.classList.remove("visible");
    form.style.display = "flex";
  });
})();
