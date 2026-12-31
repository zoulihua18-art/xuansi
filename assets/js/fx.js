/* ============================================================
   悬丝 · 互动增强层 fx.js（自包含，独立于 site.js，不改其逻辑）
   a) 聚光灯追光  b) 卡片倾斜+光泽  c) 提线架光标饰件
   d) 锣鼓点击音效（默认关）  e) 章节幕布揭开  f) 筛选计数+丝线垂落
   降级：prefers-reduced-motion / ?flat=1 → 只留锣鼓开关与计数；
         触摸（hover:none 或 pointer:coarse）→ 无聚光灯/光标/倾斜。
   ============================================================ */
(function () {
  'use strict';
  if (window.__xuansiFx) return;
  window.__xuansiFx = true;

  var mq = window.matchMedia;
  var reduced = mq('(prefers-reduced-motion: reduce)').matches ||
    /[?&]flat=1/.test(location.search);
  var finePointer = mq('(hover: hover) and (pointer: fine)').matches;
  var hasGsap = typeof window.gsap !== 'undefined';
  var GOLD = '#c8a059';

  function el(tag, cls, parent) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ================= a) 聚光灯 + c) 光标饰件（共用一条 lerp 循环） ================= */
  var spot = null, cursor = null;
  var px = innerWidth / 2, py = innerHeight * 0.42;   /* 指针目标 */
  var sx = px, sy = py;                               /* 聚光灯当前位置 */
  var cx = px, cy = py;                               /* 光标饰件当前位置 */
  var lastMove = 0, pointerSeen = false, rafId = 0;

  if (!reduced && finePointer) {
    spot = el('div', 'fx-spot', document.body);
    spot.setAttribute('aria-hidden', 'true');

    cursor = el('div', 'fx-cursor', document.body);
    cursor.setAttribute('aria-hidden', 'true');
    cursor.innerHTML =
      '<span class="fx-bar"></span>' +
      '<span class="fx-strings"><i></i><i></i><i></i></span>' +
      '<span class="fx-dot"></span>';

    document.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      px = e.clientX; py = e.clientY;
      lastMove = performance.now();
      if (!pointerSeen) {
        pointerSeen = true;
        sx = cx = px; sy = cy = py;
        spot.classList.add('fx-on');
        cursor.classList.add('fx-on');
      }
      spot.classList.remove('fx-idle');
      var hot = e.target && e.target.closest &&
        e.target.closest('a,button,.chip,.pcard,.face,.it,input,select,textarea,[role="button"]');
      cursor.classList.toggle('fx-hot', !!hot);
    }, { passive: true });

    document.addEventListener('pointerdown', function () {
      if (cursor) cursor.classList.add('fx-down');
    }, { passive: true });
    document.addEventListener('pointerup', function () {
      if (cursor) cursor.classList.remove('fx-down');
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () {
      if (spot) spot.classList.remove('fx-on', 'fx-idle');
      if (cursor) cursor.classList.remove('fx-on');
      pointerSeen = false;
    });

    (function loop() {
      rafId = requestAnimationFrame(loop);
      if (document.hidden || !pointerSeen) return;
      /* 聚光灯跟得紧（追光），光标饰件拖尾慢（悬丝垂感） */
      sx += (px - sx) * 0.085;
      sy += (py - sy) * 0.085;
      cx += (px - cx) * 0.16;
      cy += (py - cy) * 0.16;
      spot.style.setProperty('--fx-x', sx.toFixed(1) + 'px');
      spot.style.setProperty('--fx-y', sy.toFixed(1) + 'px');
      /* 饰件偏移在指针右下方，不遮挡原生光标 */
      cursor.style.transform =
        'translate3d(' + (cx + 16).toFixed(1) + 'px,' + (cy + 18).toFixed(1) + 'px,0)';
      /* 静止 3 秒 → 呼吸微缩 */
      if (performance.now() - lastMove > 3000) spot.classList.add('fx-idle');
    })();
  }

  /* ================= b) 卡片 3D 倾斜 + 金色光泽 =================
     .pcard/.face/.it；已有 data-tilt 的跳过（site.js 已处理，避免双重）。
     倾斜优先走 GSAP rotationX/Y，与 .jcard 悬停的 y/rotation 在同一
     transform 缓存里合并，不互相覆盖；无 GSAP 时退回 inline transform。 */
  if (!reduced && finePointer) {
    document.querySelectorAll('.pcard,.face,.it').forEach(function (card) {
      if (card.hasAttribute('data-tilt')) return;
      card.classList.add('fx-tilt');
      var sheen = el('span', 'fx-sheen', card);
      sheen.setAttribute('aria-hidden', 'true');

      card.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dx = (e.clientX - r.left) / r.width;
        var dy = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', (dx * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (dy * 100).toFixed(1) + '%');
        card.classList.add('fx-hover');
        var ry = (dx - 0.5) * 7;    /* ±3.5°，克制 */
        var rx = (0.5 - dy) * 5.5;  /* ±2.75° */
        if (hasGsap) {
          gsap.to(card, {
            rotationY: ry, rotationX: rx, transformPerspective: 900,
            duration: 0.55, ease: 'power2.out', overwrite: 'auto'
          });
        } else {
          card.style.transform =
            'perspective(900px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
        }
      }, { passive: true });

      card.addEventListener('pointerleave', function () {
        card.classList.remove('fx-hover');
        if (hasGsap) {
          gsap.to(card, {
            rotationY: 0, rotationX: 0,
            duration: 0.9, ease: 'elastic.out(1, .5)', overwrite: 'auto'
          });
        } else {
          card.style.transform = '';
        }
      });
    });
  }

  /* ================= d) 锣鼓点击音效（WebAudio 合成，默认关） ================= */
  var AC = window.AudioContext || window.webkitAudioContext;
  var audio = null, master = null, soundOn = false;

  function ensureAudio() {
    if (!AC) return false;
    if (!audio) {
      audio = new AC();
      master = audio.createGain();
      master.gain.value = 0.5;              /* 总音量克制 */
      var comp = audio.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(audio.destination);
    }
    if (audio.state === 'suspended') audio.resume();
    return true;
  }

  /* 鼓点：正弦音高下坠 + 一点噪声皮面 */
  function drum(vol) {
    if (!audio) return;
    var t = audio.currentTime;
    var osc = audio.createOscillator(), g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(168, t);
    osc.frequency.exponentialRampToValueAtTime(64, t + 0.16);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + 0.26);

    var len = Math.floor(audio.sampleRate * 0.05);
    var buf = audio.createBuffer(1, len, audio.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = audio.createBufferSource(); src.buffer = buf;
    var lp = audio.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    var ng = audio.createGain(); ng.gain.value = vol * 0.35;
    src.connect(lp); lp.connect(ng); ng.connect(master);
    src.start(t);
  }

  /* 小锣：非谐泛音列 + 带通，金属余韵 */
  function gong(vol) {
    if (!audio) return;
    var t = audio.currentTime;
    var base = 587; /* D5 附近的小锣音高 */
    var partials = [
      [1.00, 1.00, 1.15], [1.48, 0.62, 0.95], [2.09, 0.48, 0.8],
      [2.94, 0.34, 0.62], [3.91, 0.22, 0.45], [5.43, 0.12, 0.3]
    ];
    var bp = audio.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.55;
    var out = audio.createGain(); out.gain.value = vol;
    bp.connect(out); out.connect(master);
    partials.forEach(function (p) {
      var osc = audio.createOscillator(), g = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = base * p[0] * (1 + (Math.random() - 0.5) * 0.004);
      g.gain.setValueAtTime(p[1] * 0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      osc.connect(g); g.connect(bp);
      osc.start(t); osc.stop(t + p[2] + 0.05);
    });
    /* 锣槌敲击的瞬态 */
    drum(vol * 0.35);
  }

  if (AC) {
    var btn = el('button', 'fx-sound', document.body);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', '锣鼓音效开关');
    btn.innerHTML = '<span class="fx-sound-dot"></span><span class="fx-sound-label">锣鼓 · 关</span>';
    var label = btn.querySelector('.fx-sound-label');

    btn.addEventListener('click', function () {
      soundOn = !soundOn;
      btn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
      label.textContent = soundOn ? '锣鼓 · 开' : '锣鼓 · 关';
      if (soundOn && ensureAudio()) {
        gong(0.32);            /* 开启即试一记小锣，确认音量 */
        setTimeout(function () { drum(0.4); }, 180);
      }
    });

    /* 点击发声：筛选 chip → 锣；按钮/链接/卡片 → 鼓。开关自身不重复触发。 */
    document.addEventListener('click', function (e) {
      if (!soundOn || !audio) return;
      var t = e.target;
      if (!t.closest || t.closest('.fx-sound')) return;
      if (t.closest('.chips .chip')) { gong(0.3); return; }
      if (t.closest('a,button,.pcard,.face,.it,.jcard')) drum(0.34);
    }, true);
  }

  /* ================= e) 章节标题幕布揭开 ================= */
  var heads = document.querySelectorAll('.sec .sh');
  if (heads.length && !reduced && 'IntersectionObserver' in window) {
    heads.forEach(function (sh) {
      sh.classList.add('fx-sh');
      var l = el('span', 'fx-curtain l', sh);
      var r = el('span', 'fx-curtain r', sh);
      l.setAttribute('aria-hidden', 'true');
      r.setAttribute('aria-hidden', 'true');
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('fx-open');
          io.unobserve(en.target);
          /* 拉开后移除幕布条，免得长期压在标题链接上方 */
          setTimeout(function () {
            en.target.querySelectorAll('.fx-curtain').forEach(function (c) { c.remove(); });
          }, 1600);
        }
      });
    }, { threshold: 0.35, rootMargin: '0px 0px -8% 0px' });
    heads.forEach(function (sh) { io.observe(sh); });
  }

  /* ================= f) 筛选加强：计数「共 N 出」+ 丝线垂落 =================
     入场动画仍归 site.js 的 GSAP；此处只补计数与一根垂线，不碰卡片 transform。 */
  document.querySelectorAll('.chips[data-filter]').forEach(function (box) {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.bento .pcard'));
    if (!cards.length) return;

    cards.forEach(function (card) {
      if (!card.querySelector('.fx-thread')) {
        var th = el('span', 'fx-thread', card);
        th.setAttribute('aria-hidden', 'true');
      }
    });

    var count = el('p', 'fx-count');
    count.setAttribute('aria-live', 'polite');
    box.parentNode.insertBefore(count, box.nextSibling);

    function render(cat, catLabel) {
      var n = cards.filter(function (c) {
        return cat === 'all' || c.getAttribute('data-cat') === cat;
      }).length;
      count.innerHTML =
        (catLabel && cat !== 'all'
          ? '<span class="fx-count-cat">' + catLabel + '</span>'
          : '') +
        '<span>共 <b>' + n + '</b> 出</span>';
      return n;
    }

    var onChip = box.querySelector('.chip.on') || box.querySelector('.chip');
    render(onChip ? onChip.getAttribute('data-cat') : 'all',
           onChip ? onChip.textContent.trim() : '');

    /* 监听挂在 box 上、注册晚于 site.js：其筛选已先执行，此处只补效果 */
    box.addEventListener('click', function (ev) {
      var chip = ev.target.closest && ev.target.closest('.chip');
      if (!chip) return;
      var cat = chip.getAttribute('data-cat');
      render(cat, chip.textContent.trim());
      if (reduced) return;
      cards.forEach(function (card, i) {
        var ok = (cat === 'all' || card.getAttribute('data-cat') === cat);
        card.classList.remove('fx-drop');
        if (ok) {
          void card.offsetWidth; /* 重启动画 */
          card.style.setProperty('--fx-delay', (i * 45) + 'ms');
          var th = card.querySelector('.fx-thread');
          if (th) th.style.animationDelay = (i * 45) + 'ms';
          card.classList.add('fx-drop');
          setTimeout(function () { card.classList.remove('fx-drop'); }, 1400 + i * 45);
        }
      });
    });
  });
})();
