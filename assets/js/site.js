/* 悬丝 · 数字剧场 —— 动效语言：幕布揭幕 / 悬丝摆动 / 关节卡片 / 灯影尘埃 */
(function () {
  'use strict';
  var flat = /[?&]flat=1/.test(location.search) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = typeof window.gsap !== 'undefined';

  /* CDN 失败兜底：去掉初始隐藏态，页面照常可读 */
  if (!hasGsap || flat) {
    document.documentElement.classList.remove('js');
  }

  /* ---------- 移动菜单 ---------- */
  var burger = document.querySelector('.burger');
  var mmenu = document.querySelector('.mmenu');
  if (burger && mmenu) {
    burger.addEventListener('click', function () {
      var open = document.body.classList.toggle('menu-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (hasGsap && !flat) {
        if (open) {
          gsap.set(mmenu, { visibility: 'visible' });
          gsap.fromTo(mmenu, { clipPath: 'inset(0 0 100% 0)' },
            { clipPath: 'inset(0 0 0% 0)', duration: .7, ease: 'power4.inOut' });
          gsap.fromTo(mmenu.querySelectorAll('a'), { y: 36, opacity: 0 },
            { y: 0, opacity: 1, duration: .7, stagger: .06, delay: .25, ease: 'power3.out' });
        } else {
          gsap.to(mmenu, { clipPath: 'inset(0 0 100% 0)', duration: .55, ease: 'power4.inOut',
            onComplete: function () { gsap.set(mmenu, { visibility: 'hidden' }); } });
        }
      } else {
        mmenu.style.visibility = open ? 'visible' : 'hidden';
      }
    });
  }

  /* ---------- 导航滚动态 ---------- */
  var nav = document.querySelector('.nav');
  function onScrollNav() {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 40);
  }
  window.addEventListener('scroll', onScrollNav, { passive: true });
  onScrollNav();

  /* ---------- 灯影尘埃粒子 ---------- */
  (function dust() {
    if (flat) return;
    var cv = document.getElementById('dust');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var W, H, parts = [], DPR = Math.min(window.devicePixelRatio || 1, 1.6);
    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      cv.width = W * DPR; cv.height = H * DPR;
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);
    var N = Math.min(90, Math.floor(window.innerWidth / 16));
    for (var i = 0; i < N; i++) {
      parts.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: .6 + Math.random() * 1.9,
        vy: -(.08 + Math.random() * .3),
        ph: Math.random() * Math.PI * 2,
        sp: .004 + Math.random() * .012,
        a: .12 + Math.random() * .5
      });
    }
    var t = 0, running = true;
    document.addEventListener('visibilitychange', function () {
      running = !document.hidden;
      if (running) requestAnimationFrame(tick);
    });
    function tick() {
      if (!running) return;
      t++;
      ctx.clearRect(0, 0, W, H);
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.y += p.vy;
        p.x += Math.sin(t * p.sp + p.ph) * .22;
        if (p.y < -6) { p.y = H + 6; p.x = Math.random() * W; }
        if (p.x < -6) p.x = W + 6;
        if (p.x > W + 6) p.x = -6;
        var tw = .55 + .45 * Math.sin(t * p.sp * 2.2 + p.ph);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(232,205,147,' + (p.a * tw).toFixed(3) + ')';
        ctx.shadowColor = 'rgba(200,160,89,.8)';
        ctx.shadowBlur = 6;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();

  /* ---------- 剧目筛选（无 GSAP 也能用） ---------- */
  document.querySelectorAll('.chips[data-filter]').forEach(function (box) {
    box.addEventListener('click', function (ev) {
      var c = ev.target.closest('.chip');
      if (!c) return;
      box.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
      c.classList.add('on');
      var cat = c.getAttribute('data-cat');
      document.querySelectorAll('.bento .pcard').forEach(function (card) {
        var ok = (cat === 'all' || card.getAttribute('data-cat') === cat);
        if (hasGsap && !flat) {
          if (ok) {
            card.style.display = '';
            gsap.fromTo(card, { opacity: 0, y: 34, rotate: 1.2 },
              { opacity: 1, y: 0, rotate: 0, duration: .7, ease: 'power3.out' });
          } else {
            gsap.to(card, { opacity: 0, y: 18, duration: .3, ease: 'power2.in',
              onComplete: function () { card.style.display = 'none'; } });
          }
        } else {
          card.style.display = ok ? '' : 'none';
        }
      });
      if (hasGsap && window.ScrollTrigger) {
        setTimeout(function () { ScrollTrigger.refresh(); }, 760);
      }
    });
  });

  if (!hasGsap || flat) return;

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- Lenis 平滑滚动 ---------- */
  var lenis = null;
  if (typeof window.Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: .09, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------- 提线架：生成悬丝 ---------- */
  document.querySelectorAll('.rig').forEach(function (rig) {
    var n = parseInt(rig.getAttribute('data-strings') || '7', 10);
    var len = parseInt(rig.getAttribute('data-len') || '120', 10);
    var bar = document.createElement('div');
    bar.className = 'bar';
    bar.innerHTML = '<span class="grip"></span>';
    rig.appendChild(bar);
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'str';
      var x = 6 + (88 * i) / Math.max(n - 1, 1);
      s.style.left = x + '%';
      var center = 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2 || 1);
      s.style.height = (len * (0.72 + center * 0.38)) + 'px';
      rig.appendChild(s);
      gsap.to(s, {
        rotation: (i % 2 ? 1 : -1) * (1.1 + Math.random() * 1.4),
        duration: 2.2 + Math.random() * 1.8,
        ease: 'sine.inOut', yoyo: true, repeat: -1,
        delay: Math.random() * 1.5
      });
    }
    /* 整架随滚动速度摆动，像操纵者手腕一抖 */
    gsap.to(rig, {
      rotation: 1.1, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1
    });
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: function (self) {
        var v = gsap.utils.clamp(-4, 4, self.getVelocity() / -320);
        gsap.to(rig, { skewX: v, duration: .6, ease: 'power2.out', overwrite: 'auto' });
      }
    });
  });

  /* ---------- 标题拆字（关节式升起） ---------- */
  document.querySelectorAll('[data-split]').forEach(function (el) {
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split('').forEach(function (ch) {
            if (ch.trim() === '') { frag.appendChild(document.createTextNode(ch)); return; }
            var s = document.createElement('span');
            s.className = 'ch';
            s.textContent = ch;
            frag.appendChild(s);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    };
    walk(el);
  });

  /* ---------- 幕布揭幕开场 ---------- */
  var curtain = document.createElement('div');
  curtain.className = 'curtain';
  curtain.innerHTML =
    '<div class="panel l"></div><div class="panel r"></div><div class="seam"></div>' +
    '<div class="emblem"><span class="seal">悬<em>丝</em></span><p>XUAN SI THEATRE</p></div>';
  document.body.appendChild(curtain);
  if (lenis) lenis.stop();

  var intro = gsap.timeline({
    defaults: { ease: 'power4.inOut' },
    onComplete: function () {
      curtain.remove();
      if (lenis) lenis.start();
      ScrollTrigger.refresh();
    }
  });
  intro
    .fromTo(curtain.querySelector('.emblem'), { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: .7, ease: 'power3.out' })
    .to(curtain.querySelector('.emblem'), { opacity: 0, y: -24, duration: .5, ease: 'power2.in' }, '+=.55')
    .to(curtain.querySelector('.seam'), { opacity: 0, duration: .3 }, '<')
    .to(curtain.querySelector('.panel.l'),
      { xPercent: -104, scaleX: .72, transformOrigin: '0% 50%', duration: 1.5 }, '<.05')
    .to(curtain.querySelector('.panel.r'),
      { xPercent: 104, scaleX: .72, transformOrigin: '100% 50%', duration: 1.5 }, '<')
    /* 幕后：标题逐字被提线拉起 */
    .to('.hero h1 .ch, .phead h1 .ch', {
      opacity: 1, y: 0, rotation: 0, duration: 1.05, stagger: .07, ease: 'back.out(1.6)',
      startAt: { y: 90, rotation: 5 }
    }, '-=1.05')
    .to('.fade-init', {
      opacity: 1, y: 0, duration: 1, stagger: .12, ease: 'power3.out',
      startAt: { y: 34 }
    }, '-=.75');

  /* ---------- 页间转场：合幕再开 ---------- */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!/^[a-z]+\.html$/.test(href) || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    if (href === location.pathname.split('/').pop()) return;
    ev.preventDefault();
    var c2 = document.createElement('div');
    c2.className = 'curtain';
    c2.innerHTML = '<div class="panel l"></div><div class="panel r"></div><div class="seam"></div>';
    document.body.appendChild(c2);
    gsap.fromTo(c2.querySelector('.panel.l'),
      { xPercent: -104, scaleX: .72, transformOrigin: '0% 50%' },
      { xPercent: 0, scaleX: 1, duration: .62, ease: 'power4.inOut' });
    gsap.fromTo(c2.querySelector('.panel.r'),
      { xPercent: 104, scaleX: .72, transformOrigin: '100% 50%' },
      { xPercent: 0, scaleX: 1, duration: .62, ease: 'power4.inOut',
        onComplete: function () { location.href = href; } });
  });

  /* ---------- Hero 视差与光束呼吸 ---------- */
  if (document.querySelector('.hero')) {
    gsap.to('.hero-bg', {
      yPercent: 12, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    });
    gsap.to('.hero-in', {
      yPercent: -14, opacity: .25, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    });
    gsap.fromTo('.hero-bg img', { scale: 1.14 }, { scale: 1, duration: 2.6, ease: 'power3.out' });
    gsap.to('.hero .beam', {
      opacity: .55, rotation: 11.5, duration: 5.5, ease: 'sine.inOut', yoyo: true, repeat: -1
    });
    /* 鼠标微视差：像观众席里探头 */
    var hero = document.querySelector('.hero');
    hero.addEventListener('mousemove', function (e) {
      var dx = (e.clientX / window.innerWidth - .5);
      var dy = (e.clientY / window.innerHeight - .5);
      gsap.to('.hero-bg', { x: dx * -18, duration: 1, ease: 'power2.out', overwrite: 'auto' });
      gsap.to('.hero .rig', { x: dx * 14, duration: 1.1, ease: 'power2.out', overwrite: 'auto' });
      gsap.to('.focus-dot', { x: dx * 26, y: dy * 18, duration: 1, ease: 'power2.out', overwrite: 'auto' });
    });
  }

  /* ---------- 通用入场：被提起来 ---------- */
  gsap.utils.toArray('[data-reveal]').forEach(function (el) {
    gsap.fromTo(el,
      { opacity: 0, y: 56, rotation: .6 },
      {
        opacity: 1, y: 0, rotation: 0, duration: 1.05, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true }
      });
  });

  /* 图片幕布式揭开 */
  gsap.utils.toArray('[data-unveil]').forEach(function (el) {
    gsap.fromTo(el,
      { clipPath: 'inset(0 0 100% 0)' },
      {
        clipPath: 'inset(0 0 0% 0)', duration: 1.25, ease: 'power4.inOut',
        scrollTrigger: { trigger: el, start: 'top 86%', once: true }
      });
    var img = el.querySelector('img');
    if (img) {
      gsap.fromTo(img, { scale: 1.22 }, {
        scale: 1, duration: 1.6, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 86%', once: true }
      });
    }
  });

  /* 图片滚动视差 */
  gsap.utils.toArray('[data-parallax]').forEach(function (el) {
    var img = el.querySelector('img') || el;
    gsap.fromTo(img, { yPercent: -7 }, {
      yPercent: 7, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
    });
  });

  /* ---------- 数字滚动 ---------- */
  document.querySelectorAll('[data-count]').forEach(function (el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var obj = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: function () {
        gsap.to(obj, {
          v: target, duration: 1.8, ease: 'power3.out',
          onUpdate: function () { el.textContent = Math.round(obj.v); }
        });
      }
    });
  });

  /* ---------- 关节卡片悬停：绕顶部关节摆动 ---------- */
  if (window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.jcard').forEach(function (card) {
      card.addEventListener('mouseenter', function () {
        gsap.to(card, { y: -12, rotation: -1.1, duration: .55, ease: 'back.out(2.2)' });
      });
      card.addEventListener('mouseleave', function () {
        gsap.to(card, { y: 0, rotation: 0, duration: .9, ease: 'elastic.out(1, .45)' });
      });
    });
    /* 四张脸：跟随鼠标的关节倾斜 */
    document.querySelectorAll('[data-tilt]').forEach(function (el) {
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        var dx = (e.clientX - r.left) / r.width - .5;
        var dy = (e.clientY - r.top) / r.height - .5;
        gsap.to(el, { rotationY: dx * 9, rotationX: dy * -7, transformPerspective: 800,
          duration: .5, ease: 'power2.out' });
      });
      el.addEventListener('mouseleave', function () {
        gsap.to(el, { rotationY: 0, rotationX: 0, duration: .9, ease: 'elastic.out(1, .5)' });
      });
    });
  }

  /* ---------- 木偶谱：线位图描线 + 摆动 ---------- */
  var diagram = document.querySelector('.diagram svg.overlay');
  if (diagram) {
    var paths = diagram.querySelectorAll('path');
    paths.forEach(function (p) {
      var len = p.getTotalLength ? p.getTotalLength() : 600;
      p.style.strokeDasharray = len;
      p.style.strokeDashoffset = len;
    });
    gsap.to(paths, {
      strokeDashoffset: 0, duration: 1.8, stagger: .09, ease: 'power2.inOut',
      scrollTrigger: { trigger: '.diagram', start: 'top 78%', once: true },
      onComplete: function () {
        paths.forEach(function (p) { p.style.strokeDasharray = '2 5'; });
        gsap.to(diagram, { rotation: .7, transformOrigin: '50% 4%',
          duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      }
    });
  }

  /* ---------- 工序：中央提线随滚动垂下 ---------- */
  var thread = document.querySelector('.thread');
  if (thread) {
    var fill = thread.querySelector('.fill');
    var bob = thread.querySelector('.bob');
    ScrollTrigger.create({
      trigger: '.craft-wrap', start: 'top 65%', end: 'bottom 55%', scrub: .4,
      onUpdate: function (self) {
        gsap.set(fill, { scaleY: self.progress });
        gsap.set(bob, { top: (self.progress * 100) + '%' });
      }
    });
    gsap.utils.toArray('.craft-row .big-no').forEach(function (el) {
      gsap.fromTo(el, { y: 40 }, {
        y: -40, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });
  }

  /* ---------- 关于：年表横线牵引 ---------- */
  var rail = document.querySelector('.timeline .rail .fill');
  if (rail) {
    var vertical = window.innerWidth <= 900;
    gsap.fromTo(rail,
      vertical ? { scaleY: 0 } : { scaleX: 0 },
      {
        scaleX: vertical ? 1 : 1, scaleY: 1, ease: 'none',
        scrollTrigger: { trigger: '.timeline', start: 'top 80%', end: 'bottom 45%', scrub: .4 }
      });
    gsap.fromTo('.timeline .node',
      { opacity: 0, y: 44 },
      {
        opacity: 1, y: 0, duration: .9, stagger: .16, ease: 'power3.out',
        scrollTrigger: { trigger: '.timeline', start: 'top 78%', once: true }
      });
  }

  /* ---------- 页脚幽灵字视差 ---------- */
  gsap.utils.toArray('.foot .ghost, .phead .ghost').forEach(function (el) {
    gsap.fromTo(el, { y: 50 }, {
      y: -30, ease: 'none',
      scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
    });
  });

  /* 锚点平滑 */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (id.length > 1 && document.querySelector(id)) {
        e.preventDefault();
        if (lenis) lenis.scrollTo(id, { offset: -80 });
      }
    });
  });
})();
