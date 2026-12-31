/* ============================================================
   悬丝 · 可拖拽提线木偶互动模块（自包含，无依赖）
   页面存在 #puppet-stage 容器时初始化；容器内 [data-puppet-act]
   按钮（bow / wave / spin）触发动作。提示文案由 HTML 给。
   物理：Verlet 粒子 + 距离约束关节 + 只拉不推的绳约束丝线，
   操纵杆为弹簧牵引的刚体锚点，快速甩动触发角速度翻身。
   ============================================================ */
(function () {
  'use strict';

  var GOLD = '#c8a059', GOLD2 = '#e8cd93', RED = '#c8452c', RED_D = '#a3372b';
  var ROBE = '#2a1f13', ROBE_D = '#1d150d', LIMB_FAR = '#17100a';
  var FACE = '#ecd9ae', INK = '#120d09';
  var STEP = 1 / 60, SUB = 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function init(stage) {
    var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
    var reduced = reducedMQ.matches;

    var canvas = document.createElement('canvas');
    canvas.className = 'puppet-canvas';
    canvas.setAttribute('aria-label', '可拖拽的提线木偶舞台');
    stage.insertBefore(canvas, stage.firstChild);
    var ctx = canvas.getContext('2d');
    if (reduced) stage.classList.add('puppet-reduced');

    var W = 0, H = 0, u = 1, floorY = 0, DPR = 1;
    var P = {};            // 粒子：head/chest/pelvis/sL/eL/hL/sR/eR/hR/hipL/kL/fL/hipR/kR/fR
    var cons = [];         // 骨骼距离约束 {a,b,restU,k}
    var strings = [];      // 丝线 {key,dxU,p,restU,mod}
    var bar = { x: 0, y: 0, vx: 0, vy: 0, angle: 0 };
    var home = { x: 0, y: 0 };
    var dragging = false, grabDX = 0, grabDY = 0;
    var pointer = { x: 0, y: 0 };
    var action = null;     // {name,t,dur}
    var spinDir = 1, flipCoolUntil = 0, interacted = false;
    var homePose = null;
    var time = 0, visible = true, rafId = 0, lastTs = 0, acc = 0;

    /* ---------- 骨架定义（单位 u，H=520 时 u=1） ---------- */
    function homeLayout() {
      var cx = W / 2, footY = floorY - 8 * u;
      var chestY = footY - 207 * u, pelvisY = footY - 140 * u;
      return {
        head:  [cx, footY - 252 * u],
        chest: [cx, chestY],
        pelvis:[cx, pelvisY],
        sL: [cx - 34 * u, chestY + 6 * u],  eL: [cx - 70 * u, chestY + 44 * u],  hL: [cx - 88 * u, chestY + 102 * u],
        sR: [cx + 34 * u, chestY + 6 * u],  eR: [cx + 70 * u, chestY + 44 * u],  hR: [cx + 88 * u, chestY + 102 * u],
        hipL: [cx - 19 * u, pelvisY + 4 * u], kL: [cx - 27 * u, pelvisY + 72 * u], fL: [cx - 34 * u, footY],
        hipR: [cx + 19 * u, pelvisY + 4 * u], kR: [cx + 27 * u, pelvisY + 72 * u], fR: [cx + 34 * u, footY]
      };
    }
    var BONES = [
      ['head','chest',1], ['head','sL',.9], ['head','sR',.9], ['head','pelvis',.22],
      ['chest','sL',.95], ['chest','sR',.95], ['sL','sR',1],
      ['chest','pelvis',1], ['chest','hipL',.5], ['chest','hipR',.5],
      ['sL','hipL',.42], ['sR','hipR',.42], ['sL','hipR',.3], ['sR','hipL',.3],
      ['pelvis','hipL',1], ['pelvis','hipR',1], ['hipL','hipR',1],
      ['sL','eL',1], ['eL','hL',1], ['sL','hL',.28],
      ['sR','eR',1], ['eR','hR',1], ['sR','hR',.28],
      ['hipL','kL',1], ['kL','fL',1], ['hipL','fL',.3],
      ['hipR','kR',1], ['kR','fR',1], ['hipR','fR',.3]
    ];
    /* 8 根丝线：锚点在提线板上的横向偏移 / 连到的部位 / 松紧系数 */
    var STRING_DEFS = [
      ['hL', -118, 'hL', 1.045], ['eL', -84, 'eL', 1.03], ['kL', -50, 'kL', 1.012],
      ['back', -16, 'chest', .995], ['head', 14, 'head', .995],
      ['kR', 50, 'kR', 1.012], ['eR', 84, 'eR', 1.03], ['hR', 118, 'hR', 1.045]
    ];

    function build(keepPose) {
      var lay = homeLayout(); homePose = lay;
      home.x = W / 2; home.y = 60 * u;
      Object.keys(lay).forEach(function (k) {
        if (!P[k]) P[k] = { x: lay[k][0], y: lay[k][1], px: lay[k][0], py: lay[k][1], fx: 0, fy: 0 };
        else if (!keepPose) { P[k].x = P[k].px = lay[k][0]; P[k].y = P[k].py = lay[k][1]; }
      });
      cons = BONES.map(function (b) {
        var a = lay[b[0]], c = lay[b[1]];
        return { a: b[0], b: b[1], k: b[2],
                 restU: Math.hypot(a[0] - c[0], a[1] - c[1]) / u };
      });
      strings = STRING_DEFS.map(function (s) {
        var ax = home.x + s[1] * u, ay = home.y + 8 * u;
        var t = lay[s[2]];
        var attachY = s[0] === 'head' ? t[1] - 30 * u : t[1];
        return { key: s[0], dxU: s[1], p: s[2], mod: 1,
                 restU: Math.hypot(ax - t[0], ay - attachY) / u * s[3] };
      });
      if (!keepPose) { bar.x = home.x; bar.y = home.y - (reduced ? 0 : 10 * u); bar.vx = bar.vy = 0; bar.angle = 0; }
    }

    function resize() {
      var r = stage.getBoundingClientRect();
      var ow = W, oh = H;
      W = Math.max(280, r.width); H = Math.max(300, r.height);
      u = clamp(Math.min(H / 520, W / 430), .68, 1.12);
      floorY = H - 74 * u;
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      if (ow && oh && (ow !== W || oh !== H)) {
        Object.keys(P).forEach(function (k) {
          P[k].x *= W / ow; P[k].px *= W / ow; P[k].y *= H / oh; P[k].py *= H / oh;
        });
        bar.x *= W / ow; bar.y *= H / oh;
        build(true);
      } else if (!ow) {
        build(false);
      }
      if (reduced) draw();
    }

    /* ---------- 物理 ---------- */
    function addVel(p, vx, vy) { p.px -= vx * STEP; p.py -= vy * STEP; }
    function allParticles(fn) { Object.keys(P).forEach(function (k) { fn(P[k], k); }); }

    function flip(omega, lift) {
      var cx = P.pelvis.x, cy = P.pelvis.y;
      allParticles(function (p) {
        var rx = p.x - cx, ry = p.y - cy;
        addVel(p, -omega * ry, omega * rx - lift);
      });
      flipCoolUntil = time + .9;
    }

    function act(name) {
      if (reduced) return;
      interacted = true;
      if (name === 'spin') {
        spinDir = -spinDir;
        flip(spinDir * 5.8, 45 * u);
        action = { name: name, t: 0, dur: .95 };
      } else if (name === 'bow') {
        action = { name: name, t: 0, dur: 1.7 };
      } else if (name === 'wave') {
        action = { name: name, t: 0, dur: 1.9 };
      }
    }

    function applyAction(dt) {
      strings.forEach(function (s) { s.mod = 1; });
      var barOff = { x: 0, y: 0 };
      if (!action) return barOff;
      action.t += dt;
      var ph = action.t / action.dur;
      if (ph >= 1) { action = null; return barOff; }
      var env = Math.sin(Math.PI * clamp(ph, 0, 1));
      env = env * env * (3 - 2 * env);
      var byKey = {};
      strings.forEach(function (s) { byKey[s.key] = s; });

      if (action.name === 'bow') {
        /* 拱手作揖式鞠躬（正面可读）：低头、双手合至胸前、沉身屈膝 */
        byKey.head.mod = 1 + .2 * env;
        byKey.back.mod = 1 + .07 * env;
        byKey.hL.mod = byKey.hR.mod = 1 + .1 * env;
        byKey.eL.mod = byKey.eR.mod = 1 + .06 * env;
        byKey.kL.mod = byKey.kR.mod = 1 + .05 * env;
        P.head.fy += 1150 * u * env;
        P.chest.fy += 560 * u * env;
        P.pelvis.fy += 260 * u * env;
        var txL = P.chest.x - 16 * u, txR = P.chest.x + 16 * u, tyH = P.chest.y + 20 * u;
        P.hL.fx += (txL - P.hL.x) * 58 * env; P.hL.fy += (tyH - P.hL.y) * 58 * env;
        P.hR.fx += (txR - P.hR.x) * 58 * env; P.hR.fy += (tyH - P.hR.y) * 58 * env;
        P.kL.fx -= 160 * u * env; P.kR.fx += 160 * u * env;
        barOff.y = 12 * u * env;
      } else if (action.name === 'wave') {
        byKey.hR.mod = 1 - .54 * env;
        byKey.eR.mod = 1 - .26 * env;
        var wag = Math.sin(action.t * 15) * 3000 * u * env;
        P.hR.fx += wag; P.eR.fx += wag * .35;
        P.head.fx -= 130 * u * env;
        barOff.y = -8 * u * env;
      } else if (action.name === 'spin') {
        strings.forEach(function (s) { s.mod = 1 + .09 * env; });
        barOff.y = -8 * u * env;
      }
      return barOff;
    }

    function step(dt) {
      time += dt;
      var barOff = applyAction(dt);

      /* 操纵杆：弹簧牵引到指针 / 回位点（带轻微待机呼吸摆） */
      var tx, ty, k, c;
      if (dragging) {
        tx = pointer.x + grabDX; ty = pointer.y + grabDY; k = 150; c = 15;
      } else {
        tx = home.x + barOff.x + Math.sin(time * .72) * 7 * u;
        ty = home.y + barOff.y + Math.sin(time * .53 + 1.2) * 3.5 * u;
        k = 52; c = 7.2;
      }
      bar.vx += ((tx - bar.x) * k - bar.vx * c) * dt;
      bar.vy += ((ty - bar.y) * k - bar.vy * c) * dt;
      bar.x = clamp(bar.x + bar.vx * dt, 64 * u, W - 64 * u);
      bar.y = clamp(bar.y + bar.vy * dt, 50 * u, H * .52);
      var targetAngle = clamp(bar.vx * .00032, -.3, .3);
      bar.angle = lerp(bar.angle, targetAngle, 1 - Math.pow(.0015, dt));

      /* 快速甩动 → 腾空翻身（角速度冲量） */
      var speed = Math.hypot(bar.vx, bar.vy);
      if (dragging && speed > 1500 * u && time > flipCoolUntil) {
        flip(clamp(bar.vx / (170 * u), -8.5, 8.5) || 6, 300 * u);
      }

      /* 静置回收：杆近回位点且无动作时，弱弹簧把姿态收回站姿（摆动仍自然衰减） */
      if (!dragging && !action && homePose && time > flipCoolUntil + .5) {
        var bd = Math.hypot(bar.x - home.x, bar.y - home.y);
        var bs = Math.hypot(bar.vx, bar.vy);
        if (bd < 120 * u && bs < 320 * u) {
          var settle = smooth(1 - bd / (120 * u));
          var PK = { fL:9, fR:9, kL:9, kR:9, hL:8, hR:8, eL:6, eR:6,
                     head:4.5, chest:3, pelvis:3, sL:3, sR:3, hipL:3, hipR:3 };
          Object.keys(P).forEach(function (key) {
            var hp = homePose[key]; if (!hp) return;
            P[key].fx += (hp[0] - P[key].x) * (PK[key] || 3) * settle;
            P[key].fy += (hp[1] - P[key].y) * (PK[key] || 3) * settle;
          });
        }
      }

      /* 粒子积分（Verlet） */
      var g = 1680 * u, damp = Math.pow(.3, dt); /* 约 0.986/帧 */
      allParticles(function (p) {
        var vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
        p.px = p.x; p.py = p.y;
        p.x += vx + p.fx * dt * dt;
        p.y += vy + (g + p.fy) * dt * dt;
        p.fx = 0; p.fy = 0;
      });

      /* 约束求解：骨骼 + 丝线（只拉不推）+ 地面/墙 */
      var cosA = Math.cos(bar.angle), sinA = Math.sin(bar.angle);
      for (var it = 0; it < 3; it++) {
        for (var i = 0; i < cons.length; i++) {
          var cn = cons[i], a = P[cn.a], b = P[cn.b];
          var dx = b.x - a.x, dy = b.y - a.y;
          var d = Math.hypot(dx, dy) || .0001;
          var diff = (d - cn.restU * u) / d * .5 * cn.k;
          a.x += dx * diff; a.y += dy * diff;
          b.x -= dx * diff; b.y -= dy * diff;
        }
        for (var j = 0; j < strings.length; j++) {
          var s = strings[j], p = P[s.p];
          var ax = bar.x + s.dxU * u * cosA, ay = bar.y + 8 * u + s.dxU * u * sinA;
          var txp = p.x, typ = p.y;
          if (s.key === 'head') { /* 冠顶系线点 */
            var hx = P.head.x - P.chest.x, hy = P.head.y - P.chest.y;
            var hl = Math.hypot(hx, hy) || 1;
            txp = P.head.x + hx / hl * 30 * u; typ = P.head.y + hy / hl * 30 * u;
          }
          var sx = txp - ax, sy = typ - ay;
          var sd = Math.hypot(sx, sy) || .0001;
          var rest = s.restU * u * s.mod;
          if (sd > rest) {
            var pull = (sd - rest) / sd * .88;
            p.x -= sx * pull; p.y -= sy * pull;
            if (it === 0) { /* 线对操纵杆的反作用力，手感上的"坠手" */
              bar.vx += sx / sd * (sd - rest) * 1.15 * dt * 10;
              bar.vy += sy / sd * (sd - rest) * 1.15 * dt * 10;
            }
          }
        }
        allParticles(function (p) {
          if (p.y > floorY) {
            p.y = floorY;
            p.px += (p.x - p.px) * .45; /* 地面摩擦 */
          }
          if (p.x < 16 * u) p.x = 16 * u;
          if (p.x > W - 16 * u) p.x = W - 16 * u;
          if (p.y < 10) p.y = 10;
        });
      }
    }

    /* ---------- 绘制 ---------- */
    function anchorOf(s) {
      return { x: bar.x + s.dxU * u * Math.cos(bar.angle),
               y: bar.y + 8 * u + s.dxU * u * Math.sin(bar.angle) };
    }
    function attachOf(s) {
      if (s.key === 'head') {
        var hx = P.head.x - P.chest.x, hy = P.head.y - P.chest.y;
        var hl = Math.hypot(hx, hy) || 1;
        return { x: P.head.x + hx / hl * 30 * u, y: P.head.y + hy / hl * 30 * u };
      }
      if (s.key === 'back') return { x: P.chest.x, y: P.chest.y - 4 * u };
      return P[s.p];
    }
    function limb(a, b, w1, w2, fill) {
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      var nx = -dy / d, ny = dx / d;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * w1, a.y + ny * w1);
      ctx.lineTo(b.x + nx * w2, b.y + ny * w2);
      ctx.lineTo(b.x - nx * w2, b.y - ny * w2);
      ctx.lineTo(a.x - nx * w1, a.y - ny * w1);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = 'rgba(200,160,89,.55)'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.beginPath(); ctx.arc(a.x, a.y, w1, 0, 7); ctx.fillStyle = fill; ctx.fill();
      ctx.beginPath(); ctx.arc(b.x, b.y, w2, 0, 7); ctx.fill();
    }
    function joint(p, r) {
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7);
      ctx.fillStyle = GOLD; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r * .45, 0, 7);
      ctx.fillStyle = INK; ctx.fill();
    }
    function sleeve(sh, el, fill) { /* 宽袖：上臂外扩 + 肘下垂袖 */
      limb(sh, el, 11 * u, 15 * u, fill);
      var dx = el.x - sh.x, dy = el.y - sh.y, d = Math.hypot(dx, dy) || 1;
      var nx = -dy / d, ny = dx / d;
      var tipX = el.x + (dx / d * .3) * 32 * u, tipY = el.y + (dy / d * .3 + .85) * 32 * u;
      ctx.beginPath();
      ctx.moveTo(el.x + nx * 14 * u, el.y + ny * 14 * u);
      ctx.quadraticCurveTo(el.x + nx * 16 * u, el.y + ny * 16 * u + 14 * u, tipX, tipY);
      ctx.quadraticCurveTo(el.x - nx * 16 * u, el.y - ny * 16 * u + 14 * u, el.x - nx * 14 * u, el.y - ny * 14 * u);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = 'rgba(232,205,147,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    function shoe(knee, foot, fill) {
      var dx = foot.x - knee.x, dy = foot.y - knee.y, d = Math.hypot(dx, dy) || 1;
      var ang = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(foot.x, foot.y); ctx.rotate(ang - Math.PI / 2);
      ctx.beginPath(); /* 翘头靴 */
      ctx.moveTo(-8 * u, -4 * u);
      ctx.lineTo(9 * u, -4 * u);
      ctx.quadraticCurveTo(19 * u, -3 * u, 20 * u, -12 * u);
      ctx.quadraticCurveTo(13 * u, -8 * u, 8 * u, -9 * u);
      ctx.lineTo(-8 * u, -9 * u);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = 'rgba(200,160,89,.8)'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.restore();
    }
    function hand(el, hd) {
      limb(el, hd, 9 * u, 7 * u, ROBE_D);
      /* 袖口金边 */
      var dx = hd.x - el.x, dy = hd.y - el.y, d = Math.hypot(dx, dy) || 1;
      var cxp = hd.x - dx / d * 9 * u, cyp = hd.y - dy / d * 9 * u;
      ctx.beginPath(); ctx.arc(cxp, cyp, 8 * u, 0, 7);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4 * u; ctx.stroke();
      ctx.beginPath(); ctx.arc(hd.x, hd.y, 7.5 * u, 0, 7);
      ctx.fillStyle = FACE; ctx.fill();
      ctx.strokeStyle = 'rgba(120,84,40,.8)'; ctx.lineWidth = 1; ctx.stroke();
    }

    function drawPuppet() {
      var chest = P.chest, pelvis = P.pelvis, head = P.head;
      var tdx = pelvis.x - chest.x, tdy = pelvis.y - chest.y;
      var tl = Math.hypot(tdx, tdy) || 1;
      var dir = { x: tdx / tl, y: tdy / tl };          /* 躯干向下 */
      var perp = { x: -dir.y, y: dir.x };              /* 躯干横向 */
      function pt(base, along, side) {
        return { x: base.x + dir.x * along + perp.x * side,
                 y: base.y + dir.y * along + perp.y * side };
      }

      /* 远侧肢体（压暗） */
      limb(P.hipL, P.kL, 12 * u, 10 * u, LIMB_FAR);
      limb(P.kL, P.fL, 10 * u, 13 * u, LIMB_FAR);
      shoe(P.kL, P.fL, LIMB_FAR);
      sleeve(P.sL, P.eL, LIMB_FAR);
      hand(P.eL, P.hL);

      /* 戏服袍身 + 裙裾开衩 */
      var sL = pt(chest, -2 * u, -32 * u), sR = pt(chest, -2 * u, 32 * u);
      var wR = pt(pelvis, 2 * u, 27 * u), wL = pt(pelvis, 2 * u, -27 * u);
      var skR = pt(pelvis, 56 * u, 29 * u), skL = pt(pelvis, 56 * u, -29 * u);
      var skC = pt(pelvis, 42 * u, 0);
      var grad = ctx.createLinearGradient(chest.x, chest.y, pelvis.x, pelvis.y + 50 * u);
      grad.addColorStop(0, '#332619'); grad.addColorStop(.55, ROBE); grad.addColorStop(1, ROBE_D);
      ctx.beginPath();
      ctx.moveTo(sL.x, sL.y);
      ctx.quadraticCurveTo(pt(chest, 34 * u, -34 * u).x, pt(chest, 34 * u, -34 * u).y, wL.x, wL.y);
      ctx.lineTo(skL.x, skL.y); ctx.lineTo(skC.x, skC.y); ctx.lineTo(skR.x, skR.y);
      ctx.lineTo(wR.x, wR.y);
      ctx.quadraticCurveTo(pt(chest, 34 * u, 34 * u).x, pt(chest, 34 * u, 34 * u).y, sR.x, sR.y);
      ctx.quadraticCurveTo(chest.x - dir.x * 12 * u, chest.y - dir.y * 12 * u, sL.x, sL.y);
      ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = 'rgba(232,205,147,.85)'; ctx.lineWidth = 1.4; ctx.stroke();

      /* 袍上金云纹 */
      ctx.strokeStyle = 'rgba(200,160,89,.4)'; ctx.lineWidth = 1.1;
      [[26, -16], [40, 13], [58, -8]].forEach(function (o) {
        var c = pt(chest, o[0] * u, o[1] * u);
        ctx.beginPath(); ctx.arc(c.x, c.y, 6.5 * u, Math.PI * .15, Math.PI * 1.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(c.x + 7 * u, c.y + 2 * u, 4 * u, Math.PI * 1.1, Math.PI * 2.4); ctx.stroke();
      });

      /* 交领：朱砂内领 + 金边 */
      var neckL = pt(chest, -8 * u, -15 * u), neckR = pt(chest, -8 * u, 15 * u);
      var collarTip = pt(chest, 30 * u, 0);
      ctx.beginPath();
      ctx.moveTo(neckL.x, neckL.y); ctx.lineTo(collarTip.x, collarTip.y); ctx.lineTo(neckR.x, neckR.y);
      ctx.closePath(); ctx.fillStyle = RED_D; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(neckL.x, neckL.y); ctx.lineTo(collarTip.x, collarTip.y); ctx.lineTo(neckR.x, neckR.y);
      ctx.strokeStyle = GOLD2; ctx.lineWidth = 2 * u; ctx.stroke();
      var innerTip = pt(chest, 18 * u, 0);
      ctx.beginPath();
      ctx.moveTo(pt(chest, -8 * u, -8 * u).x, pt(chest, -8 * u, -8 * u).y);
      ctx.lineTo(innerTip.x, innerTip.y);
      ctx.lineTo(pt(chest, -8 * u, 8 * u).x, pt(chest, -8 * u, 8 * u).y);
      ctx.strokeStyle = 'rgba(242,234,221,.75)'; ctx.lineWidth = 1.4 * u; ctx.stroke();

      /* 朱砂腰带 + 金扣 + 垂绦 */
      var b1 = pt(pelvis, -9 * u, -26 * u), b2 = pt(pelvis, -9 * u, 26 * u);
      var b3 = pt(pelvis, 5 * u, 26 * u), b4 = pt(pelvis, 5 * u, -26 * u);
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(b3.x, b3.y); ctx.lineTo(b4.x, b4.y);
      ctx.closePath(); ctx.fillStyle = RED; ctx.fill();
      ctx.strokeStyle = 'rgba(232,205,147,.9)'; ctx.lineWidth = 1.1; ctx.stroke();
      var buckle = pt(pelvis, -2 * u, 0);
      ctx.save(); ctx.translate(buckle.x, buckle.y);
      ctx.rotate(Math.atan2(dir.y, dir.x) - Math.PI / 2);
      ctx.fillStyle = GOLD; ctx.fillRect(-7 * u, -6 * u, 14 * u, 12 * u);
      ctx.fillStyle = RED_D; ctx.fillRect(-3.5 * u, -3 * u, 7 * u, 6 * u);
      ctx.restore();
      [-9, 9].forEach(function (side) {
        var top = pt(pelvis, 5 * u, side * u);
        var tip = pt(pelvis, 34 * u, side * 1.5 * u);
        ctx.beginPath();
        ctx.moveTo(top.x - 3 * u, top.y); ctx.lineTo(top.x + 3 * u, top.y);
        ctx.lineTo(tip.x, tip.y); ctx.closePath();
        ctx.fillStyle = 'rgba(200,69,44,.85)'; ctx.fill();
      });

      /* 近侧肢体 */
      limb(P.hipR, P.kR, 12 * u, 10 * u, ROBE_D);
      limb(P.kR, P.fR, 10 * u, 13 * u, ROBE_D);
      shoe(P.kR, P.fR, INK);
      sleeve(P.sR, P.eR, ROBE);
      hand(P.eR, P.hR);

      /* 头：冠帽展翅 + 彩绘面 */
      var hdx = head.x - chest.x, hdy = head.y - chest.y;
      var headAng = Math.atan2(hdy, hdx) + Math.PI / 2;
      ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(headAng); ctx.scale(u, u);
      /* 展翅（幞头两脚） */
      [-1, 1].forEach(function (sgn) {
        ctx.save(); ctx.translate(sgn * 17, -13); ctx.rotate(sgn * -.32);
        ctx.beginPath();
        ctx.moveTo(0, -5); ctx.lineTo(sgn * 34, -8);
        ctx.quadraticCurveTo(sgn * 42, -7, sgn * 41, 0);
        ctx.quadraticCurveTo(sgn * 40, 7, sgn * 32, 6);
        ctx.lineTo(0, 5); ctx.closePath();
        ctx.fillStyle = '#1d150d'; ctx.fill();
        ctx.strokeStyle = 'rgba(232,205,147,.9)'; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.beginPath(); ctx.arc(sgn * 33, -1, 3.2, 0, 7);
        ctx.fillStyle = GOLD; ctx.fill();
        ctx.restore();
      });
      /* 脸 */
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 24, 0, 0, 7);
      ctx.fillStyle = FACE; ctx.fill();
      ctx.strokeStyle = 'rgba(150,104,52,.9)'; ctx.lineWidth = 1.2; ctx.stroke();
      /* 耳 */
      [-1, 1].forEach(function (sgn) {
        ctx.beginPath(); ctx.ellipse(sgn * 20, 2, 4, 6, 0, 0, 7);
        ctx.fillStyle = FACE; ctx.fill(); ctx.stroke();
      });
      /* 发 + 冠 */
      ctx.beginPath(); ctx.ellipse(0, -13, 20.5, 13, 0, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-17, -16); ctx.quadraticCurveTo(0, -36, 17, -16);
      ctx.quadraticCurveTo(0, -22, -17, -16); ctx.closePath();
      ctx.fillStyle = '#241a10'; ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -27, 4.6, 0, 7);
      ctx.fillStyle = RED; ctx.fill();
      ctx.strokeStyle = GOLD2; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-19, -14); ctx.quadraticCurveTo(0, -19, 19, -14);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.stroke();
      /* 眉眼鼻唇 */
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        ctx.beginPath(); ctx.arc(sgn * 8, -4, 5.5, Math.PI * 1.12, Math.PI * 1.82); ctx.stroke();
        ctx.beginPath(); ctx.arc(sgn * 8, 2.5, 4.6, Math.PI * .12, Math.PI * .88); ctx.stroke();
        ctx.beginPath(); ctx.arc(sgn * 8, 2.2, 1.7, 0, 7);
        ctx.fillStyle = '#1c1108'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(sgn * 13, 9, 4.4, 2.8, 0, 0, 7);
        ctx.fillStyle = 'rgba(200,69,44,.28)'; ctx.fill();
      });
      ctx.beginPath(); ctx.moveTo(0, 3); ctx.quadraticCurveTo(2, 8, 0, 10);
      ctx.strokeStyle = 'rgba(120,74,40,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 15.5, 4.6, 2.4, 0, 0, 7);
      ctx.fillStyle = RED; ctx.fill();
      ctx.restore();

      /* 关节金钉 */
      joint(P.eL, 3.4 * u); joint(P.eR, 3.4 * u);
      joint(P.kL, 3.4 * u); joint(P.kR, 3.4 * u);
      joint(P.sL, 3 * u); joint(P.sR, 3 * u);
    }

    function drawBar() {
      ctx.save(); ctx.translate(bar.x, bar.y); ctx.rotate(bar.angle);
      /* 未互动时的抓手呼吸光圈（无文案） */
      if (!interacted && !reduced) {
        var pr = (30 + Math.sin(time * 2.4) * 5) * u;
        ctx.beginPath(); ctx.arc(0, -16 * u, pr, 0, 7);
        ctx.strokeStyle = 'rgba(232,205,147,' + (.34 + Math.sin(time * 2.4) * .16) + ')';
        ctx.lineWidth = 1.4; ctx.stroke();
      }
      /* 竖柄 + 握珠 */
      ctx.beginPath();
      ctx.moveTo(0, -2 * u); ctx.lineTo(0, -30 * u);
      ctx.strokeStyle = '#4a3319'; ctx.lineWidth = 7 * u; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -36 * u, 9 * u, 0, 7);
      var kg = ctx.createRadialGradient(-3 * u, -40 * u, 1, 0, -36 * u, 10 * u);
      kg.addColorStop(0, '#e8cd93'); kg.addColorStop(.55, GOLD); kg.addColorStop(1, '#8a6a34');
      ctx.fillStyle = kg; ctx.fill();
      ctx.strokeStyle = 'rgba(20,14,8,.8)'; ctx.lineWidth = 1; ctx.stroke();
      /* 提线板横杆 */
      var half = 132 * u, hh = 6.5 * u;
      var wg = ctx.createLinearGradient(0, -hh, 0, hh);
      wg.addColorStop(0, '#5d4020'); wg.addColorStop(.5, '#3d2a14'); wg.addColorStop(1, '#241708');
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-half, -hh, half * 2, hh * 2, hh);
      else ctx.rect(-half, -hh, half * 2, hh * 2);
      ctx.fillStyle = wg; ctx.fill();
      ctx.strokeStyle = 'rgba(232,205,147,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
      /* 杆端朱砂珠 + 系线钉 */
      [-1, 1].forEach(function (sgn) {
        ctx.beginPath(); ctx.arc(sgn * half, 0, 7.5 * u, 0, 7);
        ctx.fillStyle = RED; ctx.fill();
        ctx.strokeStyle = GOLD2; ctx.lineWidth = 1.2; ctx.stroke();
      });
      strings.forEach(function (s) {
        ctx.beginPath(); ctx.arc(s.dxU * u, 8 * u, 2.6 * u, 0, 7);
        ctx.fillStyle = GOLD2; ctx.fill();
      });
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);

      /* 地面影 */
      var lift = clamp((floorY - P.pelvis.y) / (260 * u), 0, 1.4);
      var shW = (96 - lift * 26) * u;
      var sg = ctx.createRadialGradient(P.pelvis.x, floorY + 12 * u, 4, P.pelvis.x, floorY + 12 * u, shW);
      sg.addColorStop(0, 'rgba(0,0,0,' + (.52 - lift * .16) + ')');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.translate(P.pelvis.x, floorY + 12 * u); ctx.scale(1, .16);
      ctx.translate(-P.pelvis.x, -(floorY + 12 * u));
      ctx.beginPath(); ctx.arc(P.pelvis.x, floorY + 12 * u, shW, 0, 7);
      ctx.fillStyle = sg; ctx.fill(); ctx.restore();

      /* 丝线：绷紧直线，松弛垂弧 */
      ctx.lineCap = 'round';
      strings.forEach(function (s) {
        var a = anchorOf(s), b = attachOf(s);
        var d = Math.hypot(b.x - a.x, b.y - a.y);
        var slack = s.restU * u * s.mod - d;
        ctx.beginPath(); ctx.moveTo(a.x, a.y);
        if (slack > 3) {
          var sag = Math.min(slack * .42, 46 * u);
          ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y);
          ctx.strokeStyle = 'rgba(200,160,89,.38)';
        } else {
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = 'rgba(232,205,147,.82)';
        }
        ctx.lineWidth = 1; ctx.stroke();
      });

      drawPuppet();
      drawBar();
    }

    /* ---------- 主循环：离屏 / 切后台暂停 ---------- */
    function frame(ts) {
      rafId = 0;
      if (!visible || document.hidden || reduced) return;
      if (!lastTs) lastTs = ts;
      var dt = Math.min((ts - lastTs) / 1000, .05);
      lastTs = ts; acc += dt;
      var n = 0;
      while (acc >= STEP && n < 3) {
        for (var i = 0; i < SUB; i++) step(STEP / SUB);
        acc -= STEP; n++;
      }
      if (n === 3) acc = 0;
      draw();
      rafId = requestAnimationFrame(frame);
    }
    function start() {
      if (!rafId && visible && !reduced) { lastTs = 0; rafId = requestAnimationFrame(frame); }
    }
    function stop() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: .04 }).observe(stage);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
    window.addEventListener('resize', resize);
    if (reducedMQ.addEventListener) {
      reducedMQ.addEventListener('change', function (e) {
        reduced = e.matches;
        stage.classList.toggle('puppet-reduced', reduced);
        if (reduced) { stop(); build(false); draw(); } else start();
      });
    }

    /* ---------- 指针拖拽（鼠标 + 触摸） ---------- */
    function posOf(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    canvas.addEventListener('pointerdown', function (e) {
      if (reduced) return;
      var p = posOf(e);
      dragging = true; interacted = true;
      pointer = p; grabDX = bar.x - p.x; grabDY = bar.y - p.y;
      stage.classList.add('is-dragging');
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      pointer = posOf(e);
      e.preventDefault();
    });
    function release() {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove('is-dragging');
      var speed = Math.hypot(bar.vx, bar.vy);
      if (speed > 980 * u && time > flipCoolUntil) {
        flip(clamp(bar.vx / (190 * u), -8, 8) || (bar.vx < 0 ? -6 : 6), 280 * u);
      }
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    stage.querySelectorAll('[data-puppet-act]').forEach(function (btn) {
      btn.addEventListener('click', function () { act(btn.getAttribute('data-puppet-act')); });
    });

    resize();
    if (reduced) draw(); else start();

    return {
      act: act,
      reset: function () { action = null; build(false); if (reduced) draw(); }
    };
  }

  function boot() {
    var stage = document.getElementById('puppet-stage');
    if (stage && !stage.dataset.puppetInit) {
      stage.dataset.puppetInit = '1';
      window.XuansiPuppet = init(stage);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
