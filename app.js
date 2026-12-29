(function () {
  'use strict';

  /* ============================================================
     00. 配置区 —— 大部分想改的东西都在这里
     ============================================================ */

  /*  【测试开关：送出去之前一定看一眼】
      0 = 立刻解锁，全部功能都可以直接用（做效果、录屏、测试时用）
      1 = 必须等到 GIFT_YEAR 年 1 月 1 日 00:00（北京时间）才解锁全部功能
      说明：设为 0 时页面左上角会显示一个小小的「测试模式」提示，
            提醒你送出前记得改回 1。
      另外：正式版（1）也可以在网址后面临时加 ?test=1 进入测试模式，
            用来在 GitHub Pages 上预览，不必改代码；分享时不要带这个参数。
  */
  var WAIT_FOR_NEW_YEAR = 1;

  /*  这份礼物对应的元旦年份。
      例如 2027 年元旦 = 2027 年 1 月 1 日 00:00（北京时间）。
      以后想再送给别人，只改这里即可。
  */
  var GIFT_YEAR = 2027;

  /*  倒计时归零时，要不要自动放第一场「大烟花」？
      true  = 自动（推荐，收礼的人只需要看着）
      false = 不自动，等人自己点「大烟花」。
  */
  var AUTO_BIG_SHOW_ON_UNLOCK = true;

  /*  WAIT_FOR_NEW_YEAR = 0 的测试模式下，是否也自动放第一场大烟花。
      建议保持 false，这样一打开就能直接测试各种烟花。 */
  var AUTO_BIG_SHOW_IN_TEST_MODE = false;

  /*  压轴文字、许愿文字上限。 */
  var FINALE_TEXT = '元旦快乐';
  var WISH_DEFAULT = '平安喜乐';
  var WISH_MAX = 12;

  /*  背景音乐与音效。
      ------------------------------------------------------------------
      关于《把回忆拼好给你》：
      这份音频由你提供，文件名为 bgm.mp3，和 index.html 放在同一目录。
      如果以后把 bgm.mp3 删掉，页面会自动回退到下面内置的现场合成音乐，
      不会变成没有声音。
      ------------------------------------------------------------------
      CUSTOM_BGM_URL：当前使用 'bgm.mp3'；留空 = 内置音乐。
      MUSIC_VOLUME：内置背景音乐音量，建议 0.18 ~ 0.32。
      CUSTOM_BGM_VOLUME：bgm.mp3 的音量（0 ~ 1）。
      SFX_VOLUME：烟花、许愿音效总线音量，建议 0.35 ~ 0.55。
  */
  var CUSTOM_BGM_URL = 'bgm.mp3';
  var MUSIC_VOLUME = 0.25;
  var CUSTOM_BGM_VOLUME = 0.30;
  var SFX_VOLUME = 0.45;

  /*  大烟花（柠檬 + 雪人同框）从升空到落幕的时长，单位秒。 */
  var BIG_SHOW_DURATION = 7.2;

  /* ============================================================
     01. 小工具
     ============================================================ */
  var PI = Math.PI;
  var TAU = PI * 2;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function randInt(a, b) {
    return Math.floor(a + Math.random() * (b - a + 1));
  }
  function removeAt(arr, i) {
    arr[i] = arr[arr.length - 1];
    arr.pop();
  }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }
  /* 按 Unicode 码点拆字，避免把 emoji 或生僻字从中间截断。 */
  function splitChars(str) {
    if (typeof Array.from === 'function') return Array.from(String(str));
    return String(str).split('');
  }
  function toCN(ms) {
    var d = new Date(ms + 8 * 3600 * 1000);
    return {
      y: d.getUTCFullYear(), m: d.getUTCMonth() + 1,
      d: d.getUTCDate(), w: d.getUTCDay()
    };
  }
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  /* ============================================================
     02. 元旦目标时间
     ============================================================ */
  /* 用 UTC 算出「北京时间 1 月 1 日 00:00」的时间戳，
     这样不管手机在哪个时区，零点都是中国的零点。 */
  var TARGET = {
    year: GIFT_YEAR,
    time: Date.UTC(GIFT_YEAR, 0, 1, 0, 0, 0) - 8 * 3600 * 1000
  };

  var testMode = WAIT_FOR_NEW_YEAR === 0 ||
                 /(?:^|[?&])test=1(?:&|$)/.test(window.location.search);
  var timeReached = Date.now() >= TARGET.time;
  var unlocked = testMode || timeReached;
  var countdownDispersed = timeReached;

  /* 页面一打开时，如果已经过了零点（或者测试模式），自动首场要不要排队。 */
  var autoShowPending =
    (WAIT_FOR_NEW_YEAR === 1 && !testMode && unlocked && AUTO_BIG_SHOW_ON_UNLOCK) ||
    (testMode && AUTO_BIG_SHOW_IN_TEST_MODE);

  var entered = false;

  /* 全局展示锁：从火球升空到这一场完全落幕。 */
  var show = {
    busy: false,
    token: 0,
    releaseTimer: 0,
    safetyTimer: 0
  };

  var autoPollTimer = 0;
  var hudHiddenByShow = false;
  var wishPending = false; /* 愿望纸飞行时，暂不让别的演出抢场 */

  /* 页面 DOM 的引用 */
  var dom = {};
  var canvas, ctx, fxC, fxCtx;
  var bgCanvas, bgCtx;
  var W = 0, H = 0, DPR = 1;
  /* 渲染分辨率上限。若页面长时间掉帧，会在主循环里自动再降一点。
     上限 2 已经足够清晰（安卓手机通常是 2.7～3 倍屏），同时省电。 */
  var DPR_CAP = 2;
  var elapsed = 0;

  /* 画布里的各种粒子、状态 */
  var stars = [];
  var snowflakes = [];
  var meteors = [];
  var nextMeteor = 2.5;
  var rockets = [];
  var sparks = [];
  var inkList = [];
  var fireballs = [];
  var textSparks = [];
  var textJobs = [];
  var textFx = {
    active: false,
    clock: 0,
    flyTotal: 1.08,
    holdTotal: 1.55,
    scatterTotal: 1.70,
    scattered: false,
    impactDone: false,
    charBurstDone: false,
    curLines: null,
    curFontSize: 0,
    curAnchor: null,
    job: null
  };
  var textCache = { key: '', points: null };
  var finaleFlash = 0;

  var toastTimer = 0;
  var toastLock = 0;
  var hintTimer = 0;
  var hintDismissed = false;
  var lastTapFire = 0;
  var lastTapFireX = 0;
  var lastTapFireY = 0;

  var lastControlBusy = null;
  var wakeLock = null;

  /* 下面这些在各自章节里定义得更细 */
  var FIREWORK_HUES = [
    0, 12, 30, 45, 50, 120, 150, 170, 190,
    205, 220, 245, 270, 300, 330, 345
  ];

  /* ============================================================
     03. 声音引擎
     ------------------------------------------------------------
     · 音效由 Web Audio 现场合成，随点随响
     · 背景音乐优先播放同目录的 bgm.mp3（如果存在），
       不存在或不支持自动回退到内置的现场合成音乐
     · 没有 duck/暂停状态：切换烟花、许愿、点按钮时音乐不会被悄悄压低
     · 每次触摸/点击都会尝试恢复被系统挂起的 AudioContext
     · 背景音乐只提前排下一个 4 拍的小节，不再一次创建几百个节点
     ============================================================ */
  var Sound = (function () {
    var AC = window.AudioContext || window.webkitAudioContext;
    var supported = !!AC;
    var ctx = null;
    var master = null;
    var compressor = null;
    var musicBus = null;
    var sfxBus = null;
    var reverb = null;
    var noiseBuf = null;
    var crackleBuf = null;
    var started = false;
    var muted = false;
    var customAudio = null;
    var customFailed = false;
    var synthesizing = false;
    var synthTimer = 0;

    var STORAGE_KEY = 'snowman_newyear_muted_v1';
    var BPM = 66;
    var BEAT = 60 / BPM;
    var BGM = { nextBarTime: 0, bar: 0, loop: 0, ready: false };

    try {
      muted = (window.localStorage.getItem(STORAGE_KEY) === '1');
    } catch (err) {
      muted = false;
    }

    function midi(n) {
      return 440 * Math.pow(2, (n - 69) / 12);
    }

    function ready() {
      return !!ctx && started && !muted && !document.hidden;
    }

    function makeNoise(seconds) {
      var len = Math.floor(ctx.sampleRate * seconds);
      var buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var data = buf.getChannelData(ch);
        for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    function makeCrackle(seconds) {
      var len = Math.floor(ctx.sampleRate * seconds);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      var i = 0;
      while (i < len) {
        i += Math.floor((0.010 + Math.random() * 0.055) * ctx.sampleRate);
        var n = Math.floor((0.0015 + Math.random() * 0.0045) * ctx.sampleRate);
        var amp = 0.25 + Math.random() * 0.75;
        for (var j = 0; j < n && i + j < len; j++) {
          var k = j / n;
          data[i + j] += (Math.random() * 2 - 1) * amp * (1 - k) * (1 - k);
        }
      }
      return buf;
    }

    function makeImpulse(seconds, decay) {
      var len = Math.floor(ctx.sampleRate * seconds);
      var buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var data = buf.getChannelData(ch);
        var last = 0;
        for (var i = 0; i < len; i++) {
          var env = Math.pow(1 - i / len, decay);
          var white = Math.random() * 2 - 1;
          last += 0.22 * (white - last);
          data[i] = last * env;
        }
      }
      return buf;
    }

    function init() {
      if (ctx || !supported) return ctx;
      try {
        ctx = new AC();
      } catch (err) {
        supported = false;
        return null;
      }

      master = ctx.createGain();
      master.gain.value = 0;

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 22;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.28;
      master.connect(compressor);
      compressor.connect(ctx.destination);

      reverb = ctx.createConvolver();
      reverb.buffer = makeImpulse(1.9, 2.7);
      var wet = ctx.createGain();
      wet.gain.value = 0.55;
      reverb.connect(wet);
      wet.connect(master);

      musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_VOLUME;
      musicBus.connect(master);
      var musicWet = ctx.createGain();
      musicWet.gain.value = 0.30;
      musicBus.connect(musicWet);
      musicWet.connect(reverb);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_VOLUME;
      sfxBus.connect(master);
      var sfxWet = ctx.createGain();
      sfxWet.gain.value = 0.13;
      sfxBus.connect(sfxWet);
      sfxWet.connect(reverb);

      noiseBuf = makeNoise(2.0);
      crackleBuf = makeCrackle(1.2);

      ctx.onstatechange = function () {
        if (!ctx) return;
        if (ctx.state === 'suspended' && !document.hidden && !muted && started) {
          try {
            var p = ctx.resume();
            if (p && p.catch) p.catch(function () {});
          } catch (err) {}
        }
      };

      return ctx;
    }

    function connectPanned(node, bus, pan) {
      if (ctx.createStereoPanner) {
        var p = ctx.createStereoPanner();
        p.pan.value = clamp(pan || 0, -1, 1);
        node.connect(p);
        p.connect(bus);
      } else {
        node.connect(bus);
      }
    }

    function fadeMaster(value, timeConstant) {
      if (!ctx || !master) return;
      var t = ctx.currentTime;
      var g = master.gain;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
      else if (g.cancelScheduledValues) g.cancelScheduledValues(t);
      g.setTargetAtTime(value, t, timeConstant || 0.1);
    }

    /* ---------------- 乐器 ---------------- */

    function pluck(note, t, dur, vol, pan) {
      if (!ctx) return;
      var f = midi(note);
      var o1 = ctx.createOscillator();
      var o2 = ctx.createOscillator();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.value = f;
      o2.frequency.value = f * 2;
      o2.detune.value = rand(-4, 4);

      var o2g = ctx.createGain();
      o2g.gain.value = 0.16;
      var g = ctx.createGain();
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2300;
      lp.Q.value = 0.4;

      o1.connect(g);
      o2.connect(o2g);
      o2g.connect(g);
      g.connect(lp);
      connectPanned(lp, musicBus, pan || 0);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.08);
      o2.stop(t + dur + 0.08);
    }

    function pad(note, t, dur, vol, pan) {
      if (!ctx) return;
      var f = midi(note);
      var o1 = ctx.createOscillator();
      var o2 = ctx.createOscillator();
      var o3 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'triangle';
      o3.type = 'sine';
      o1.frequency.value = f;
      o2.frequency.value = f;
      o2.detune.value = rand(-5, 5);
      o3.frequency.value = f * 2;
      o3.detune.value = rand(-3, 3);

      var o3g = ctx.createGain();
      o3g.gain.value = 0.10;
      var g = ctx.createGain();
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;
      lp.Q.value = 0.3;

      o1.connect(g);
      o2.connect(g);
      o3.connect(o3g);
      o3g.connect(g);
      g.connect(lp);
      connectPanned(lp, musicBus, pan || 0);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + 1.25);
      g.gain.setValueAtTime(Math.max(0.0002, vol), t + Math.max(1.35, dur - 1.6));
      g.gain.linearRampToValueAtTime(0.0001, t + dur);

      o1.start(t);
      o2.start(t);
      o3.start(t);
      o1.stop(t + dur + 0.12);
      o2.stop(t + dur + 0.12);
      o3.stop(t + dur + 0.12);
    }

    function bell(note, t, vol, pan) {
      if (!ctx) return;
      var f = midi(note);
      var o1 = ctx.createOscillator();
      var o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.value = f;
      o2.frequency.value = f * 2.01;

      var o2g = ctx.createGain();
      o2g.gain.value = 0.14;
      var g = ctx.createGain();
      o1.connect(g);
      o2.connect(o2g);
      o2g.connect(g);
      connectPanned(g, musicBus, pan || 0);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);

      o1.start(t);
      o2.start(t);
      o1.stop(t + 3.1);
      o2.stop(t + 3.1);
    }

    function chime(note, t, vol, pan, dur) {
      if (!ctx) return;
      var f = midi(note);
      var o1 = ctx.createOscillator();
      var o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.value = f;
      o2.frequency.value = f * 2.005;

      var o2g = ctx.createGain();
      o2g.gain.value = 0.12;
      var g = ctx.createGain();
      o1.connect(g);
      o2.connect(o2g);
      o2g.connect(g);
      connectPanned(g, sfxBus, pan || 0);

      var d = dur || 1.1;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);

      o1.start(t);
      o2.start(t);
      o1.stop(t + d + 0.1);
      o2.stop(t + d + 0.1);
    }

    /* ---------------- 音效小零件 ---------------- */

    function noiseHit(t, dur, vol, type, f0, f1, pan, q) {
      if (!ctx) return;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.playbackRate.value = rand(0.9, 1.1);
      var filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q == null ? 0.8 : q;
      filter.frequency.setValueAtTime(f0, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.05, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(g);
      connectPanned(g, sfxBus, pan || 0);
      src.start(t);
      src.stop(t + dur + 0.08);
    }

    function thump(t, dur, vol, f0, f1) {
      if (!ctx) return;
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      connectPanned(g, sfxBus, 0);
      o.start(t);
      o.stop(t + dur + 0.05);
    }

    /* ---------------- 背景音乐 ---------------- */
    /* D 宫五声音阶的 8 小节轻曲。
       和弦：D - Bm - G - A × 2
       每个小节单独排队，提前量很小，稳定省电。 */
    var CHORDS = [
      { notes: [50, 57, 62, 66], root: 38 },
      { notes: [47, 54, 59, 62], root: 35 },
      { notes: [43, 50, 55, 59, 62], root: 31 },
      { notes: [45, 52, 57, 61, 64], root: 33 }
    ];
    var PROGRESSION = [0, 1, 2, 3, 0, 1, 2, 3];

    /* [起始拍, 时值(拍), MIDI 音高, 力度] */
    var MELODY = [
      [0, 1, 69, 0.80], [1, 0.5, 71, 0.62], [1.5, 0.5, 74, 0.72],
      [2, 1.25, 76, 0.86], [3.25, 0.75, 74, 0.66],
      [4, 1, 71, 0.74], [5, 0.5, 69, 0.55], [5.5, 0.5, 74, 0.65],
      [6, 1, 76, 0.78], [7, 0.5, 74, 0.60], [7.5, 0.5, 71, 0.55],
      [8, 0.75, 74, 0.78], [8.75, 0.5, 76, 0.62], [9.25, 1.25, 78, 0.84],
      [10.5, 0.5, 76, 0.58], [11, 1, 74, 0.70],
      [12, 1, 76, 0.80], [13, 0.5, 74, 0.60], [13.5, 0.5, 71, 0.55],
      [14, 1.5, 69, 0.72],
      [16, 0.75, 69, 0.72], [16.75, 0.5, 71, 0.58], [17.25, 0.75, 74, 0.68],
      [18, 1, 76, 0.80], [19, 1, 78, 0.82],
      [20, 0.75, 76, 0.78], [20.75, 0.5, 74, 0.58], [21.25, 0.75, 71, 0.62],
      [22, 1, 74, 0.72], [23, 1, 69, 0.68],
      [24, 0.5, 71, 0.66], [24.5, 0.75, 74, 0.72], [25.25, 0.75, 76, 0.76],
      [26, 0.5, 74, 0.58], [26.5, 0.5, 71, 0.52], [27, 1, 69, 0.64],
      [28, 1, 69, 0.70], [29, 0.5, 71, 0.58], [29.5, 1, 74, 0.72],
      [30.5, 0.75, 76, 0.78], [31.25, 0.75, 74, 0.68]
    ];
    var SPARKLES = [
      [6.6, 81, 0.62], [14.6, 78, 0.54], [22.6, 83, 0.58], [30.6, 81, 0.56]
    ];

    function scheduleBar(t0, barIdx, loopIdx) {
      if (!ctx) return;
      var chord = CHORDS[PROGRESSION[barIdx]];
      for (var n = 0; n < chord.notes.length; n++) {
        pad(chord.notes[n], t0, 4 * BEAT + 1.45, 0.022, (n % 2 ? 0.16 : -0.16));
      }
      if (loopIdx % 2 === 0) {
        pluck(chord.root, t0, 3.0, 0.034, 0);
      }

      var beatStart = barIdx * 4;
      var beatEnd = beatStart + 4;
      for (var i = 0; i < MELODY.length; i++) {
        var m = MELODY[i];
        if (m[0] < beatStart || m[0] >= beatEnd) continue;
        var when = t0 + (m[0] - beatStart) * BEAT;
        var dur = Math.max(0.65, m[1] * BEAT * 1.65);
        var pan = clamp((m[2] - 72) / 30, -0.35, 0.35);
        pluck(m[2], when, dur, 0.052 * m[3], pan);
        if (loopIdx % 2 === 1) {
          pluck(m[2] - 12, when, dur * 1.15, 0.018 * m[3], -pan);
        }
      }
      for (var s = 0; s < SPARKLES.length; s++) {
        var beat = SPARKLES[s][0];
        if (beat < beatStart || beat >= beatEnd) continue;
        bell(SPARKLES[s][1], t0 + (beat - beatStart) * BEAT, 0.026, 0.28);
      }
    }

    function scheduleSynthAhead() {
      if (!ctx || !started || muted) return;
      if (ctx.state !== 'running') return;
      try {
        if (!BGM.ready) {
          BGM.nextBarTime = ctx.currentTime + 0.06;
          BGM.bar = 0;
          BGM.loop = 0;
          BGM.ready = true;
        }
        if (BGM.nextBarTime < ctx.currentTime - 0.25) {
          BGM.nextBarTime = ctx.currentTime + 0.05;
          BGM.bar = 0;
        }
        while (BGM.nextBarTime < ctx.currentTime + 0.60) {
          scheduleBar(BGM.nextBarTime, BGM.bar, BGM.loop);
          BGM.nextBarTime += 4 * BEAT;
          BGM.bar++;
          if (BGM.bar >= 8) {
            BGM.bar = 0;
            BGM.loop++;
          }
        }
      } catch (err) {
        /* 某一次排程失败时不要卡死，下一拍重新对齐。 */
        BGM.ready = false;
      }
    }

    function startSynth() {
      if (!ctx || synthesizing) return;
      synthesizing = true;
      BGM.ready = false;
      scheduleSynthAhead();
      synthTimer = window.setInterval(scheduleSynthAhead, 150);
    }

    function startMusic() {
      if (!ctx || muted) return;
      if (CUSTOM_BGM_URL && !customFailed) {
        try {
          if (!customAudio) {
            customAudio = new Audio(CUSTOM_BGM_URL);
            customAudio.loop = true;
            customAudio.preload = 'auto';
            customAudio.addEventListener('error', function () {
              customFailed = true;
              if (customAudio) {
                try { customAudio.pause(); } catch (err) {}
              }
              startSynth();
            });
          }
          customAudio.volume = clamp(CUSTOM_BGM_VOLUME, 0, 1);
          var p = customAudio.play();
          if (p && p.catch) {
            p.catch(function () {
              customFailed = true;
              startSynth();
            });
          }
          return;
        } catch (err) {
          customFailed = true;
          startSynth();
          return;
        }
      }
      startSynth();
    }

    /* ---------------- 启动/恢复/静音 ---------------- */

    function start() {
      if (!ctx) init();
      if (!ctx) return;
      if (!started) {
        started = true;
        try {
          var rp = ctx.resume();
          if (rp && rp.catch) rp.catch(function () {});
        } catch (err) {}
      } else if (ctx.state !== 'running' && !document.hidden) {
        try {
          var rp2 = ctx.resume();
          if (rp2 && rp2.catch) rp2.catch(function () {});
        } catch (err) {}
      }
      if (!muted) {
        fadeMaster(1, 0.30);
        startMusic();
      } else {
        master.gain.value = 0;
      }
    }

    /* 每次用户手势都调用：如果系统把音频挂起了，尽快把它拉回来。 */
    function kick() {
      if (!ctx) return;
      if (document.hidden) return;
      if (ctx.state !== 'running') {
        try {
          var p = ctx.resume();
          if (p && p.catch) p.catch(function () {});
        } catch (err) {}
      }
      if (muted) return;
      if (CUSTOM_BGM_URL && !customFailed && customAudio) {
        if (customAudio.paused) {
          try {
            var cp = customAudio.play();
            if (cp && cp.catch) cp.catch(function () {});
          } catch (err) {}
        }
      } else if (!synthesizing) {
        startSynth();
      }
    }

    function setMuted(value) {
      muted = !!value;
      try {
        window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      } catch (err) {}

      if (!ctx) {
        if (!muted) start();
        return muted;
      }
      if (muted) {
        fadeMaster(0, 0.06);
        if (customAudio) {
          try { customAudio.pause(); } catch (err) {}
        }
      } else {
        if (!started) {
          start();
        } else {
          try {
            var p = ctx.resume();
            if (p && p.catch) p.catch(function () {});
          } catch (err) {}
          fadeMaster(1, 0.22);
          startMusic();
        }
      }
      return muted;
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) kick();
    });

    /* 低频自检：系统挂起音频后，如果下一次正好没有手势，也尽量自愈。 */
    window.setInterval(function () {
      if (!started || muted || document.hidden) return;
      if (ctx && ctx.state !== 'running') kick();
      else if (CUSTOM_BGM_URL && !customFailed && customAudio && customAudio.paused) kick();
    }, 1800);

    /* ---------------- 对外音效 ---------------- */

    function launch(pan, strength) {
      if (!ready()) return;
      var t = ctx.currentTime + 0.005;
      var s = strength == null ? 0.7 : strength;
      noiseHit(t, 0.36, 0.060 * s, 'bandpass', 260, 1300, pan || 0, 0.8);
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(rand(170, 240), t);
      o.frequency.exponentialRampToValueAtTime(rand(420, 600), t + 0.32);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.024 * s, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g);
      connectPanned(g, sfxBus, pan || 0);
      o.start(t);
      o.stop(t + 0.42);
    }

    function explode(type, pan, strength) {
      if (!ready()) return;
      var t = ctx.currentTime + 0.005;
      var s = strength == null ? 0.7 : strength;
      var soft = (type === 'lemon' || type === 'lemonSlice' ||
                  type === 'lemonFizz' || type === 'snowman' ||
                  type === 'snowmanHat' || type === 'snowCrystal');
      thump(t, 0.52, (soft ? 0.065 : 0.105) * s, soft ? 170 : 135, soft ? 72 : 55);
      noiseHit(t, 0.55, (soft ? 0.048 : 0.070) * s, 'lowpass', 1000, 180, pan || 0, 0.6);
      noiseHit(t + 0.05, type === 'willow' ? 0.95 : 0.40,
               (type === 'willow' ? 0.030 : 0.023) * s, 'highpass', 1800, 950, pan || 0, 0.9);
      if (type === 'lemon') {
        chime(79, t + 0.07, 0.021 * s, pan || 0, 0.9);
        chime(84, t + 0.15, 0.016 * s, pan || 0, 1.0);
      } else if (type === 'lemonSlice') {
        chime(81, t + 0.08, 0.019 * s, pan || 0, 1.1);
        chime(86, t + 0.18, 0.014 * s, pan || 0, 1.2);
      } else if (type === 'lemonFizz') {
        chime(79, t + 0.06, 0.017 * s, pan || 0, 0.8);
        chime(84, t + 0.15, 0.015 * s, pan || 0, 0.9);
        chime(88, t + 0.24, 0.011 * s, pan || 0, 0.9);
      } else if (type === 'snowman') {
        chime(74, t + 0.08, 0.022 * s, pan || 0, 1.1);
        chime(81, t + 0.22, 0.017 * s, pan || 0, 1.2);
      } else if (type === 'snowmanHat') {
        chime(76, t + 0.08, 0.022 * s, pan || 0, 1.1);
        chime(83, t + 0.20, 0.016 * s, pan || 0, 1.2);
      } else if (type === 'snowCrystal') {
        chime(86, t + 0.05, 0.017 * s, pan || 0, 1.1);
        chime(90, t + 0.15, 0.012 * s, pan || 0, 1.2);
      } else if (type === 'sparkle' || type === 'strobe') {
        chime(86, t + 0.06, 0.014 * s, pan || 0, 0.8);
        chime(90, t + 0.16, 0.010 * s, pan || 0, 0.9);
      }
    }

    function wishSend() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      noiseHit(t, 0.50, 0.038, 'bandpass', 420, 1600, 0, 0.8);
      chime(79, t + 0.08, 0.026, 0, 1.0);
      chime(84, t + 0.19, 0.018, 0, 1.2);
    }

    function wishArrive() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(86, t, 0.022, 0, 1.4);
      chime(81, t + 0.18, 0.018, 0, 1.5);
      noiseHit(t, 0.42, 0.032, 'bandpass', 900, 2600, 0, 0.9);
    }

    function unlockChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.02;
      var notes = [74, 81, 86, 90];
      for (var i = 0; i < notes.length; i++) {
        chime(notes[i], t + i * 0.13, 0.047 - i * 0.007, i % 2 ? 0.2 : -0.2, 2.3);
      }
      noiseHit(t, 0.9, 0.019, 'bandpass', 600, 2200, 0, 0.8);
    }

    function bigChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(74, t, 0.026, -0.12, 1.2);
      chime(81, t + 0.12, 0.022, 0.12, 1.4);
    }

    function giantChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.02;
      var notes = [62, 69, 74, 78];
      for (var i = 0; i < notes.length; i++) {
        chime(notes[i], t + i * 0.10, 0.034, i % 2 ? 0.22 : -0.22, 2.4);
      }
    }

    function textChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(74, t, 0.022, 0, 1.2);
      chime(81, t + 0.10, 0.018, 0, 1.4);
      chime(86, t + 0.20, 0.013, 0, 1.6);
    }

    function uiTick() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.005;
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 880;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.012, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g);
      connectPanned(g, sfxBus, 0);
      o.start(t);
      o.stop(t + 0.07);
    }

    return {
      supported: function () { return supported; },
      isMuted: function () { return muted; },
      isStarted: function () { return started; },
      start: start,
      kick: kick,
      setMuted: setMuted,
      launch: launch,
      explode: explode,
      wishSend: wishSend,
      wishArrive: wishArrive,
      unlockChime: unlockChime,
      bigChime: bigChime,
      giantChime: giantChime,
      textChime: textChime,
      uiTick: uiTick
    };
  })();

  /* ============================================================
     04. 画布、星空、雪与背景缓存
     ============================================================ */

  function collectDom() {
    dom.body = document.body;
    dom.curtain = document.getElementById('curtain');
    dom.enterBtn = document.getElementById('enterBtn');
    dom.soundBtn = document.getElementById('soundBtn');
    dom.testBadge = document.getElementById('testBadge');
    dom.hud = document.getElementById('hud');
    dom.eyebrow = document.getElementById('eyebrow');
    dom.numD = document.getElementById('num-d');
    dom.numH = document.getElementById('num-h');
    dom.numM = document.getElementById('num-m');
    dom.numS = document.getElementById('num-s');
    dom.sub = document.getElementById('sub');
    dom.lockPill = document.getElementById('lockPill');
    dom.lockText = document.getElementById('lockText');
    dom.dock = document.getElementById('dock');
    dom.bigBtn = document.getElementById('bigBtn');
    dom.wishBtn = document.getElementById('wishBtn');
    dom.hint = document.getElementById('hint');
    dom.toast = document.getElementById('toast');
    dom.wishLayer = document.getElementById('wishLayer');
    dom.wishPaper = document.getElementById('wishPaper');
    dom.wishInput = document.getElementById('wishInput');
    dom.wishCount = document.getElementById('wishCount');
    dom.wishCancel = document.getElementById('wishCancel');
    dom.wishSend = document.getElementById('wishSend');
    dom.wishClose = document.getElementById('wishClose');
  }

  function setupCanvas() {
    canvas = document.getElementById('sky');
    ctx = canvas.getContext('2d', { alpha: false });
    fxC = document.createElement('canvas');
    fxCtx = fxC.getContext('2d');
    bgCanvas = document.createElement('canvas');
    bgCtx = bgCanvas.getContext('2d');
  }

  function groundLineY() { return H * 0.68; }
  function groundBaseY() { return groundLineY() + Math.max(5, H * 0.012); }

  var moonPos = { x: 0, y: 0, r: 0 };

  /* 背景只画一次，之后每帧贴图，省掉大量渐变和山体的重复绘制。 */
  function buildBackground() {
    if (!bgCanvas || W <= 0 || H <= 0) return;
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    bgCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var g = bgCtx;
    var gy = groundLineY();
    var minSide = Math.min(W, H);

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    /* 天空 */
    var sky = g.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0.00, '#03040d');
    sky.addColorStop(0.34, '#060b1c');
    sky.addColorStop(0.68, '#0d172e');
    sky.addColorStop(0.90, '#1a1c34');
    sky.addColorStop(1.00, '#231c2f');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, gy);

    /* 地平线暖光：远处的小镇灯火 */
    var horizon = g.createRadialGradient(W * 0.54, gy, 0, W * 0.54, gy, Math.max(W, H) * 0.60);
    horizon.addColorStop(0, 'rgba(255, 154, 86, 0.16)');
    horizon.addColorStop(0.30, 'rgba(255, 120, 64, 0.075)');
    horizon.addColorStop(1, 'rgba(255, 80, 20, 0)');
    g.fillStyle = horizon;
    g.fillRect(0, gy - H * 0.40, W, H * 0.40);

    /* 一点蓝紫色的天幕变化 */
    var haze = g.createRadialGradient(W * 0.78, H * 0.10, 0, W * 0.78, H * 0.10, W * 0.58);
    haze.addColorStop(0, 'rgba(64, 82, 170, 0.11)');
    haze.addColorStop(0.55, 'rgba(44, 48, 120, 0.035)');
    haze.addColorStop(1, 'rgba(30, 30, 80, 0)');
    g.fillStyle = haze;
    g.fillRect(0, 0, W, gy);

    /* 月亮 */
    moonPos.x = W * 0.17;
    moonPos.y = H * 0.155;
    moonPos.r = clamp(minSide * 0.056, 18, 31);
    var mx = moonPos.x, my = moonPos.y, mr = moonPos.r;

    g.save();
    g.globalCompositeOperation = 'lighter';
    var moonGlow = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 5.2);
    moonGlow.addColorStop(0, 'rgba(208, 224, 255, 0.16)');
    moonGlow.addColorStop(0.28, 'rgba(176, 198, 255, 0.075)');
    moonGlow.addColorStop(0.62, 'rgba(120, 150, 230, 0.025)');
    moonGlow.addColorStop(1, 'rgba(90, 120, 220, 0)');
    g.fillStyle = moonGlow;
    g.beginPath();
    g.arc(mx, my, mr * 5.2, 0, TAU);
    g.fill();
    g.restore();

    var moonFill = g.createLinearGradient(mx - mr, my - mr, mx + mr * 0.5, my + mr);
    moonFill.addColorStop(0, '#fff9e9');
    moonFill.addColorStop(0.5, '#f2edd9');
    moonFill.addColorStop(1, '#cad6ed');
    g.fillStyle = moonFill;
    g.beginPath();
    g.arc(mx, my, mr, 0, TAU);
    g.fill();

    /* 月面上很轻的阴影，像旧纸 */
    g.save();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(140, 155, 190, 0.10)';
    g.beginPath();
    g.arc(mx - mr * 0.25, my - mr * 0.15, mr * 0.22, 0, TAU);
    g.arc(mx + mr * 0.28, my + mr * 0.22, mr * 0.15, 0, TAU);
    g.arc(mx + mr * 0.10, my - mr * 0.38, mr * 0.10, 0, TAU);
    g.fill();
    g.restore();

    /* 月亮旁边一缕很淡的云 */
    g.save();
    g.globalAlpha = 0.30;
    var cloud = g.createLinearGradient(W * 0.02, 0, W * 0.42, 0);
    cloud.addColorStop(0, 'rgba(110, 130, 190, 0)');
    cloud.addColorStop(0.45, 'rgba(130, 148, 202, 0.18)');
    cloud.addColorStop(1, 'rgba(110, 130, 190, 0)');
    g.fillStyle = cloud;
    g.beginPath();
    g.ellipse(W * 0.22, my + mr * 1.35, W * 0.22, mr * 0.32, -0.12, 0, TAU);
    g.fill();
    g.restore();

    /* 远山，两层 */
    drawRidge(g, gy + 1, H * 0.085, '#0a1120', 0.4, 0.95);
    drawRidge(g, gy + 1, H * 0.12, '#080d19', 1.9, 0.95);

    /* 雪地 */
    var snow = g.createLinearGradient(0, gy, 0, H);
    snow.addColorStop(0.00, '#1a2840');
    snow.addColorStop(0.18, '#141f34');
    snow.addColorStop(0.48, '#0c1324');
    snow.addColorStop(0.78, '#070b15');
    snow.addColorStop(1.00, '#04060c');
    g.fillStyle = snow;
    g.fillRect(0, gy, W, H - gy);

    /* 雪地顶面起伏与月光边线 */
    g.beginPath();
    g.moveTo(0, gy + 8);
    var waves = Math.max(5, Math.round(W / 90));
    for (var i = 0; i <= waves; i++) {
      var x = (W / waves) * i;
      var y = gy + 3 + Math.sin(i * 0.9 + 1.2) * (H * 0.0045);
      g.lineTo(x, y);
    }
    g.lineTo(W, H * 0.76);
    g.lineTo(0, H * 0.76);
    g.closePath();
    var topSnow = g.createLinearGradient(0, gy, 0, H * 0.80);
    topSnow.addColorStop(0, 'rgba(156, 189, 245, 0.16)');
    topSnow.addColorStop(0.25, 'rgba(108, 142, 208, 0.07)');
    topSnow.addColorStop(1, 'rgba(30, 46, 80, 0)');
    g.fillStyle = topSnow;
    g.fill();

    g.beginPath();
    for (var j = 0; j <= waves; j++) {
      var xx = (W / waves) * j;
      var yy = gy + 3 + Math.sin(j * 0.9 + 1.2) * (H * 0.0045);
      if (j === 0) g.moveTo(xx, yy);
      else g.lineTo(xx, yy);
    }
    g.strokeStyle = 'rgba(180, 208, 255, 0.16)';
    g.lineWidth = 1;
    g.stroke();

    /* 雪面上零星的亮晶 */
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 70; k++) {
      var sx = ((k * 0.618033 + 0.13) % 1) * W;
      var sy = gy + H * 0.02 + ((k * 0.389 + 0.07) % 1) * (H * 0.28);
      var sa = 0.035 + ((k * 0.271) % 1) * 0.075;
      g.fillStyle = 'rgba(210, 228, 255, ' + sa.toFixed(3) + ')';
      g.fillRect(sx, sy, 1.1, 1.1);
    }
    g.restore();

    /* 远处人家的小灯，像一小把撒在雪线上的金屑 */
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (var n = 0; n < 17; n++) {
      var lx = W * (0.08 + ((n * 0.537 + 0.11) % 0.84));
      var ly = gy - H * (0.006 + ((n * 0.29 + 0.05) % 0.045));
      var lr = 1.0 + ((n * 0.31) % 1) * 1.9;
      var lg = g.createRadialGradient(lx, ly, 0, lx, ly, lr * 4.2);
      lg.addColorStop(0, 'rgba(255, 205, 130, 0.90)');
      lg.addColorStop(0.32, 'rgba(255, 158, 80, 0.32)');
      lg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      g.fillStyle = lg;
      g.beginPath();
      g.arc(lx, ly, lr * 4.2, 0, TAU);
      g.fill();
    }
    g.restore();

    /* 暗角，把视线收在中间 */
    var vignette = g.createRadialGradient(
      W * 0.5, H * 0.46, Math.min(W, H) * 0.18,
      W * 0.5, H * 0.46, Math.max(W, H) * 0.76
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(0.72, 'rgba(0, 0, 0, 0.16)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.46)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, W, H);
  }

  function drawRidge(g, baseline, height, color, phase, alpha) {
    var peaks = Math.max(5, Math.round(W / 82));
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, baseline);
    for (var i = 0; i <= peaks; i++) {
      var x = (W / peaks) * i;
      var y = baseline - Math.abs(Math.sin(i * 0.78 + phase)) * height
                  - Math.sin(i * 0.27 + phase * 1.7) * height * 0.16;
      g.lineTo(x, y);
    }
    g.lineTo(W, baseline);
    g.closePath();
    g.fill();
    g.restore();
  }

  function initStars() {
    stars.length = 0;
    var count = Math.round(clamp((W * H) / 6500, 90, 220));
    var palette = ['#ffffff', '#dbe7ff', '#cfe0ff', '#ffe9c4', '#b8ccff'];
    for (var i = 0; i < count; i++) {
      var big = Math.random() < 0.085;
      stars.push({
        x: Math.random(),
        y: Math.random() * 0.63,
        r: big ? (1.15 + Math.random() * 0.85) : (0.32 + Math.random() * 0.72),
        ph: Math.random() * TAU,
        sp: 0.55 + Math.random() * 1.8,
        sp2: 1.7 + Math.random() * 2.5,
        base: big ? (0.48 + Math.random() * 0.30) : (0.10 + Math.random() * 0.24),
        color: palette[Math.floor(Math.random() * palette.length)],
        bright: big
      });
    }
  }

  function drawStars(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = s.x * W, y = s.y * H;
      var dx = x - moonPos.x, dy = y - moonPos.y;
      if (dx * dx + dy * dy < moonPos.r * moonPos.r * 1.15) continue;

      var tw = 0.56 + 0.44 * Math.sin(t * s.sp + s.ph) + 0.11 * Math.sin(t * s.sp2 + s.ph * 1.7);
      tw = clamp(tw, 0.12, 1.15);
      var alpha = s.base * tw;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, TAU);
      ctx.fill();
      if (s.bright) {
        var len = s.r * 6 * (0.7 + 0.3 * tw);
        ctx.globalAlpha = alpha * 0.52;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.lineTo(x + len, y);
        ctx.moveTo(x, y - len);
        ctx.lineTo(x, y + len);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.15;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x, y, s.r * 3.1, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawMeteors(t, dt) {
    if (t > nextMeteor) {
      nextMeteor = t + 4.2 + Math.random() * 6.0;
      var fromLeft = Math.random() < 0.65;
      var angle = fromLeft
        ? (PI * 0.25 + Math.random() * PI * 0.15)
        : (PI * 0.60 + Math.random() * PI * 0.15);
      var startX = fromLeft
        ? W * (0.02 + Math.random() * 0.35)
        : W * (0.63 + Math.random() * 0.35);
      var startY = H * (0.02 + Math.random() * 0.12);
      var speed = Math.max(460, W * 1.0);
      meteors.push({
        x: startX, y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.65 + Math.random() * 0.35,
        len: Math.max(46, W * 0.11)
      });
    }
    if (!meteors.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = meteors.length - 1; i >= 0; i--) {
      var m = meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= m.decay * dt;
      if (m.life <= 0 || m.x < -80 || m.x > W + 80 || m.y > groundLineY()) {
        meteors.splice(i, 1);
        continue;
      }
      var a = clamp(m.life, 0, 1);
      var mag = Math.sqrt(m.vx * m.vx + m.vy * m.vy) || 1;
      var nx = m.vx / mag, ny = m.vy / mag;
      var tailX = m.x - nx * m.len, tailY = m.y - ny * m.len;
      var gr = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      gr.addColorStop(0, 'rgba(255, 255, 255, ' + (a * 0.90) + ')');
      gr.addColorStop(0.35, 'rgba(200, 225, 255, ' + (a * 0.45) + ')');
      gr.addColorStop(1, 'rgba(200, 225, 255, 0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = gr;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function initSnow() {
    snowflakes.length = 0;
    var count = Math.round(clamp((W * H) / 6200, 62, 128));
    for (var i = 0; i < count; i++) {
      snowflakes.push({
        x: Math.random(),
        y: Math.random(),
        depth: 0.30 + Math.random() * 0.70,
        r: 0.55 + Math.random() * 1.65,
        sp: 0.018 + Math.random() * 0.050,
        drift: rand(-0.012, 0.022),
        ph: Math.random() * TAU,
        sw: 0.35 + Math.random() * 0.75,
        alpha: 0.13 + Math.random() * 0.42
      });
    }
  }

  function updateSnow(dt, t) {
    for (var i = 0; i < snowflakes.length; i++) {
      var f = snowflakes[i];
      f.y += f.sp * f.depth * dt;
      f.x += (f.drift + Math.sin(t * f.sw + f.ph) * 0.0075) * dt;
      if (f.y > 1.03) {
        f.y = -0.03;
        f.x = Math.random();
      }
      if (f.x > 1.04) f.x = -0.04;
      if (f.x < -0.04) f.x = 1.04;
    }
  }

  function drawSnow(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (var i = 0; i < snowflakes.length; i++) {
      var f = snowflakes[i];
      var x = f.x * W;
      var y = f.y * H;
      var tw = 0.80 + 0.20 * Math.sin(t * f.sw * 1.4 + f.ph);
      ctx.globalAlpha = f.alpha * (0.55 + f.depth * 0.45) * tw;
      ctx.fillStyle = f.depth > 0.72 ? '#eaf2ff' : '#cbd9f5';
      ctx.beginPath();
      ctx.arc(x, y, f.r * (0.55 + f.depth * 0.55), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /* 尺寸与刷新 */
  var resizeTimer = 0;
  var resizeDeferred = false;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    var rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);

    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#04050c';
    ctx.fillRect(0, 0, W, H);

    fxC.width = canvas.width;
    fxC.height = canvas.height;
    fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);

    document.body.classList.toggle('landscape', W > H);

    if (stars.length === 0) initStars();
    if (snowflakes.length === 0) initSnow();
    buildBackground();
  }

  function requestResize() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      if (dom.wishLayer && dom.wishLayer.classList.contains('open')) {
        resizeDeferred = true;
        return;
      }
      resize();
    }, 120);
  }

  function flushDeferredResize() {
    if (!resizeDeferred) return;
    if (dom.wishLayer && dom.wishLayer.classList.contains('open')) return;
    resizeDeferred = false;
    resize();
  }

  /* ============================================================
     05. 升空的火球 / 流星
     ------------------------------------------------------------
     没有地上的烟花筒和火把了。
     大烟花和愿望烟花只让一颗火球从画面下方升上去，
     到天空里再开火。
     ============================================================ */

  function spawnFireball(o) {
    fireballs.push({
      x: o.startX, y: o.startY,
      startX: o.startX, startY: o.startY,
      endX: o.endX, endY: o.endY,
      t: 0,
      dur: o.dur || 2.0,
      size: o.size || Math.max(26, H * 0.044),
      trailAccum: 0,
      onArrive: o.onArrive || null,
      tint: o.tint || 'gold'
    });
  }

  function updateFireballs(dt) {
    for (var i = fireballs.length - 1; i >= 0; i--) {
      var fb = fireballs[i];
      fb.t += dt / fb.dur;
      var p = Math.min(1, fb.t);
      var e;
      if (p < 0.5) e = 2 * p * p;
      else e = 1 - Math.pow(-2 * p + 2, 2) / 2;
      fb.x = fb.startX + (fb.endX - fb.startX) * e;
      fb.y = fb.startY + (fb.endY - fb.startY) * e;

      fb.trailAccum += dt;
      while (fb.trailAccum > 0.014) {
        fb.trailAccum -= 0.014;
        for (var j = 0; j < 2; j++) {
          var ox = fb.x + rand(-1, 1) * fb.size * 0.40;
          var oy = fb.y + rand(-1, 1) * fb.size * 0.40;
          var spark = {
            mode: 0,
            x: ox, y: oy, px: ox, py: oy,
            vx: rand(-1.1, 1.1),
            vy: 1.2 + Math.random() * 2.8,
            life: 1,
            decay: 0.018 + Math.random() * 0.014,
            size: 2 + Math.random() * 3.6,
            hue: 35 + Math.random() * 22,
            sat: 100,
            light: 62 + Math.random() * 25,
            grav: 0.025
          };
          if (fb.tint === 'wish') {
            spark.hue = 42 + Math.random() * 12;
            spark.light = 72 + Math.random() * 18;
            spark.size = 1.4 + Math.random() * 2.6;
          }
          sparks.push(spark);
        }
      }

      if (p >= 1) {
        fireballs.splice(i, 1);
        if (fb.onArrive) fb.onArrive();
      }
    }
  }

  function drawFireballs() {
    if (!fireballs.length) return;
    fxCtx.save();
    fxCtx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < fireballs.length; i++) {
      var fb = fireballs[i];
      var flicker = 0.9 + Math.sin(elapsed * 15) * 0.1;
      var coreSize = fb.size * flicker;
      var warmMid = fb.tint === 'wish' ? 'rgba(255, 190, 140, 0.55)'
                                      : 'rgba(255, 130, 50, 0.22)';
      var warmCore = fb.tint === 'wish' ? 'rgba(255, 255, 240, 1)'
                                       : 'rgba(255, 245, 200, 1)';

      var haloR = coreSize * 4.2;
      var hg = fxCtx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, haloR);
      hg.addColorStop(0, 'rgba(255, 210, 120, ' + (fb.tint === 'wish' ? 0.38 : 0.55) + ')');
      hg.addColorStop(0.35, warmMid);
      hg.addColorStop(1, 'rgba(255, 60, 0, 0)');
      fxCtx.fillStyle = hg;
      fxCtx.beginPath();
      fxCtx.arc(fb.x, fb.y, haloR, 0, TAU);
      fxCtx.fill();

      var midR = coreSize * 1.75;
      var mg = fxCtx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, midR);
      mg.addColorStop(0, warmCore);
      mg.addColorStop(0.5, warmMid);
      mg.addColorStop(1, 'rgba(255, 90, 20, 0)');
      fxCtx.fillStyle = mg;
      fxCtx.beginPath();
      fxCtx.arc(fb.x, fb.y, midR, 0, TAU);
      fxCtx.fill();

      var cg = fxCtx.createRadialGradient(
        fb.x - coreSize * 0.25, fb.y - coreSize * 0.25, 0,
        fb.x, fb.y, coreSize
      );
      cg.addColorStop(0, 'rgba(255, 255, 255, 1)');
      cg.addColorStop(0.35, warmCore);
      cg.addColorStop(0.7, 'rgba(255, 190, 90, 1)');
      cg.addColorStop(1, 'rgba(255, 110, 30, 0.75)');
      fxCtx.fillStyle = cg;
      fxCtx.beginPath();
      fxCtx.arc(fb.x, fb.y, coreSize, 0, TAU);
      fxCtx.fill();
    }
    fxCtx.restore();
  }

  /* ============================================================
     06. 普通烟花：火箭、花型、粒子更新
     ============================================================ */

  /* 普通烟花的类型池。雪人 / 柠檬主题占一半以上，经典花型也尽量多。 */
  var ORDINARY_TYPES = [
    'lemon', 'snowman', 'lemonSlice', 'snowmanHat', 'lemonFizz', 'snowCrystal',
    'lemon', 'snowman', 'lemonSlice', 'snowmanHat', 'lemonFizz', 'snowCrystal',
    'lemon', 'snowman',
    'peony', 'peony', 'willow', 'willow', 'ring', 'ring',
    'double', 'sparkle', 'sparkle', 'chrysanthemum', 'chrysanthemum',
    'palm', 'fan', 'crossette', 'strobe', 'willow'
  ];
  var typeBag = [];

  function pickTypeFromBag() {
    if (typeBag.length === 0) {
      typeBag = ORDINARY_TYPES.slice();
      shuffle(typeBag);
    }
    return typeBag.pop();
  }

  function panFor(x) {
    return clamp((x / Math.max(1, W)) * 2 - 1, -0.8, 0.8);
  }

  function launchRocket(x, y, type, hue, strength) {
    var startY = groundBaseY();
    var startX = x + rand(-1, 1) * Math.min(W * 0.06, 30);
    startX = clamp(startX, W * 0.05, W * 0.95);
    if (hue == null) hue = FIREWORK_HUES[Math.floor(Math.random() * FIREWORK_HUES.length)];
    var targetY = Math.max(H * 0.06, Math.min(groundLineY() - 24, y));
    var st = strength == null ? 0.62 : strength;

    rockets.push({
      sx: startX, sy: startY,
      x: startX, y: startY, px: startX, py: startY,
      tx: x, ty: targetY, t: 0,
      dur: 0.75 + Math.random() * 0.45,
      hue: hue,
      type: type || pickTypeFromBag(),
      size: Math.max(1.4, H * 0.003),
      wob: Math.random() * TAU,
      strength: st
    });

    Sound.launch(panFor(startX), st);
  }

  function launchRandomFireworkAt(x, y, strength) {
    var type = pickTypeFromBag();
    var px = clamp(x, W * 0.08, W * 0.92);
    var py = clamp(y, H * 0.08, groundLineY() - 30);
    launchRocket(px, py, type, null, strength == null ? 0.68 : strength);
  }

  function updateRockets(k, dt) {
    if (!rockets.length) return;
    fxCtx.save();
    fxCtx.globalCompositeOperation = 'lighter';
    fxCtx.globalAlpha = 1;

    for (var i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i];
      r.t += dt / r.dur;
      var p = Math.min(1, r.t);
      var e = 1 - Math.pow(1 - p, 2.2);
      r.px = r.x;
      r.py = r.y;
      r.x = r.sx + (r.tx - r.sx) * p + Math.sin(p * 8 + r.wob) * 3 * p;
      r.y = r.sy + (r.ty - r.sy) * e;

      if (p >= 1) {
        rockets.splice(i, 1);
        explodeFirework(r.type, r.tx, r.ty, r.hue, r.strength);
        continue;
      }

      fxCtx.strokeStyle = 'hsl(' + (r.hue | 0) + ', 100%, 85%)';
      fxCtx.globalAlpha = 0.78;
      fxCtx.lineWidth = r.size * 0.9;
      fxCtx.beginPath();
      fxCtx.moveTo(r.px, r.py);
      fxCtx.lineTo(r.x, r.y);
      fxCtx.stroke();

      fxCtx.globalAlpha = 1;
      fxCtx.fillStyle = 'hsl(' + (r.hue | 0) + ', 100%, 92%)';
      fxCtx.beginPath();
      fxCtx.arc(r.x, r.y, r.size * 1.3, 0, TAU);
      fxCtx.fill();
    }

    fxCtx.restore();
  }

  function explodeFirework(type, x, y, hue, strength) {
    var st = strength == null ? 0.62 : strength;
    Sound.explode(type, panFor(x), st);

    if (type === 'lemon') { spawnLemon(x, y); return; }
    if (type === 'lemonSlice') { spawnLemonSlice(x, y); return; }
    if (type === 'lemonFizz') { explodeLemonFizz(x, y, hue); return; }
    if (type === 'snowman') { spawnSnowman(x, y); return; }
    if (type === 'snowmanHat') { spawnSnowmanHat(x, y); return; }
    if (type === 'snowCrystal') { spawnSnowCrystal(x, y); return; }
    if (type === 'double') {
      explodePeony(x, y, hue, 1.0);
      explodePeony(x, y, (hue + 180) % 360, 0.55);
      return;
    }
    if (type === 'willow') { explodeWillow(x, y, hue); return; }
    if (type === 'ring') { explodeRing(x, y, hue); return; }
    if (type === 'sparkle') { explodeSparkle(x, y); return; }
    if (type === 'chrysanthemum') { explodeChrysanthemum(x, y, hue); return; }
    if (type === 'palm') { explodePalm(x, y, hue); return; }
    if (type === 'fan') { explodeFan(x, y, hue); return; }
    if (type === 'crossette') { explodeCrossette(x, y, hue); return; }
    if (type === 'strobe') { explodeStrobe(x, y, hue); return; }
    explodePeony(x, y, hue, 1.0);
  }

  function explodePeony(x, y, hue, scale) {
    var n = Math.floor((74 + Math.random() * 38) * (0.6 + 0.4 * scale));
    var power = Math.max(2.2, H * 0.0085) * scale;
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU + Math.random() * 0.12;
      var sp = power * (0.35 + Math.random() * 0.75);
      var h2 = hue + rand(-15, 15);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.0085 + Math.random() * 0.010,
        size: Math.max(1.1, H * 0.0025) * (0.6 + Math.random() * 0.8),
        hue: h2, sat: 100, light: 62 + Math.random() * 22,
        grav: 0.028,
        twinkle: Math.random() < 0.24,
        twSpeed: 12 + Math.random() * 14,
        twPhase: Math.random() * TAU
      });
    }
    /* 中间再点一小簇白芯，层次更足 */
    var core = Math.floor(12 + Math.random() * 8);
    for (var c = 0; c < core; c++) {
      var ca = Math.random() * TAU;
      var cs = power * (0.08 + Math.random() * 0.20);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ca) * cs,
        vy: Math.sin(ca) * cs,
        life: 1,
        decay: 0.020 + Math.random() * 0.014,
        size: Math.max(1.4, H * 0.0030) * (0.6 + Math.random() * 0.4),
        hue: 48, sat: 35, light: 94,
        grav: 0.010
      });
    }
  }

  function explodeWillow(x, y, hue) {
    var n = 72 + Math.floor(Math.random() * 28);
    var power = Math.max(2.0, H * 0.0075);
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU + Math.random() * 0.20;
      var sp = power * (0.45 + Math.random() * 0.60);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - power * 0.25,
        life: 1,
        decay: 0.0042 + Math.random() * 0.0042,
        size: Math.max(1.2, H * 0.0028) * (0.7 + Math.random() * 0.7),
        hue: 42 + rand(-7, 7), sat: 100,
        light: 62 + Math.random() * 24,
        grav: 0.065,
        twinkle: Math.random() < 0.18,
        twSpeed: 8 + Math.random() * 8,
        twPhase: Math.random() * TAU
      });
    }
  }

  function explodeRing(x, y, hue) {
    var n = 74;
    var power = Math.max(2.4, H * 0.0095);
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU;
      var sp = power * (0.92 + Math.random() * 0.16);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.010 + Math.random() * 0.006,
        size: Math.max(1.1, H * 0.0026) * (0.8 + Math.random() * 0.5),
        hue: hue + rand(-8, 8), sat: 100,
        light: 66 + Math.random() * 20,
        grav: 0.012,
        twinkle: Math.random() < 0.15,
        twSpeed: 14 + Math.random() * 10,
        twPhase: Math.random() * TAU
      });
    }
    /* 散出去的一圈小碎星，让圆环不那么规整 */
    var extra = 18;
    for (var j = 0; j < extra; j++) {
      var a2 = (j / extra) * TAU + 0.11;
      var s2 = power * (1.18 + Math.random() * 0.26);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(a2) * s2,
        vy: Math.sin(a2) * s2,
        life: 1,
        decay: 0.018 + Math.random() * 0.010,
        size: Math.max(1.0, H * 0.0022) * (0.7 + Math.random() * 0.5),
        hue: (hue + 180) % 360, sat: 60,
        light: 82 + Math.random() * 12,
        grav: 0.015
      });
    }
  }

  function explodeSparkle(x, y) {
    var n = 112;
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * TAU;
      var sp = Math.max(1.2, H * 0.0042) * (0.30 + Math.random() * 0.95);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.0055 + Math.random() * 0.006,
        size: Math.max(0.9, H * 0.0019) * (0.55 + Math.random() * 0.9),
        hue: 44 + rand(-6, 8),
        sat: 72 + Math.random() * 28,
        light: 78 + Math.random() * 16,
        grav: 0.014,
        twinkle: Math.random() < 0.55,
        twSpeed: 11 + Math.random() * 14,
        twPhase: Math.random() * TAU
      });
    }
  }

  function explodeChrysanthemum(x, y, hue) {
    var power = Math.max(2.1, H * 0.0082);
    var i, ang, sp;

    /* 三层花瓣：越外越亮、越细，越长 */
    var layers = [
      { n: 64, k: 1.00, decay: 0.0045, size: 1.05, light: 66 },
      { n: 46, k: 0.70, decay: 0.0060, size: 0.90, light: 78 },
      { n: 26, k: 0.38, decay: 0.0085, size: 0.72, light: 92 }
    ];
    for (var li = 0; li < layers.length; li++) {
      var L = layers[li];
      for (i = 0; i < L.n; i++) {
        ang = (i / L.n) * TAU + rand(-0.06, 0.06) + li * 0.23;
        sp = power * L.k * (0.82 + Math.random() * 0.34);
        sparks.push({
          mode: 0,
          x: x, y: y, px: x, py: y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          life: 1,
          decay: L.decay + Math.random() * 0.0025,
          size: Math.max(1.2, H * 0.0027) * L.size * (0.75 + Math.random() * 0.45),
          hue: hue + rand(-12, 12) + li * 14,
          sat: 100,
          light: L.light + Math.random() * 12,
          grav: 0.042 + li * 0.008,
          twinkle: Math.random() < 0.22,
          twSpeed: 9 + Math.random() * 9,
          twPhase: Math.random() * TAU
        });
      }
    }
    /* 花心 */
    for (i = 0; i < 18; i++) {
      ang = Math.random() * TAU;
      sp = power * (0.12 + Math.random() * 0.18);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.016 + Math.random() * 0.01,
        size: Math.max(1.2, H * 0.0024) * (0.6 + Math.random() * 0.5),
        hue: 48, sat: 35, light: 95,
        grav: 0.012
      });
    }
  }

  function explodePalm(x, y, hue) {
    var power = Math.max(2.0, H * 0.0078);
    var i, ang, sp;
    /* 掌心的金色叶子：向上、长尾、慢慢垂落 */
    for (i = 0; i < 46; i++) {
      ang = -PI + 0.16 + ((i + rand(-0.35, 0.35)) / 46) * (PI - 0.32);
      sp = power * (0.55 + Math.random() * 0.62);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp * 0.90,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.0040 + Math.random() * 0.0024,
        size: Math.max(1.6, H * 0.0034) * (0.72 + Math.random() * 0.62),
        hue: 42 + rand(-6, 8),
        sat: 100,
        light: 62 + Math.random() * 24,
        grav: 0.068,
        twinkle: Math.random() < 0.16,
        twSpeed: 7 + Math.random() * 8,
        twPhase: Math.random() * TAU
      });
    }
    /* 下方零星的碎金 */
    for (i = 0; i < 22; i++) {
      ang = rand(0.1, PI - 0.1);
      sp = power * (0.25 + Math.random() * 0.45);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.011 + Math.random() * 0.006,
        size: Math.max(1.0, H * 0.0022) * (0.6 + Math.random() * 0.5),
        hue: hue + rand(-8, 8), sat: 100,
        light: 70 + Math.random() * 20,
        grav: 0.05
      });
    }
  }

  function explodeFan(x, y, hue) {
    var power = Math.max(2.0, H * 0.0082);
    var i, ang, sp;
    /* 向上的扇形 */
    for (i = 0; i < 70; i++) {
      ang = -PI * 0.96 + (i / 69) * (PI * 0.92) + rand(-0.025, 0.025);
      sp = power * (0.58 + Math.random() * 0.42);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.008 + Math.random() * 0.006,
        size: Math.max(1.2, H * 0.0026) * (0.65 + Math.random() * 0.7),
        hue: hue + rand(-8, 10), sat: 100,
        light: 64 + Math.random() * 24,
        grav: 0.036,
        twinkle: Math.random() < 0.24,
        twSpeed: 12 + Math.random() * 12,
        twPhase: Math.random() * TAU
      });
    }
    /* 扇骨 */
    for (i = 0; i < 14; i++) {
      ang = -PI * 0.90 + (i / 13) * (PI * 0.80);
      sp = power * 0.95;
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.006 + Math.random() * 0.003,
        size: Math.max(1.4, H * 0.0030),
        hue: 48, sat: 30, light: 95,
        grav: 0.020
      });
    }
  }

  function miniBurst(x, y, hue, power) {
    var n = 24;
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU + Math.random() * 0.2;
      var sp = power * (0.45 + Math.random() * 0.75);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.014 + Math.random() * 0.010,
        size: Math.max(1.1, H * 0.0024) * (0.65 + Math.random() * 0.6),
        hue: hue + rand(-12, 12), sat: 100,
        light: 76 + Math.random() * 16,
        grav: 0.030,
        twinkle: Math.random() < 0.3,
        twSpeed: 16 + Math.random() * 14,
        twPhase: Math.random() * TAU
      });
    }
  }

  function explodeCrossette(x, y, hue) {
    var power = Math.max(1.9, H * 0.0072);
    var clusters = 7;
    var i, ang;

    /* 先炸开七颗亮星，再在它们飞出去的位置各自开一朵小花 */
    for (i = 0; i < clusters; i++) {
      ang = (i / clusters) * TAU + 0.18;
      var sp = power * (0.78 + Math.random() * 0.16);
      for (var j = 0; j < 4; j++) {
        sparks.push({
          mode: 0,
          x: x, y: y, px: x, py: y,
          vx: Math.cos(ang + rand(-0.04, 0.04)) * sp * (0.94 + j * 0.04),
          vy: Math.sin(ang + rand(-0.04, 0.04)) * sp * (0.94 + j * 0.04),
          life: 1,
          decay: 0.012 + Math.random() * 0.004,
          size: Math.max(1.4, H * 0.0032) * (0.9 + Math.random() * 0.4),
          hue: 46 + rand(-10, 10), sat: 90,
          light: 82 + Math.random() * 12,
          grav: 0.026
        });
      }
      (function (a, dist, index) {
        setTimeout(function () {
          if (document.hidden) return;
          miniBurst(x + Math.cos(a) * dist, y + Math.sin(a) * dist,
                    (hue + index * 37) % 360, power * 0.34);
        }, 330 + index * 18);
      })(ang, power * 1.15, i);
    }
  }

  function explodeStrobe(x, y, hue) {
    var n = 118;
    var power = Math.max(1.8, H * 0.0060);
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * TAU;
      var sp = power * (0.25 + Math.random() * 0.95);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 1,
        decay: 0.0050 + Math.random() * 0.0080,
        size: Math.max(1.1, H * 0.0026) * (0.55 + Math.random() * 0.9),
        hue: 45 + rand(-8, 12),
        sat: 25 + Math.random() * 65,
        light: 86 + Math.random() * 12,
        grav: 0.011,
        twinkle: Math.random() < 0.92,
        twSpeed: 24 + Math.random() * 22,
        twPhase: Math.random() * TAU
      });
    }
  }

  function explodeLemonFizz(x, y, hue) {
    var power = Math.max(1.9, H * 0.0070);
    var i, ang, sp;
    for (i = 0; i < 70; i++) {
      ang = (i / 70) * TAU + rand(-0.1, 0.1);
      sp = power * (0.35 + Math.random() * 0.75);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 0.25,
        life: 1,
        decay: 0.010 + Math.random() * 0.008,
        size: Math.max(1.1, H * 0.0025) * (0.65 + Math.random() * 0.6),
        hue: 48 + rand(-5, 5), sat: 100,
        light: 64 + Math.random() * 22,
        grav: 0.030,
        twinkle: Math.random() < 0.36,
        twSpeed: 10 + Math.random() * 10,
        twPhase: Math.random() * TAU
      });
    }
    for (i = 0; i < 32; i++) {
      ang = Math.random() * TAU;
      sp = power * (0.25 + Math.random() * 0.5);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 0.45,
        life: 1,
        decay: 0.014 + Math.random() * 0.008,
        size: Math.max(1.0, H * 0.0022) * (0.5 + Math.random() * 0.5),
        hue: 132 + rand(-8, 8), sat: 78,
        light: 64 + Math.random() * 16,
        grav: 0.018
      });
    }
    for (i = 0; i < 24; i++) {
      ang = Math.random() * TAU;
      sp = power * (0.18 + Math.random() * 0.36);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.55,
        life: 1,
        decay: 0.010 + Math.random() * 0.008,
        size: Math.max(1.2, H * 0.0032) * (0.6 + Math.random() * 0.5),
        hue: 50, sat: 40, light: 96,
        grav: 0.010
      });
    }
  }

  function pushShapeSpark(ox, oy, tx, ty, opt) {
    var a = Math.random() * TAU;
    var r = Math.random() * (opt.spread || 0);
    sparks.push({
      mode: 1,
      sx: ox, sy: oy,
      tx: tx + Math.cos(a) * r,
      ty: ty + Math.sin(a) * r,
      x: ox, y: oy, px: ox, py: oy,
      prog: 0,
      speed: opt.speed || 1.15,
      life: 1,
      size: opt.size,
      hue: opt.hue, sat: opt.sat, light: opt.light,
      fadeStart: opt.fadeStart != null ? opt.fadeStart : 0.72,
      fadeEnd: opt.fadeEnd != null ? opt.fadeEnd : 1.52
    });
  }

  function spawnLemon(x, y) {
    var scale = Math.max(0.92, H * 0.00112);
    var baseSize = Math.max(1.0, H * 0.0024);
    var FADE = { fadeStart: 0.72, fadeEnd: 1.52 };

    function P(px, py, hue, sat, light, sizeMul, spread) {
      pushShapeSpark(x, y, x + (px - 70) * scale, y + (py - 66) * scale, {
        speed: 1.02 + Math.random() * 0.28,
        size: baseSize * (sizeMul == null ? 0.85 : sizeMul) * (0.75 + Math.random() * 0.35),
        hue: hue, sat: sat, light: light,
        spread: (spread == null ? 1.4 : spread) * scale,
        fadeStart: FADE.fadeStart, fadeEnd: FADE.fadeEnd
      });
    }

    var i, j, ang, rad, ox, oy;

    /* 果肉的底色：一点点填满，后面才看得清五官 */
    for (i = 0; i < 82; i++) {
      var fa = Math.random() * TAU;
      var fr = Math.sqrt(Math.random()) * 0.78;
      P(70 + Math.cos(fa) * 46 * fr, 66 + Math.sin(fa) * 43 * fr,
        48 + rand(-5, 6), 100, 52 + Math.random() * 16, 0.55, 1.0);
    }

    /* 外圈果皮 */
    for (i = 0; i < 62; i++) {
      ang = (i / 62) * TAU;
      P(70 + Math.cos(ang) * 46, 66 + Math.sin(ang) * 43,
        49 + rand(-4, 4), 100, 68 + Math.random() * 14, 1.05, 0.9);
    }
    /* 白色内皮 */
    for (i = 0; i < 42; i++) {
      ang = (i / 42) * TAU;
      P(70 + Math.cos(ang) * 41.5, 66 + Math.sin(ang) * 39.5,
        48, 30, 93, 0.82, 0.7);
    }
    /* 果瓣的八条筋 */
    for (i = 0; i < 8; i++) {
      ang = (i / 8) * TAU + PI / 8;
      for (j = 1; j <= 4; j++) {
        rad = (j / 5) * 38;
        P(70 + Math.cos(ang) * rad, 66 + Math.sin(ang) * rad,
          52, 52, 92, 0.68, 0.55);
      }
    }

    /* 两只小眼睛（深色，会被单独用普通混合画出来） */
    var lensL = [[53, 58], [61, 56], [69, 59], [67, 64], [59, 66], [54, 63], [58, 60], [63, 60]];
    var lensR = [[71, 58], [79, 56], [87, 59], [85, 64], [77, 66], [72, 63], [76, 60], [81, 60]];
    for (i = 0; i < lensL.length; i++) P(lensL[i][0], lensL[i][1], 0, 0, 7, 1.15, 0.2);
    for (i = 0; i < lensR.length; i++) P(lensR[i][0], lensR[i][1], 0, 0, 7, 1.15, 0.2);
    P(70, 58, 0, 0, 7, 0.85, 0.1);
    P(51, 57.5, 0, 0, 7, 0.85, 0.1);
    P(89, 57.5, 0, 0, 7, 0.85, 0.1);

    /* 嘴 */
    var mouthPts = [
      [67, 71], [70, 71.5], [72.5, 73.5], [71, 76], [67.5, 77],
      [70.5, 78], [73, 80], [71.5, 83], [67, 84]
    ];
    for (i = 0; i < mouthPts.length; i++) P(mouthPts[i][0], mouthPts[i][1], 0, 0, 9, 0.92, 0.1);

    /* 腮红 */
    var blushPts = [[48, 74], [92, 74]];
    for (i = 0; i < 2; i++) {
      for (j = 0; j < 6; j++) {
        ang = (j / 6) * TAU;
        P(blushPts[i][0] + Math.cos(ang) * 4.5, blushPts[i][1] + Math.sin(ang) * 4.5,
          335, 75, 74, 0.82, 0.3);
      }
    }

    /* 高光 */
    P(58, 48, 50, 45, 96, 0.95, 0.2);
    P(63, 46, 50, 40, 97, 0.75, 0.2);

    /* 顶上的两片叶 */
    var leaf1 = [[100, 25], [110, 15], [117, 15], [113, 28], [103, 34]];
    var leaf2 = [[106, 39], [116, 32], [125, 34], [118, 41], [108, 43]];
    for (i = 0; i < leaf1.length; i++) P(leaf1[i][0], leaf1[i][1], 135, 78, 50, 0.95, 0.4);
    for (i = 0; i < leaf2.length; i++) P(leaf2[i][0], leaf2[i][1], 138, 72, 46, 0.90, 0.4);

    /* 外围的几粒金粉，像榨汁时溅出来的光 */
    for (i = 0; i < 12; i++) {
      ang = Math.random() * TAU;
      rad = 55 + Math.random() * 22;
      P(70 + Math.cos(ang) * rad, 66 + Math.sin(ang) * rad * 0.9,
        45, 90, 76, 0.50, 1.0);
    }
  }

  function spawnSnowman(x, y, withHat) {
    var scale = Math.max(2.0, H * 0.0042);
    var R = 11 * scale;
    var bodyCY = y + R * 0.55;
    var headCY = y - R * 0.85;
    var bodyRX = R * 0.95;
    var bodyRY = R * 0.92;
    var headRX = R * 0.62;
    var headRY = R * 0.58;
    var baseSize = Math.max(1.0, H * 0.0025);
    var FADE = { fadeStart: 0.74, fadeEnd: 1.56 };

    function P(px, py, hue, sat, light, sizeMul, spread) {
      pushShapeSpark(x, y, px, py, {
        speed: 1.00 + Math.random() * 0.28,
        size: baseSize * (sizeMul == null ? 0.85 : sizeMul) * (0.75 + Math.random() * 0.35),
        hue: hue, sat: sat, light: light,
        spread: spread == null ? R * 0.04 : spread,
        fadeStart: FADE.fadeStart, fadeEnd: FADE.fadeEnd
      });
    }

    var i, t;

    /* 先把身体和脸填出一点雪的白，五官才立得住 */
    for (i = 0; i < 72; i++) {
      var a = Math.random() * TAU;
      var rr = Math.sqrt(Math.random()) * 0.80;
      P(x + Math.cos(a) * bodyRX * rr, bodyCY + Math.sin(a) * bodyRY * rr,
        208, 16, 91, 0.52, R * 0.02);
    }
    for (i = 0; i < 46; i++) {
      var a2 = Math.random() * TAU;
      var rr2 = Math.sqrt(Math.random()) * 0.78;
      P(x + Math.cos(a2) * headRX * rr2, headCY + Math.sin(a2) * headRY * rr2,
        208, 16, 93, 0.50, R * 0.02);
    }

    /* 身体轮廓 */
    for (i = 0; i < 76; i++) {
      t = (i / 76) * TAU;
      P(x + Math.cos(t) * bodyRX, bodyCY + Math.sin(t) * bodyRY, 208, 18, 95, 1.03);
    }
    /* 头轮廓 */
    for (i = 0; i < 52; i++) {
      t = (i / 52) * TAU;
      P(x + Math.cos(t) * headRX, headCY + Math.sin(t) * headRY, 208, 18, 96, 0.96);
    }

    /* 眼睛：深色，配合普通混合，能看见 */
    var eyeY = headCY - headRY * 0.25;
    var eyeDX = headRX * 0.38;
    for (i = 0; i < 5; i++) {
      t = (i / 5) * TAU;
      P(x - eyeDX + Math.cos(t) * R * 0.055, eyeY + Math.sin(t) * R * 0.055,
        0, 0, 6, 1.0, R * 0.01);
      P(x + eyeDX + Math.cos(t) * R * 0.055, eyeY + Math.sin(t) * R * 0.055,
        0, 0, 6, 1.0, R * 0.01);
    }
    P(x - eyeDX, eyeY, 0, 0, 5, 1.05, 0);
    P(x + eyeDX, eyeY, 0, 0, 5, 1.05, 0);

    /* 胡萝卜鼻子 */
    var noseBaseX = x + headRX * 0.02;
    var noseBaseY = headCY + headRY * 0.12;
    var noseTipX = x + headRX * 0.92;
    var noseTipY = headCY + headRY * 0.20;
    for (i = 0; i <= 8; i++) {
      var u = i / 8;
      P(noseBaseX + (noseTipX - noseBaseX) * u,
        noseBaseY + (noseTipY - noseBaseY) * u,
        25, 100, 58, 0.92, R * 0.01);
    }

    /* 三颗扣子 */
    var buttons = [bodyCY - bodyRY * 0.30, bodyCY, bodyCY + bodyRY * 0.30];
    for (i = 0; i < 3; i++) {
      for (var j = 0; j < 4; j++) {
        t = (j / 4) * TAU;
        P(x + Math.cos(t) * R * 0.06, buttons[i] + Math.sin(t) * R * 0.06,
          0, 0, 6, 1.0, R * 0.01);
      }
    }

    /* 微笑 */
    for (i = 0; i < 7; i++) {
      var p = i / 6;
      var mx = x - headRX * 0.36 + p * headRX * 0.72;
      var my = headCY + headRY * 0.36 + Math.sin(p * PI) * R * 0.10;
      P(mx, my, 0, 0, 7, 0.82, R * 0.01);
    }

    /* 红围巾：让雪人一眼就暖起来 */
    var scarfY = bodyCY - bodyRY * 0.62;
    for (i = 0; i < 14; i++) {
      var tt = i / 13;
      var scx = x - bodyRX * 0.86 + tt * bodyRX * 1.72;
      var scy = scarfY + Math.sin(tt * PI) * R * 0.08;
      P(scx, scy, 0, 84, 46, 0.95, R * 0.02);
    }
    for (i = 0; i < 4; i++) {
      P(x + bodyRX * 0.55 + Math.sin(i * 0.6) * R * 0.06,
        scarfY + R * 0.10 + i * R * 0.16, 0, 84, 44, 0.88, R * 0.02);
    }

    /* 两颗透着冰蓝的亮点，像雪人偷偷笑了一下 */
    P(x - bodyRX * 0.34, bodyCY - bodyRY * 0.50, 195, 22, 97, 0.62, R * 0.02);
    P(x + bodyRX * 0.36, bodyCY - bodyRY * 0.38, 195, 22, 97, 0.58, R * 0.02);

    /* 戴帽雪人：红色针织帽 + 白色帽边 + 白绒球 */
    if (withHat) {
      var hatBaseY = headCY - headRY * 0.96;
      var hatTopY = headCY - headRY * 1.62;
      var brimW = headRX * 0.68;
      for (i = 0; i < 18; i++) {
        var bu = i / 17;
        P(x - brimW + bu * brimW * 2,
          hatBaseY + Math.sin(bu * PI) * (-R * 0.025),
          208, 12, 96, 0.92, R * 0.012);
      }
      var hatW = headRX * 0.56;
      for (var row = 0; row < 5; row++) {
        var rf = row / 4;
        var hw = hatW * (0.92 - 0.58 * rf);
        var hy = hatBaseY - (hatBaseY - hatTopY) * rf;
        for (var hk = 0; hk < 8; hk++) {
          var hp = hk / 7;
          P(x - hw + hp * hw * 2, hy, 0, 86, 46, 0.95, R * 0.015);
        }
      }
      for (i = 0; i < 8; i++) {
        t = (i / 8) * TAU;
        P(x + Math.cos(t) * R * 0.085, hatTopY - R * 0.10 + Math.sin(t) * R * 0.085,
          208, 12, 98, 0.85, R * 0.01);
      }
      P(x, hatTopY - R * 0.10, 208, 10, 98, 0.9, R * 0.01);
    }
  }

  function spawnSnowmanHat(x, y) {
    spawnSnowman(x, y, true);
  }

  function spawnLemonSlice(x, y) {
    var scale = Math.max(0.95, H * 0.00115);
    var baseSize = Math.max(1.0, H * 0.0024);
    var FADE = { fadeStart: 0.72, fadeEnd: 1.52 };

    function P(px, py, hue, sat, light, sizeMul, spread) {
      pushShapeSpark(x, y, x + (px - 70) * scale, y + (py - 66) * scale, {
        speed: 1.02 + Math.random() * 0.28,
        size: baseSize * (sizeMul == null ? 0.85 : sizeMul) * (0.75 + Math.random() * 0.35),
        hue: hue, sat: sat, light: light,
        spread: (spread == null ? 1.2 : spread) * scale,
        fadeStart: FADE.fadeStart, fadeEnd: FADE.fadeEnd
      });
    }

    var i, j, ang, rad;

    /* 一整个柠檬切片的果肉：比整颗柠檬更透亮 */
    for (i = 0; i < 90; i++) {
      var fa = Math.random() * TAU;
      var fr = Math.sqrt(Math.random()) * 0.78;
      P(70 + Math.cos(fa) * 43 * fr, 66 + Math.sin(fa) * 43 * fr,
        48 + rand(-4, 5), 100, 56 + Math.random() * 16, 0.48, 0.9);
    }
    /* 外皮 */
    for (i = 0; i < 72; i++) {
      ang = (i / 72) * TAU;
      P(70 + Math.cos(ang) * 46, 66 + Math.sin(ang) * 46,
        49 + rand(-4, 4), 100, 70 + Math.random() * 16, 1.12, 0.8);
    }
    /* 白瓤 */
    for (i = 0; i < 50; i++) {
      ang = (i / 50) * TAU;
      P(70 + Math.cos(ang) * 42, 66 + Math.sin(ang) * 42,
        48, 26, 95, 0.85, 0.6);
    }
    /* 八道果瓣的线 */
    for (i = 0; i < 8; i++) {
      ang = (i / 8) * TAU + PI / 8;
      for (j = 1; j <= 5; j++) {
        rad = (j / 6) * 39;
        P(70 + Math.cos(ang) * rad, 66 + Math.sin(ang) * rad,
          52, 50, 93, 0.70, 0.5);
      }
    }
    /* 果心 */
    P(70, 66, 50, 55, 96, 1.1, 0.2);
    P(70, 66, 48, 100, 86, 0.8, 0.2);
    /* 顶部小叶子，保持“柠檬”的身份 */
    var leaf = [[96, 28], [104, 20], [112, 18], [108, 26], [101, 33]];
    for (i = 0; i < leaf.length; i++) P(leaf[i][0], leaf[i][1], 136, 78, 50, 0.95, 0.4);
    /* 几粒亮晶晶的糖霜 */
    for (i = 0; i < 18; i++) {
      ang = Math.random() * TAU;
      rad = 12 + Math.random() * 34;
      P(70 + Math.cos(ang) * rad, 66 + Math.sin(ang) * rad,
        55, 35, 98, 0.6, 0.8);
    }
  }

  function spawnSnowCrystal(x, y) {
    var scale = Math.max(0.95, H * 0.00115);
    var baseSize = Math.max(1.0, H * 0.0024);
    var FADE = { fadeStart: 0.76, fadeEnd: 1.58 };
    var i, arm, k, a, r;

    function P(px, py, sizeMul, light, spread) {
      pushShapeSpark(x, y, px, py, {
        speed: 1.04 + Math.random() * 0.28,
        size: baseSize * (sizeMul == null ? 0.85 : sizeMul) * (0.75 + Math.random() * 0.35),
        hue: 200 + rand(-5, 5), sat: 20, light: light || 94,
        spread: (spread == null ? 1.0 : spread) * scale,
        fadeStart: FADE.fadeStart, fadeEnd: FADE.fadeEnd
      });
    }

    /* 六条主枝 */
    for (arm = 0; arm < 6; arm++) {
      a = arm * PI / 3 + PI / 6;
      for (k = 1; k <= 9; k++) {
        r = (k / 9) * 45 * scale;
        P(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.0, 94 + Math.random() * 5, 0.6);
      }
      /* 每条主枝上的两组小分叉 */
      var forks = [0.46, 0.74];
      for (var f = 0; f < forks.length; f++) {
        var br = forks[f] * 45 * scale;
        var bx = x + Math.cos(a) * br;
        var by = y + Math.sin(a) * br;
        for (var side = -1; side <= 1; side += 2) {
          var ba = a + side * PI / 3;
          for (k = 1; k <= 4; k++) {
            var bl = (k / 4) * (forks[f] === 0.46 ? 13 : 10) * scale;
            P(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl,
              0.8, 96, 0.4);
          }
        }
      }
    }
    /* 六角星的中心 */
    for (i = 0; i < 12; i++) {
      a = (i / 12) * TAU;
      P(x + Math.cos(a) * 6 * scale, y + Math.sin(a) * 6 * scale, 0.85, 98, 0.2);
    }
    /* 一点点飘散的冰晶 */
    for (i = 0; i < 14; i++) {
      a = Math.random() * TAU;
      r = (48 + Math.random() * 16) * scale;
      P(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.55, 97, 0.7);
    }
  }

  /* 倒计时归零时，从数字所在的位置散开的一小团金粉与云絮。
     只负责视觉；烟花的起爆由 startBigShow 同时进行，不会被它挡住。 */
  function spawnCountdownDust(rects) {
    if (!rects || !rects.length) return;
    var i, j;
    for (i = 0; i < rects.length; i++) {
      var r = rects[i];
      var cx = r.x + r.w / 2;
      var cy = r.y + r.h / 2;
      var n = 18;
      for (j = 0; j < n; j++) {
        var gold = Math.random() < 0.72;
        sparks.push({
          mode: 0,
          x: cx + rand(-1, 1) * r.w * 0.34,
          y: cy + rand(-1, 1) * r.h * 0.30,
          px: cx, py: cy,
          vx: rand(-1.7, 1.7),
          vy: rand(-2.4, -0.3),
          life: 1,
          decay: 0.014 + Math.random() * 0.010,
          size: Math.max(1.1, H * 0.0023) * rand(0.65, 1.2),
          hue: gold ? 45 + rand(-8, 10) : 208 + rand(-8, 8),
          sat: gold ? 90 + Math.random() * 10 : 28,
          light: gold ? 78 + Math.random() * 14 : 95,
          grav: -0.004,
          twinkle: Math.random() < 0.32,
          twSpeed: 12 + Math.random() * 12,
          twPhase: Math.random() * TAU
        });
      }
      /* 一小团轻得像云的白色光雾 */
      for (j = 0; j < 8; j++) {
        sparks.push({
          mode: 0,
          x: cx + rand(-1, 1) * r.w * 0.30,
          y: cy + rand(-1, 1) * r.h * 0.25,
          px: cx, py: cy,
          vx: rand(-0.8, 0.8),
          vy: rand(-1.2, -0.2),
          life: 1,
          decay: 0.010 + Math.random() * 0.008,
          size: Math.max(2.4, H * 0.0046) * rand(0.65, 1.15),
          hue: 212, sat: 14,
          light: 96,
          grav: -0.006
        });
      }
    }
    /* 中间一点连接它们的薄云 */
    var minX = rects[0].x, maxX = rects[0].x + rects[0].w;
    var minY = rects[0].y, maxY = rects[0].y + rects[0].h;
    for (i = 1; i < rects.length; i++) {
      minX = Math.min(minX, rects[i].x);
      maxX = Math.max(maxX, rects[i].x + rects[i].w);
      minY = Math.min(minY, rects[i].y);
      maxY = Math.max(maxY, rects[i].y + rects[i].h);
    }
    var ccx = (minX + maxX) / 2;
    var ccy = (minY + maxY) / 2;
    for (j = 0; j < 18; j++) {
      sparks.push({
        mode: 0,
        x: ccx + rand(-1, 1) * (maxX - minX) * 0.40,
        y: ccy + rand(-1, 1) * (maxY - minY) * 0.65,
        px: ccx, py: ccy,
        vx: rand(-2.0, 2.0),
        vy: rand(-2.6, -0.1),
        life: 1,
        decay: 0.013 + Math.random() * 0.010,
        size: Math.max(1.1, H * 0.0024) * rand(0.7, 1.3),
        hue: 46 + rand(-6, 8),
        sat: 70 + Math.random() * 30,
        light: 82 + Math.random() * 12,
        grav: -0.003,
        twinkle: Math.random() < 0.3,
        twSpeed: 10 + Math.random() * 10,
        twPhase: Math.random() * TAU
      });
    }
  }

  /* 粒子更新：mode 0 受重力和空气阻力，mode 1 朝目标点聚拢。
     深色五官不参与加色混合，而是收集到 inkList 里用普通混合画，
     这样雪人和柠檬的眼睛、嘴、扣子才真的看得见。 */
  function updateSparks(k, dt) {
    var damp = Math.pow(0.955, k);
    fxCtx.save();
    fxCtx.globalCompositeOperation = 'lighter';
    fxCtx.globalAlpha = 1;

    for (var i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];

      if (s.mode === 1) {
        s.prog += dt * s.speed;
        var p = Math.min(1, s.prog);
        var e = 1 - Math.pow(1 - p, 3);
        s.px = s.x;
        s.py = s.y;
        s.x = s.sx + (s.tx - s.sx) * e;
        s.y = s.sy + (s.ty - s.sy) * e;

        var fadeStart = s.fadeStart != null ? s.fadeStart : 0.55;
        var fadeEnd = s.fadeEnd != null ? s.fadeEnd : 1.05;
        var fadeRange = Math.max(0.05, fadeEnd - fadeStart);
        s.life = 1 - clamp((s.prog - fadeStart) / fadeRange, 0, 1);

        if (s.prog >= fadeEnd + 0.03) {
          removeAt(sparks, i);
          continue;
        }
      } else {
        s.px = s.x;
        s.py = s.y;
        s.vx *= damp;
        s.vy *= damp;
        s.vy += s.grav * k;
        s.x += s.vx * k;
        s.y += s.vy * k;
        s.life -= s.decay * k;
        if (s.life <= 0 || s.y > H + 40 || s.x < -40 || s.x > W + 40) {
          removeAt(sparks, i);
          continue;
        }
      }

      var a = clamp(s.life, 0, 1);
      if (a <= 0.04) continue;

      var alpha = s.mode === 1 ? a : a * a;
      if (s.twinkle) {
        var tw = 0.68 + 0.32 * Math.sin(elapsed * (s.twSpeed || 14) + (s.twPhase || 0));
        alpha *= tw;
      }

      var col = s.col;
      if (col === undefined) {
        var sat = s.sat != null ? s.sat : 100;
        var light = s.light != null ? s.light : 65;
        col = s.col = 'hsl(' + ((s.hue || 0) | 0) + ',' + (sat | 0) + '%,' + (light | 0) + '%)';
      }

      var radius = s.size * (0.4 + 0.6 * a);

      /* 深色五官/扣子：等快聚拢了再交给普通混合层 */
      if (s.sat != null && s.light != null && s.light < 26) {
        if (s.mode === 1 && s.prog < 0.80) continue;
        var inkA = alpha * (s.mode === 1 ? clamp((s.prog - 0.80) / 0.18, 0, 1) : 1);
        inkList.push({
          x: s.x, y: s.y,
          r: Math.max(0.8, radius),
          color: col,
          alpha: inkA
        });
        continue;
      }

      fxCtx.globalAlpha = alpha;
      fxCtx.fillStyle = col;
      fxCtx.beginPath();
      fxCtx.arc(s.x, s.y, radius, 0, TAU);
      fxCtx.fill();

      /* 只有自由飞散的粒子带拖尾；组成雪人/柠檬/雪花的粒子保持点状，
         形状才清楚，不会在成型时糊成一团。 */
      if (s.mode !== 1 && alpha > 0.22) {
        fxCtx.globalAlpha = alpha * 0.5;
        fxCtx.strokeStyle = col;
        fxCtx.lineWidth = Math.max(0.8, s.size * 0.8);
        fxCtx.beginPath();
        fxCtx.moveTo(s.px, s.py);
        fxCtx.lineTo(s.x, s.y);
        fxCtx.stroke();
      }
    }

    fxCtx.restore();
  }

  function drawInkParticles() {
    if (!inkList.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (var i = 0; i < inkList.length; i++) {
      var p = inkList[i];
      if (p.alpha <= 0.02) continue;
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================
     07. 文字烟花（“元旦快乐”与愿望共用）
     ============================================================ */
  var TEXT_BUCKETS = [];
  var TEXT_GLOW_BUCKETS = [];
  var TEXT_TRAIL_BUCKETS = [];
  for (var _tb = 0; _tb < 9; _tb++) TEXT_BUCKETS.push([]);
  for (var _tg = 0; _tg < 3; _tg++) TEXT_GLOW_BUCKETS.push([]);
  for (var _tt = 0; _tt < 3; _tt++) TEXT_TRAIL_BUCKETS.push([]);

  var TEXT_MAX_POINTS = 1280;
  var emberAccum = 0;
  var textHidHud = false;

  function hideHudForText() {
    if (!dom.hud) return;
    if (!dom.hud.classList.contains('hide')) {
      dom.hud.classList.add('hide');
      textHidHud = true;
    }
  }

  function restoreHudAfterText() {
    if (!textHidHud) return;
    textHidHud = false;
    if (!show.busy && !hudHiddenByShow) {
      dom.hud.classList.remove('hide');
    }
  }

  var TONE_FILL = [
    ['rgba(255,148,46,0.96)', 'rgba(255,148,46,0.64)', 'rgba(255,148,46,0.28)'],
    ['rgba(255,218,124,0.96)', 'rgba(255,218,124,0.64)', 'rgba(255,218,124,0.28)'],
    ['rgba(255,250,228,0.98)', 'rgba(255,250,228,0.66)', 'rgba(255,250,228,0.30)']
  ];
  var TONE_GLOW = [
    'rgba(255,112,20,0.18)',
    'rgba(255,188,76,0.16)',
    'rgba(255,232,176,0.14)'
  ];
  var TONE_TRAIL = [
    'rgba(255,136,32,0.42)',
    'rgba(255,206,96,0.42)',
    'rgba(255,238,196,0.42)'
  ];

  function textLines(text) {
    return String(text).split('\n');
  }

  function textFontSize(text) {
    var lines = textLines(text);
    var maxLen = 1;
    for (var i = 0; i < lines.length; i++) {
      var len = splitChars(lines[i]).length;
      if (len > maxLen) maxLen = len;
    }
    var fsW = (W * 0.82) / Math.max(1, maxLen);
    var fsH = (H * 0.30) / Math.max(1, lines.length);
    return Math.max(28, Math.min(fsW, fsH, 100));
  }

  function textAnchor() {
    return { x: W * 0.5, y: H * 0.27 };
  }

  function sampleTextPoints(text, centerX, centerY, fontSize) {
    var lines = textLines(text);
    var lineH = fontSize * 1.16;
    var maxLen = 1;
    for (var i = 0; i < lines.length; i++) {
      var l = splitChars(lines[i]).length;
      if (l > maxLen) maxLen = l;
    }

    var pad = Math.ceil(fontSize * 0.55);
    var regionW = Math.ceil(fontSize * maxLen + pad * 2);
    var regionH = Math.ceil(lineH * lines.length + pad * 2);
    var regionX = Math.floor(centerX - regionW / 2);
    var regionY = Math.floor(centerY - regionH / 2);

    var off = document.createElement('canvas');
    off.width = regionW;
    off.height = regionH;
    var octx = off.getContext('2d', { willReadFrequently: true });

    octx.font = '900 ' + fontSize + 'px ' +
      '-apple-system, BlinkMacSystemFont, "HarmonyOS Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Heiti SC", sans-serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.lineJoin = 'round';
    octx.lineCap = 'round';
    octx.lineWidth = Math.max(2, fontSize * 0.048);
    octx.strokeStyle = '#fff';
    octx.fillStyle = '#fff';

    for (var li = 0; li < lines.length; li++) {
      var cy = pad + lineH * (li + 0.5);
      octx.fillText(lines[li], regionW / 2, cy);
      octx.strokeText(lines[li], regionW / 2, cy);
    }

    var data = octx.getImageData(0, 0, regionW, regionH).data;

    function alphaAt(x, y) {
      if (x < 0 || y < 0 || x >= regionW || y >= regionH) return 0;
      return data[(y * regionW + x) * 4 + 3];
    }

    var edgePts = [];
    var innerPts = [];
    var step = Math.max(1.75, fontSize / 50);
    var edgeDist = Math.max(1, Math.round(step * 1.55));

    for (var y = 0; y < regionH; y += step) {
      for (var x = 0; x < regionW; x += step) {
        var ix = x | 0, iy = y | 0;
        if (alphaAt(ix, iy) > 132) {
          var isEdge =
            alphaAt(ix - edgeDist, iy) < 105 ||
            alphaAt(ix + edgeDist, iy) < 105 ||
            alphaAt(ix, iy - edgeDist) < 105 ||
            alphaAt(ix, iy + edgeDist) < 105 ||
            alphaAt(ix - edgeDist, iy - edgeDist) < 105 ||
            alphaAt(ix + edgeDist, iy - edgeDist) < 105 ||
            alphaAt(ix - edgeDist, iy + edgeDist) < 105 ||
            alphaAt(ix + edgeDist, iy + edgeDist) < 105;

          var lineIdx = Math.floor((y - pad) / lineH);
          if (lineIdx < 0) lineIdx = 0;
          if (lineIdx >= lines.length) lineIdx = lines.length - 1;
          var lineArr = splitChars(lines[lineIdx]);
          var lineLen = lineArr.length || 1;
          var lineLeft = regionW / 2 - (lineLen * fontSize) / 2;
          var col = Math.floor((x - lineLeft) / fontSize);
          if (col < 0) col = 0;
          if (col >= lineLen) col = lineLen - 1;

          var pt = {
            x: regionX + x + rand(-0.5, 0.5) * step * 0.88,
            y: regionY + y + rand(-0.5, 0.5) * step * 0.88,
            edge: isEdge,
            ci: lineIdx * maxLen + col,
            lineIdx: lineIdx,
            col: col
          };

          if (isEdge) edgePts.push(pt);
          else innerPts.push(pt);
        }
      }
    }

    shuffle(edgePts);
    shuffle(innerPts);

    var edgeKeep = Math.min(edgePts.length, Math.floor(TEXT_MAX_POINTS * 0.65));
    var innerKeep = Math.min(innerPts.length, TEXT_MAX_POINTS - edgeKeep);
    var points = edgePts.slice(0, edgeKeep).concat(innerPts.slice(0, innerKeep));
    shuffle(points);

    return points;
  }

  function getTextPoints(text, cx, cy, fontSize) {
    var key = 'v7#' + text + '#' + Math.round(W) + 'x' + Math.round(H) + '@' + Math.round(fontSize);
    if (textCache.key === key && textCache.points) return textCache.points;
    var pts = sampleTextPoints(text, cx, cy, fontSize);
    textCache.key = key;
    textCache.points = pts;
    return pts;
  }

  function spawnCharComet(cx, cy, ci) {
    var hue = 38 + (ci % 8) * 3;
    for (var i = 0; i < 14; i++) {
      var a = Math.random() * TAU;
      var sp = 1.4 + Math.random() * 3.2;
      sparks.push({
        mode: 0,
        x: cx, y: cy, px: cx, py: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        decay: 0.028 + Math.random() * 0.015,
        size: 1.6 + Math.random() * 2.4,
        hue: hue + Math.random() * 10,
        sat: 100,
        light: 72 + Math.random() * 22,
        grav: 0.012
      });
    }
  }

  function spawnImpactRing(cx, cy) {
    var r0 = Math.min(W, H) * 0.10;

    var n1 = 44;
    for (var i = 0; i < n1; i++) {
      var a = (i / n1) * TAU;
      var x0 = cx + Math.cos(a) * r0;
      var y0 = cy + Math.sin(a) * r0;
      sparks.push({
        mode: 0,
        x: x0, y: y0, px: x0, py: y0,
        vx: Math.cos(a) * 2.9,
        vy: Math.sin(a) * 2.9,
        life: 1,
        decay: 0.028 + Math.random() * 0.010,
        size: 2.0 + Math.random() * 1.8,
        hue: 42 + Math.random() * 16,
        sat: 100,
        light: 78 + Math.random() * 16,
        grav: 0.004
      });
    }

    var n2 = 26;
    for (var j = 0; j < n2; j++) {
      var a2 = (j / n2) * TAU + PI / n2;
      var x1 = cx + Math.cos(a2) * r0 * 0.72;
      var y1 = cy + Math.sin(a2) * r0 * 0.72;
      sparks.push({
        mode: 0,
        x: x1, y: y1, px: x1, py: y1,
        vx: Math.cos(a2) * 2.0,
        vy: Math.sin(a2) * 2.0,
        life: 1,
        decay: 0.021 + Math.random() * 0.008,
        size: 1.6 + Math.random() * 1.2,
        hue: 50 + Math.random() * 10,
        sat: 85,
        light: 90 + Math.random() * 8,
        grav: 0.003
      });
    }

    finaleFlash = Math.max(finaleFlash, 0.38);
  }

  function spawnTextFireworkJob(job) {
    var text = job.text;
    textSparks.length = 0;
    emberAccum = 0;

    textFx.active = true;
    textFx.clock = 0;
    textFx.scattered = false;
    textFx.impactDone = false;
    textFx.charBurstDone = false;
    textFx.job = job;

    var fontSize = textFontSize(text);
    var lines = textLines(text);
    var lineCharArrays = [];
    var maxLen = 1;
    for (var li0 = 0; li0 < lines.length; li0++) {
      var arr0 = splitChars(lines[li0]);
      lineCharArrays.push(arr0);
      if (arr0.length > maxLen) maxLen = arr0.length;
    }
    var lineH = fontSize * 1.16;
    var anchor = textAnchor();
    var points = getTextPoints(text, anchor.x, anchor.y, fontSize);
    var charCount = maxLen * lines.length;
    var phaseBase = Math.random() * TAU;

    textFx.curLines = lines;
    textFx.curFontSize = fontSize;
    textFx.curAnchor = anchor;
    if (job.hideHud) hideHudForText();

    for (var i = 0; i < points.length; i++) {
      var pt = points[i];
      var lineArr = lineCharArrays[pt.lineIdx] || [];
      var lineLen = lineArr.length || 1;

      var charCX = anchor.x + (pt.col - (lineLen - 1) / 2) * fontSize;
      var charCY = anchor.y + (pt.lineIdx - (lines.length - 1) / 2) * lineH;

      var sx = charCX + rand(-0.5, 0.5) * fontSize * 0.5;
      var sy = charCY + rand(-0.5, 0.5) * fontSize * 0.5;

      var dx = pt.x - sx, dy = pt.y - sy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var ratio = Math.min(1, dist / (fontSize * 0.85));

      var tone;
      var roll = Math.random();
      if (pt.edge) {
        tone = roll < 0.76 ? 0 : 1;
      } else {
        tone = roll < 0.15 ? 0 : (roll < 0.55 ? 1 : 2);
      }

      var star = !pt.edge && Math.random() < 0.11;
      var baseR = Math.max(1.55, fontSize / 46);

      textSparks.push({
        sx: sx, sy: sy,
        tx: pt.x, ty: pt.y,
        x: sx, y: sy,
        px: sx, py: sy,
        started: false, arrived: false, scatter: false,
        t: 0,
        ci: pt.ci,
        delay: (pt.ci / Math.max(1, charCount)) * 0.34 + ratio * 0.24 + Math.random() * 0.07,
        fly: 0.32 + Math.random() * 0.18,
        r: baseR * (pt.edge ? 1.06 : 0.82) * (0.78 + Math.random() * 0.42),
        drawR: baseR,
        tone: tone,
        edge: pt.edge,
        star: star,
        flash: 0,
        phase: phaseBase + Math.random() * 6.283,
        life: 1,
        vx: 0, vy: 0,
        decay: 0.70,
        grav: 0.03,
        dirX: dx / (dist || 1),
        dirY: dy / (dist || 1),
        driftPhase: Math.random() * 6.283
      });
    }

    /* 连接彗尾：每行每字 */
    for (var li = 0; li < lines.length; li++) {
      var chars = lineCharArrays[li];
      var len = chars.length;
      for (var c = 0; c < len; c++) {
        var charX = anchor.x + (c - (len - 1) / 2) * fontSize;
        var charY = anchor.y + (li - (lines.length - 1) / 2) * lineH;
        for (var q = 0; q < 10; q++) {
          sparks.push({
            mode: 0,
            x: job.originX, y: job.originY,
            px: job.originX, py: job.originY,
            vx: (charX - job.originX) / 0.42 + rand(-0.8, 0.8),
            vy: (charY - job.originY) / 0.42 + rand(-0.8, 0.8),
            life: 1,
            decay: 0.032 + Math.random() * 0.012,
            size: 1.8 + Math.random() * 2.2,
            hue: 38 + Math.random() * 14,
            sat: 100,
            light: 76 + Math.random() * 20,
            grav: 0.008
          });
        }
      }
    }

    textFx.flyTotal = 1.08;
    textFx.holdTotal = 1.55;
    textFx.scatterTotal = 1.70;

    Sound.textChime();
    if (job.onStart) {
      try { job.onStart(); } catch (err) {}
    }
  }

  function enqueueTextShow(text, originX, originY, opts) {
    var job = {
      text: text,
      originX: originX,
      originY: originY,
      onStart: opts && opts.onStart ? opts.onStart : null,
      onDone: opts && opts.onDone ? opts.onDone : null,
      hideHud: !!(opts && opts.hideHud)
    };
    textJobs.push(job);
    if (!textFx.active) startNextTextJob();
  }

  function startNextTextJob() {
    if (textFx.active) return;
    if (!textJobs.length) return;
    var job = textJobs.shift();
    spawnTextFireworkJob(job);
  }

  function scatterTextFirework() {
    var anchor = textAnchor();
    var cx = anchor.x, cy = anchor.y;

    for (var i = 0; i < textSparks.length; i++) {
      var p = textSparks[i];
      if (!p.arrived) { p.arrived = true; p.x = p.tx; p.y = p.ty; }
      p.scatter = true;

      var ox = p.x - cx, oy = p.y - cy;
      var om = Math.sqrt(ox * ox + oy * oy) || 1;
      var nx = ox / om, ny = oy / om;

      var a = Math.random() * TAU;
      var sp = (p.edge ? 0.85 : 1.15) + Math.random() * 1.9;
      var swirl = rand(-1, 1) * 2.0;
      p.vx = Math.cos(a) * sp * 0.55 + nx * sp * 0.88 - ny * swirl;
      p.vy = Math.sin(a) * sp * 0.55 + ny * sp * 0.88 + nx * swirl - 0.34;
      p.decay = (p.edge ? 0.66 : 0.80) + Math.random() * 0.45;
      p.grav = 0.032 + Math.random() * 0.020;
    }
  }

  function updateTextFirework(dt, k) {
    if (!textFx.active) return;

    textFx.clock += dt;
    var clock = textFx.clock;

    if (!textFx.impactDone && clock >= 0.08) {
      textFx.impactDone = true;
      var anchor = textAnchor();
      spawnImpactRing(anchor.x, anchor.y);
    }

    if (!textFx.charBurstDone && clock >= 0.34) {
      textFx.charBurstDone = true;
      var lines = textFx.curLines || [FINALE_TEXT];
      var fontSize = textFx.curFontSize || textFontSize(FINALE_TEXT);
      var a2 = textFx.curAnchor || textAnchor();
      var lineH = fontSize * 1.16;
      for (var li = 0; li < lines.length; li++) {
        var len = splitChars(lines[li]).length;
        for (var c = 0; c < len; c++) {
          var cx2 = a2.x + (c - (len - 1) / 2) * fontSize;
          var cy2 = a2.y + (li - (lines.length - 1) / 2) * lineH;
          spawnCharComet(cx2, cy2, li * 6 + c);
        }
      }
    }

    if (!textFx.scattered && clock >= textFx.flyTotal + textFx.holdTotal) {
      textFx.scattered = true;
      scatterTextFirework();
    }

    var damp = Math.pow(0.962, k);

    /* 流金瀑布 */
    if (clock > 0.20 && clock < textFx.flyTotal + textFx.holdTotal + 0.25 && textSparks.length) {
      emberAccum += dt * 95;
      while (emberAccum >= 1) {
        emberAccum -= 1;
        var tp = textSparks[(Math.random() * textSparks.length) | 0];
        if (!tp || !tp.arrived) continue;
        sparks.push({
          mode: 0,
          x: tp.x + rand(-1.5, 1.5),
          y: tp.y + rand(-1.5, 1.5),
          px: tp.x, py: tp.y,
          vx: rand(-0.42, 0.42),
          vy: 0.35 + Math.random() * 1.25,
          life: 1,
          decay: 0.011 + Math.random() * 0.012,
          size: 1.0 + Math.random() * 1.7,
          hue: 34 + Math.random() * 18,
          sat: 100,
          light: 66 + Math.random() * 26,
          grav: 0.034
        });
      }
    }

    for (var i = textSparks.length - 1; i >= 0; i--) {
      var p = textSparks[i];

      if (!p.started) {
        if (clock < p.delay) continue;
        p.started = true;
      }

      p.px = p.x;
      p.py = p.y;

      if (!p.arrived) {
        p.t += dt / p.fly;
        if (p.t >= 1) {
          p.t = 1;
          p.arrived = true;
          p.flash = 1;
        }
        var e = 1 - Math.pow(1 - p.t, 3.2);
        p.x = p.sx + (p.tx - p.sx) * e;
        p.y = p.sy + (p.ty - p.sy) * e;
      } else {
        if (p.flash > 0) {
          p.flash = Math.max(0, p.flash - dt * 4.5);
        }
        if (p.scatter) {
          p.vx *= damp;
          p.vy = p.vy * damp + p.grav * k;
          p.x += p.vx * k;
          p.y += p.vy * k;
          p.life -= dt * p.decay * (0.9 + 0.2 * Math.sin(p.phase + clock * 3));
          if (p.life <= 0 || p.y > H + 30) {
            removeAt(textSparks, i);
          }
        } else {
          var driftX = Math.sin(clock * 2.2 + p.driftPhase) * 0.75;
          var driftY = Math.cos(clock * 1.8 + p.driftPhase * 1.3) * 0.65;
          p.x = p.tx + driftX;
          p.y = p.ty + driftY;
        }
      }
    }

    if (textFx.scattered &&
        clock >= textFx.flyTotal + textFx.holdTotal + textFx.scatterTotal) {
      var finished = textFx.job;
      textFx.active = false;
      textFx.job = null;
      textSparks.length = 0;
      if (finished && finished.onDone) {
        try { finished.onDone(); } catch (err) {}
      }
      restoreHudAfterText();
      startNextTextJob();
    }
  }

  function drawTextFirework() {
    if (!textSparks.length) return;

    var buckets = TEXT_BUCKETS;
    var glowBuckets = TEXT_GLOW_BUCKETS;
    var trailBuckets = TEXT_TRAIL_BUCKETS;
    for (var b = 0; b < 9; b++) buckets[b].length = 0;
    for (var b1 = 0; b1 < 3; b1++) {
      glowBuckets[b1].length = 0;
      trailBuckets[b1].length = 0;
    }

    var clock = textFx.clock;
    var any = false;

    for (var i = 0; i < textSparks.length; i++) {
      var p = textSparks[i];
      if (!p.started) continue;

      var alpha, r;
      if (p.scatter) {
        alpha = p.life;
        if (alpha <= 0.02) continue;
        r = p.r * (0.24 + 0.76 * alpha);
      } else {
        var breath = 0.84 + 0.16 * Math.sin(clock * 4.4 + p.phase);
        alpha = p.arrived
          ? (0.78 + 0.22 * Math.sin(clock * 8.5 + p.phase * 2.3))
          : 1;
        r = p.r * (p.arrived ? (0.93 + 0.12 * breath + p.flash * 0.75) : 1);
      }

      var ai = alpha > 0.72 ? 0 : (alpha > 0.40 ? 1 : 2);
      p.drawR = r;
      buckets[p.tone * 3 + ai].push(p);
      glowBuckets[p.tone].push(p);

      if (!p.arrived) {
        trailBuckets[p.tone].push(p);
      } else if (p.scatter && alpha > 0.28) {
        trailBuckets[p.tone].push(p);
      }
      any = true;
    }

    if (!any) return;

    fxCtx.save();
    fxCtx.globalCompositeOperation = 'lighter';
    fxCtx.globalAlpha = 1;

    fxCtx.lineCap = 'round';
    for (var t = 0; t < 3; t++) {
      var arrT = trailBuckets[t];
      if (!arrT.length) continue;
      fxCtx.strokeStyle = TONE_TRAIL[t];
      fxCtx.lineWidth = 1.55;
      fxCtx.beginPath();
      for (var j = 0; j < arrT.length; j++) {
        var q = arrT[j];
        var dx = q.x - q.px, dy = q.y - q.py;
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.2) {
          dx = q.dirX || 0;
          dy = q.dirY || 0;
          len = 1;
        }
        var trailLen = Math.min(q.drawR * (q.scatter ? 5.8 : 4.2), q.scatter ? 15 : 11);
        var ux = dx / len, uy = dy / len;
        fxCtx.moveTo(q.x - ux * trailLen, q.y - uy * trailLen);
        fxCtx.lineTo(q.x, q.y);
      }
      fxCtx.stroke();
    }

    for (var g = 0; g < 3; g++) {
      var arrG = glowBuckets[g];
      if (!arrG.length) continue;
      fxCtx.fillStyle = TONE_GLOW[g];
      fxCtx.beginPath();
      for (var j1 = 0; j1 < arrG.length; j1++) {
        var q1 = arrG[j1];
        var gr = q1.drawR * (2.65 + q1.flash * 1.8);
        if (q1.scatter) gr *= (0.38 + 0.62 * q1.life);
        fxCtx.moveTo(q1.x + gr, q1.y);
        fxCtx.arc(q1.x, q1.y, gr, 0, TAU);
      }
      fxCtx.fill();
    }

    for (var b2 = 0; b2 < 9; b2++) {
      var arr = buckets[b2];
      if (!arr.length) continue;
      fxCtx.fillStyle = TONE_FILL[(b2 / 3) | 0][b2 % 3];
      fxCtx.beginPath();
      for (var j2 = 0; j2 < arr.length; j2++) {
        var q2 = arr[j2];
        fxCtx.moveTo(q2.x + q2.drawR, q2.y);
        fxCtx.arc(q2.x, q2.y, q2.drawR, 0, TAU);
      }
      fxCtx.fill();
    }

    fxCtx.strokeStyle = 'rgba(255,248,225,0.46)';
    fxCtx.lineWidth = 1.15;
    fxCtx.beginPath();
    var starAny = false;
    for (var s = 0; s < textSparks.length; s++) {
      var p2 = textSparks[s];
      if (!p2.star || !p2.started) continue;
      if (p2.scatter && p2.life <= 0.08) continue;
      var pulse = p2.scatter ? p2.life : (0.55 + 0.45 * Math.sin(clock * 6.2 + p2.phase));
      var sr = p2.drawR * (p2.scatter ? (1.6 + 2.8 * p2.life) : (1.9 + 2.6 * pulse));
      fxCtx.moveTo(p2.x - sr, p2.y);
      fxCtx.lineTo(p2.x + sr, p2.y);
      fxCtx.moveTo(p2.x, p2.y - sr);
      fxCtx.lineTo(p2.x, p2.y + sr);
      starAny = true;
    }
    if (starAny) fxCtx.stroke();

    fxCtx.restore();
  }

  /* ============================================================
     08. 压轴：柠檬与雪人的同框
     ============================================================ */

  function triggerGiantCharacters(originX, originY) {
    var base = Math.min(W * 0.50, H * 0.42);
    var sL = base / 120;
    var R = base / 2.9;
    var bottomY = H * 0.62;

    var lemonW = 92 * sL;
    var snowW = 2 * R;
    var gap = base * 0.03;
    var totalW = lemonW + snowW + gap;

    var startX = W * 0.5 - totalW / 2;
    var lemonCX = startX + lemonW / 2;
    var snowCX = startX + lemonW + gap + snowW / 2;

    var lemonCY = bottomY - 65 * sL;
    var snowCY = bottomY - 1.47 * R;

    /* 落座时的一点碎金 */
    for (var i = 0; i < 44; i++) {
      var a = Math.random() * TAU;
      var sp = 3 + Math.random() * 8;
      sparks.push({
        mode: 0,
        x: originX, y: originY, px: originX, py: originY,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        decay: 0.016 + Math.random() * 0.010,
        size: 2 + Math.random() * 3.5,
        hue: 35 + Math.random() * 30,
        sat: 100,
        light: 62 + Math.random() * 22,
        grav: 0.025
      });
    }

    spawnGiantLemon(lemonCX, lemonCY, sL, originX, originY);
    spawnGiantSnowman(snowCX, snowCY, R, originX, originY);

    finaleFlash = Math.max(finaleFlash, 0.20);
    Sound.giantChime();
  }

  function spawnGiantLemon(cx, cy, scale, originX, originY) {
    var baseSize = Math.max(1.6, H * 0.0045);
    var FADE = { fadeStart: 0.72, fadeEnd: 2.20 };

    function push(px, py, hue, sat, light, sizeMul, spread) {
      pushShapeSpark(originX, originY, cx + (px - 70) * scale, cy + (py - 66) * scale, {
        speed: 0.76 + Math.random() * 0.20,
        size: baseSize * (sizeMul == null ? 0.85 : sizeMul) * (0.78 + Math.random() * 0.34),
        hue: hue, sat: sat, light: light,
        spread: spread == null ? scale * 1.1 : spread,
        fadeStart: FADE.fadeStart, fadeEnd: FADE.fadeEnd
      });
    }

    var i, j, ang, rad;

    /* 果肉的底色 */
    for (i = 0; i < 132; i++) {
      var fa = Math.random() * TAU;
      var fr = Math.sqrt(Math.random()) * 0.80;
      push(70 + Math.cos(fa) * 46 * fr, 66 + Math.sin(fa) * 43 * fr,
           48 + rand(-5, 6), 100, 50 + Math.random() * 16, 0.62, scale * 0.9);
    }

    /* 外皮与白瓤 */
    for (i = 0; i < 92; i++) {
      ang = (i / 92) * TAU;
      push(70 + Math.cos(ang) * 46, 66 + Math.sin(ang) * 43,
           49 + rand(-4, 4), 100, 68 + Math.random() * 14, 1.08, scale * 1.0);
    }
    for (i = 0; i < 64; i++) {
      ang = (i / 64) * TAU;
      push(70 + Math.cos(ang) * 41.5, 66 + Math.sin(ang) * 39.5,
           48, 30, 93, 0.84, scale * 0.8);
    }
    /* 果瓣的筋 */
    for (i = 0; i < 8; i++) {
      ang = (i / 8) * TAU + PI / 8;
      for (j = 1; j <= 4; j++) {
        rad = (j / 5) * 38;
        push(70 + Math.cos(ang) * rad, 66 + Math.sin(ang) * rad,
             52, 52, 92, 0.70, scale * 0.6);
      }
    }

    /* 眼睛 */
    var lensL = [
      [53, 58], [61, 56], [69, 59], [67, 64], [59, 66], [54, 63],
      [58, 60], [63, 60], [56, 62], [62, 62]
    ];
    var lensR = [
      [71, 58], [79, 56], [87, 59], [85, 64], [77, 66], [72, 63],
      [76, 60], [81, 60], [74, 62], [80, 62]
    ];
    for (i = 0; i < lensL.length; i++) push(lensL[i][0], lensL[i][1], 0, 0, 6, 1.18, scale * 0.2);
    for (i = 0; i < lensR.length; i++) push(lensR[i][0], lensR[i][1], 0, 0, 6, 1.18, scale * 0.2);
    push(70, 58, 0, 0, 6, 0.9, scale * 0.1);
    push(51, 57.5, 0, 0, 6, 0.9, scale * 0.1);
    push(89, 57.5, 0, 0, 6, 0.9, scale * 0.1);

    /* 嘴巴 */
    var mouthPts = [
      [66, 71], [69, 70.5], [71.5, 72], [72, 74], [71, 76], [68.5, 77],
      [70.5, 77.5], [72.5, 79], [73, 81], [72, 83], [69.5, 84], [66.5, 84],
      [68, 79], [68, 82]
    ];
    for (i = 0; i < mouthPts.length; i++) push(mouthPts[i][0], mouthPts[i][1], 0, 0, 8, 1.0, scale * 0.1);

    /* 腮红 */
    var blushPts = [[48, 74], [92, 74]];
    for (i = 0; i < 2; i++) {
      for (j = 0; j < 8; j++) {
        ang = (j / 8) * TAU;
        push(blushPts[i][0] + Math.cos(ang) * 5,
             blushPts[i][1] + Math.sin(ang) * 5,
             335, 78, 76, 0.88, scale * 0.4);
      }
      push(blushPts[i][0], blushPts[i][1], 335, 78, 76, 0.92, scale * 0.3);
    }

    /* 高光 */
    push(58, 48, 50, 45, 97, 1.0, scale * 0.3);
    push(64, 46, 50, 40, 98, 0.8, scale * 0.3);
    push(70, 66, 50, 100, 88, 1.35, scale * 0.2);
    push(70, 66, 50, 100, 88, 1.35, scale * 0.2);

    /* 两片叶子 */
    var leaf1 = [[100, 25], [107, 18], [113, 14], [117, 14], [115, 22], [110, 30], [105, 34], [101, 30]];
    var leaf2 = [[106, 39], [112, 34], [118, 31], [125, 33], [122, 39], [117, 42], [111, 43], [107, 42]];
    for (i = 0; i < leaf1.length; i++) push(leaf1[i][0], leaf1[i][1], 136, 78, 52, 1.0, scale * 0.5);
    for (i = 0; i < leaf2.length; i++) push(leaf2[i][0], leaf2[i][1], 140, 72, 48, 0.92, scale * 0.5);

    /* 周围的金粉 */
    for (i = 0; i < 22; i++) {
      ang = Math.random() * TAU;
      rad = 54 + Math.random() * 28;
      push(70 + Math.cos(ang) * rad, 66 + Math.sin(ang) * rad * 0.9,
           45, 90, 76, 0.52, scale * 1.3);
    }
  }

  function spawnGiantSnowman(cx, cy, R, originX, originY) {
    var baseSize = Math.max(1.6, H * 0.0045);
    var FADE = { fadeStart: 0.72, fadeEnd: 2.20 };

    function push(px, py, hue, sat, light, sizeMul, spread) {
      pushShapeSpark(originX, originY, cx + px, cy + py, {
        speed: 0.76 + Math.random() * 0.20,
        size: baseSize * (sizeMul == null ? 0.85 : sizeMul) * (0.78 + Math.random() * 0.34),
        hue: hue, sat: sat, light: light,
        spread: spread == null ? R * 0.04 : spread,
        fadeStart: FADE.fadeStart, fadeEnd: FADE.fadeEnd
      });
    }

    var i, j, t;
    var bodyCY = R * 0.55;
    var bodyRX = R * 0.95;
    var bodyRY = R * 0.92;
    var headCY = -R * 0.85;
    var headRX = R * 0.62;
    var headRY = R * 0.58;

    /* 身体与头的雪色填充 */
    for (i = 0; i < 110; i++) {
      var a = Math.random() * TAU;
      var rr = Math.sqrt(Math.random()) * 0.84;
      push(Math.cos(a) * bodyRX * rr, bodyCY + Math.sin(a) * bodyRY * rr,
           208, 14, 92, 0.58, R * 0.02);
    }
    for (i = 0; i < 74; i++) {
      var a2 = Math.random() * TAU;
      var rr2 = Math.sqrt(Math.random()) * 0.82;
      push(Math.cos(a2) * headRX * rr2, headCY + Math.sin(a2) * headRY * rr2,
           208, 14, 94, 0.56, R * 0.02);
    }

    /* 轮廓 */
    for (i = 0; i < 86; i++) {
      t = (i / 86) * TAU;
      push(Math.cos(t) * bodyRX, bodyCY + Math.sin(t) * bodyRY, 208, 16, 96, 1.10, R * 0.04);
    }
    for (i = 0; i < 58; i++) {
      t = (i / 58) * TAU;
      push(Math.cos(t) * headRX, headCY + Math.sin(t) * headRY, 208, 16, 97, 1.02, R * 0.04);
    }

    /* 眼睛 */
    var eyeY = headCY - headRY * 0.25;
    var eyeDX = headRX * 0.38;
    for (i = 0; i < 6; i++) {
      t = (i / 6) * TAU;
      push(-eyeDX + Math.cos(t) * R * 0.065, eyeY + Math.sin(t) * R * 0.065, 0, 0, 6, 1.18, R * 0.01);
      push(eyeDX + Math.cos(t) * R * 0.065, eyeY + Math.sin(t) * R * 0.065, 0, 0, 6, 1.18, R * 0.01);
    }
    push(-eyeDX, eyeY, 0, 0, 5, 1.28, 0);
    push(eyeDX, eyeY, 0, 0, 5, 1.28, 0);

    /* 胡萝卜鼻子 */
    var noseBaseX = 0;
    var noseBaseY = headCY + headRY * 0.12;
    var noseTipX = headRX * 0.98;
    var noseTipY = headCY + headRY * 0.20;
    for (i = 0; i <= 9; i++) {
      var u = i / 9;
      push(noseBaseX + (noseTipX - noseBaseX) * u,
           noseBaseY + (noseTipY - noseBaseY) * u,
           25, 100, 58, 1.0, R * 0.01);
    }

    /* 扣子 */
    var buttons = [bodyCY - bodyRY * 0.32, bodyCY, bodyCY + bodyRY * 0.32];
    for (i = 0; i < 3; i++) {
      for (j = 0; j < 5; j++) {
        t = (j / 5) * TAU;
        push(Math.cos(t) * R * 0.07, buttons[i] + Math.sin(t) * R * 0.07,
             0, 0, 6, 1.1, R * 0.01);
      }
    }

    /* 微笑 */
    for (i = 0; i < 8; i++) {
      var p = i / 7;
      var mx = -headRX * 0.38 + p * headRX * 0.76;
      var my = headCY + headRY * 0.38 + Math.sin(p * PI) * R * 0.11;
      push(mx, my, 0, 0, 7, 0.88, R * 0.01);
    }

    /* 红围巾 */
    var scarfY = bodyCY - bodyRY * 0.66;
    for (i = 0; i < 18; i++) {
      var tt = i / 17;
      var scx = -bodyRX * 0.90 + tt * bodyRX * 1.80;
      var scy = scarfY + Math.sin(tt * PI) * R * 0.09;
      push(scx, scy, 0, 86, 47, 1.0, R * 0.03);
    }
    for (i = 0; i < 6; i++) {
      push(bodyRX * 0.55 + Math.sin(i * 0.6) * R * 0.06,
           scarfY + R * 0.10 + i * R * 0.16, 0, 86, 44, 0.92, R * 0.03);
    }

    /* 两粒冰蓝的高光，让雪人有呼吸感 */
    push(-bodyRX * 0.36, bodyCY - bodyRY * 0.52, 195, 22, 98, 0.68, R * 0.03);
    push(bodyRX * 0.38, bodyCY - bodyRY * 0.40, 195, 22, 98, 0.62, R * 0.03);
    push(0, bodyCY + bodyRY * 0.58, 195, 20, 97, 0.55, R * 0.03);
  }

  /* ============================================================
     09. 演出调度：大烟花、愿望、普通烟花的自动出场
     ============================================================ */

  var autoShowReadyAt = 0;
  var nextAuto = 1.2;

  function anyOverlayOpen() {
    return !!(dom.wishLayer && dom.wishLayer.classList.contains('open'));
  }

  function isTextBusy() {
    return textFx.active || textJobs.length > 0;
  }

  function isShowRunning() {
    return show.busy;
  }

  function isPublicBusy() {
    return isShowRunning() || isTextBusy() || fireballs.length > 0 || wishPending;
  }

  function clearAutoShow() {
    autoShowPending = false;
    if (autoPollTimer) {
      clearInterval(autoPollTimer);
      autoPollTimer = 0;
    }
  }

  function autoPollTick() {
    if (!autoShowPending) return;
    if (!entered || document.hidden) return;
    if (anyOverlayOpen()) return;
    if (!unlocked) return;
    if (performance.now() < autoShowReadyAt) return;
    if (isPublicBusy()) return;

    clearAutoShow();
    startBigShow('auto');
  }

  function armAutoShow(delay) {
    if (!autoShowPending) return;
    autoShowReadyAt = performance.now() + (delay == null ? 0 : delay);
    if (!autoPollTimer) autoPollTimer = setInterval(autoPollTick, 300);
  }

  function showEndAtHud(showHud) {
    if (showHud) {
      dom.hud.classList.add('hide');
      hudHiddenByShow = true;
    }
  }

  /* 大烟花：火球从画面下方升空，先写“元旦快乐”，再让大柠檬和大雪人同框。 */
  function startBigShow(source) {
    if (!unlocked) {
      if (source !== 'auto') showLockedToast();
      return false;
    }
    if (isPublicBusy()) {
      if (source !== 'auto') showToast('等这一幕落完');
      return false;
    }

    clearAutoShow();
    hideHint();

    show.busy = true;
    show.token++;
    var token = show.token;

    var endX = W * 0.5 + rand(-0.02, 0.02) * W;
    var endY = H * 0.27 + rand(-0.010, 0.010) * H;
    var flight = 1.65 + Math.random() * 0.35;

    spawnFireball({
      startX: W * 0.5,
      startY: H + Math.max(24, H * 0.04),
      endX: endX,
      endY: endY,
      dur: flight,
      size: Math.max(26, H * 0.046),
      tint: 'gold',
      onArrive: function () {
        onBigShowArrive(token, endX, endY);
      }
    });

    show.safetyTimer = setTimeout(function () {
      if (show.token === token && show.busy) releaseShow();
    }, (flight + BIG_SHOW_DURATION + 4) * 1000);

    Sound.launch(0, 0.85);
    if (typeof refreshControls === 'function') refreshControls();
    return true;
  }

  function onBigShowArrive(token, x, y) {
    if (show.token !== token || !show.busy) return;
    if (show.safetyTimer) {
      clearTimeout(show.safetyTimer);
      show.safetyTimer = 0;
    }

    showEndAtHud(true);
    finaleFlash = Math.max(finaleFlash, 0.36);

    enqueueTextShow(FINALE_TEXT, x, y, {
      onStart: function () {
        setTimeout(function () {
          if (show.token === token && show.busy) {
            triggerGiantCharacters(x, y);
          }
        }, (textFx.flyTotal + textFx.holdTotal + 0.82) * 1000);
      }
    });

    if (show.releaseTimer) clearTimeout(show.releaseTimer);
    show.releaseTimer = setTimeout(function () {
      if (show.token === token) releaseShow();
    }, BIG_SHOW_DURATION * 1000);
  }

  function releaseShow() {
    if (show.releaseTimer) {
      clearTimeout(show.releaseTimer);
      show.releaseTimer = 0;
    }
    if (show.safetyTimer) {
      clearTimeout(show.safetyTimer);
      show.safetyTimer = 0;
    }
    show.busy = false;
    show.token++;

    if (hudHiddenByShow) {
      /* 零点之后倒计时已经散开了，不再把它重新显示出来。 */
      if (!countdownDispersed) dom.hud.classList.remove('hide');
      hudHiddenByShow = false;
    }
    nextAuto = elapsed + 0.9;

    if (typeof maybeShowHint === 'function') maybeShowHint();
    if (typeof refreshControls === 'function') refreshControls();
  }

  function updateAutoFire(t) {
    if (!unlocked) return;
    if (autoShowPending) return;
    if (anyOverlayOpen()) return;
    if (isPublicBusy()) return;
    if (t < nextAuto) return;

    /* 普通烟花多一些：每轮 1~3 朵，间隔也更短；声音会自动压低。 */
    nextAuto = t + rand(0.80, 1.62);

    var count = 1;
    var roll = Math.random();
    if (roll < 0.14) count = 3;
    else if (roll < 0.48) count = 2;

    for (var i = 0; i < count; i++) {
      if (rockets.length >= 14) break;
      var x = W * rand(0.12, 0.88);
      var y = H * rand(0.07, 0.34);
      launchRocket(x, y, pickTypeFromBag(), null, 0.32);
    }
  }

  /* ============================================================
     10. 愿望：写下 → 飞上天空 → 变成属于你的文字烟花
     ============================================================ */
  var wishComposing = false;

  function updateWishCount() {
    var n = splitChars(dom.wishInput.value).length;
    dom.wishCount.textContent = Math.min(n, WISH_MAX) + ' / ' + WISH_MAX;
  }

  function enforceWishLimit() {
    var arr = splitChars(dom.wishInput.value);
    if (arr.length > WISH_MAX) {
      dom.wishInput.value = arr.slice(0, WISH_MAX).join('');
      try {
        var len = dom.wishInput.value.length;
        dom.wishInput.setSelectionRange(len, len);
      } catch (err) {}
    }
    updateWishCount();
  }

  function openWish() {
    if (!unlocked) {
      showLockedToast();
      return;
    }
    if (dom.wishLayer.classList.contains('open')) return;

    dom.wishLayer.classList.add('open');
    dom.wishLayer.setAttribute('aria-hidden', 'false');
    updateWishCount();
    hideHint();

    setTimeout(function () {
      if (!dom.wishLayer.classList.contains('open')) return;
      try { dom.wishInput.focus(); } catch (err) {}
    }, 180);
  }

  function closeWish() {
    if (!dom.wishLayer.classList.contains('open')) return;
    dom.wishLayer.classList.remove('open');
    dom.wishLayer.setAttribute('aria-hidden', 'true');
    try { dom.wishInput.blur(); } catch (err) {}
    flushDeferredResize();
  }

  function formatWishText(text) {
    var arr = splitChars(String(text).replace(/\s+/g, ' ').trim());
    if (!arr.length) arr = splitChars(WISH_DEFAULT);
    if (arr.length > WISH_MAX) arr = arr.slice(0, WISH_MAX);
    if (arr.length > 6) {
      return arr.slice(0, 6).join('') + '\n' + arr.slice(6).join('');
    }
    return arr.join('');
  }

  function flyWishPaper(text) {
    var anchor = textAnchor();
    var startX = W * 0.5;
    var startY = H * 0.56;
    var endX = anchor.x;
    var endY = anchor.y + H * 0.02;
    var duration = 900;

    var el = document.createElement('div');
    el.className = 'wish-fly';
    el.textContent = formatWishText(text);
    el.style.left = startX + 'px';
    el.style.top = startY + 'px';
    el.style.opacity = '1';
    el.style.transform = 'translate(-50%, -50%) scale(1) rotate(-2deg)';
    document.body.appendChild(el);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.style.left = endX + 'px';
        el.style.top = endY + 'px';
        el.style.transform = 'translate(-50%, -50%) scale(0.18) rotate(16deg)';
        el.style.opacity = '0';
      });
    });

    /* 纸飞机（愿望纸）一路向上，留下一条细碎的金色轨迹 */
    var started = performance.now();
    (function trail() {
      if (!el.parentNode) return;
      var k = clamp((performance.now() - started) / duration, 0, 1);
      if (k > 0.96) return;
      var e = 1 - Math.pow(1 - k, 2.2);
      var x = startX + (endX - startX) * e;
      var y = startY + (endY - startY) * e;
      sparks.push({
        mode: 0,
        x: x + rand(-7, 7),
        y: y + rand(-5, 5),
        px: x, py: y,
        vx: rand(-0.45, 0.45),
        vy: rand(-0.8, -0.15),
        life: 1,
        decay: 0.030 + Math.random() * 0.020,
        size: 1.0 + Math.random() * 1.8,
        hue: 42 + Math.random() * 12,
        sat: 100,
        light: 78 + Math.random() * 16,
        grav: 0.010
      });
      setTimeout(trail, 48);
    })();

    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      launchWishFirework(text);
    }, duration + 40);
  }

  function launchWishFirework(text) {
    wishPending = false;

    var x = W * 0.5;
    var y = H * 0.30;

    /* 许愿烟花的第一层：一小圈很轻的暖色星火，然后才是许愿文字 */
    var ring = 64;
    for (var i = 0; i < ring; i++) {
      var ang = (i / ring) * TAU + rand(-0.05, 0.05);
      var sp = Math.max(1.1, H * 0.0026) * rand(0.65, 1.05);
      sparks.push({
        mode: 0,
        x: x, y: y, px: x, py: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 0.15,
        life: 1,
        decay: 0.010 + Math.random() * 0.008,
        size: Math.max(1.2, H * 0.0028) * rand(0.75, 1.25),
        hue: 44 + rand(-6, 8),
        sat: 88 + Math.random() * 12,
        light: 80 + Math.random() * 15,
        grav: 0.018,
        twinkle: Math.random() < 0.36,
        twSpeed: 9 + Math.random() * 10,
        twPhase: Math.random() * TAU
      });
    }
    /* 一小把飘得更慢的星尘 */
    for (var j = 0; j < 24; j++) {
      var a2 = Math.random() * TAU;
      var r2 = rand(8, 42) * Math.min(1, H / 800);
      sparks.push({
        mode: 0,
        x: x + Math.cos(a2) * r2,
        y: y + Math.sin(a2) * r2,
        px: x, py: y,
        vx: rand(-0.35, 0.35),
        vy: rand(-1.2, -0.35),
        life: 1,
        decay: 0.016 + Math.random() * 0.012,
        size: Math.max(1.0, H * 0.0022) * rand(0.6, 1.1),
        hue: 45 + Math.random() * 12,
        sat: 65,
        light: 86 + Math.random() * 12,
        grav: -0.002
      });
    }

    finaleFlash = Math.max(finaleFlash, 0.22);
    Sound.wishArrive();
    enqueueTextShow(formatWishText(text), x, y, { hideHud: true });
  }

  function submitWish() {
    if (!dom.wishLayer.classList.contains('open')) return;
    if (!unlocked) {
      showLockedToast();
      return;
    }
    if (isShowRunning() || isTextBusy() || fireballs.length > 0 || wishPending) {
      showToast('等这一刻先落定');
      return;
    }

    /* 用户已经主动许愿，就让自动大烟花退后，不和纸飞机抢时间。 */
    clearAutoShow();

    var raw = dom.wishInput.value.replace(/\s+/g, ' ').trim();
    var arr = splitChars(raw);
    if (!arr.length) arr = splitChars(WISH_DEFAULT);
    if (arr.length > WISH_MAX) arr = arr.slice(0, WISH_MAX);
    var wish = arr.join('');

    closeWish();
    dom.wishInput.value = '';
    updateWishCount();
    hideHint();

    Sound.wishSend();
    wishPending = true;
    flyWishPaper(wish);
  }

  /* ============================================================
     12. 界面：开场、倒计时、锁定、按钮与提示
     ============================================================ */
  var KEEP_SCREEN_AWAKE = true; /* 零点前十分钟 / 解锁后，自动申请屏幕常亮 */
  var hintShownOnce = false;
  var hintDelayTimer = 0;
  var prevCount = { d: '', h: '', m: '', s: '' };
  var lastTime = 0;
  var perfAccum = 0;
  var perfFrames = 0;

  function setUnit(key, text) {
    if (prevCount[key] === text) return;
    prevCount[key] = text;
    var el = key === 'd' ? dom.numD :
             key === 'h' ? dom.numH :
             key === 'm' ? dom.numM : dom.numS;
    el.textContent = text;
    el.classList.remove('tick');
    void el.offsetWidth;
    el.classList.add('tick');
  }

  function tickCountdown() {
    var diff = TARGET.time - Date.now();
    if (diff <= 0 && !timeReached) handleTimeReached();

    if (diff < 0) diff = 0;
    var total = Math.floor(diff / 1000);
    setUnit('d', pad2(Math.floor(total / 86400)));
    setUnit('h', pad2(Math.floor((total % 86400) / 3600)));
    setUnit('m', pad2(Math.floor((total % 3600) / 60)));
    setUnit('s', pad2(total % 60));

    if (!unlocked) {
      var newLabel = total > 0 && total <= 60
        ? '再等一会儿，烟花就要醒了'
        : '元旦零点 · 烟花和愿望会醒来';
      if (dom.lockText.textContent !== newLabel) dom.lockText.textContent = newLabel;
    }
  }

  function applyUnlockedUI() {
    dom.body.classList.remove('is-locked');
    dom.body.classList.add('is-unlocked');
    refreshControls();
  }

  /* 倒计时归零：数字和文字像云、烟花一样散开。
     它只做一次，不等待、不阻塞；大烟花会在同一时刻开始升空。 */
  function dissolveCountdown() {
    if (countdownDispersed) return;
    countdownDispersed = true;

    var visible = entered && !dom.hud.classList.contains('hide');
    if (visible) {
      var rects = [];
      var nums = dom.hud.querySelectorAll('.num');
      for (var i = 0; i < nums.length; i++) {
        var r = nums[i].getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        }
      }
      if (typeof spawnCountdownDust === 'function') spawnCountdownDust(rects);
      dom.hud.classList.add('dissolve');
      setTimeout(function () {
        dom.hud.classList.remove('dissolve');
        dom.hud.classList.add('hide');
      }, 1280);
    } else {
      dom.hud.classList.add('hide');
    }
  }

  function handleTimeReached() {
    if (timeReached) return;
    timeReached = true;
    dom.eyebrow.textContent = '元旦快乐';

    if (!unlocked) {
      unlocked = true;
      autoShowPending = AUTO_BIG_SHOW_ON_UNLOCK;
      applyUnlockedUI();
    } else {
      /* 测试模式：倒计时真的走到了零点，也同样散开；功能本来就开着。 */
      if (testMode && AUTO_BIG_SHOW_IN_TEST_MODE) {
        autoShowPending = true;
      }
    }

    dissolveCountdown();
    if (entered) Sound.unlockChime();

    /* 不等倒计时退场：大烟花在归零的这一刻立刻开始升空。 */
    if (autoShowPending) {
      if (entered && !anyOverlayOpen() && !isPublicBusy()) {
        startBigShow('auto');
      } else {
        armAutoShow(180);
      }
    } else if (entered) {
      setTimeout(maybeShowHint, 900);
    }

    refreshControls();
  }

  /* ============================================================
     Toast / 提示 / 控制按钮状态
     ============================================================ */
  function showToast(text, duration) {
    if (!dom.toast) return;
    var now = performance.now();
    if (now - toastLock < 160) return;
    toastLock = now;
    dom.toast.textContent = text;
    dom.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('show');
    }, duration || 2000);
  }

  function showLockedToast() {
    var remaining = TARGET.time - Date.now();
    if (remaining > 0 && remaining <= 60000) {
      showToast('快到了，再等几秒');
    } else {
      showToast('元旦零点，烟花和愿望会醒来');
    }
  }

  function requireUnlocked() {
    if (unlocked) return true;
    showLockedToast();
    return false;
  }

  function hideHint() {
    if (hintDelayTimer) {
      clearTimeout(hintDelayTimer);
      hintDelayTimer = 0;
    }
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = 0;
    }
    dom.hint.classList.remove('show');
  }

  function dismissHint() {
    hintDismissed = true;
    hideHint();
  }

  function maybeShowHint() {
    if (!entered || !unlocked || hintDismissed || hintShownOnce) return;
    if (autoShowPending || isShowRunning() || anyOverlayOpen()) return;

    hintShownOnce = true;
    hideHint();
    hintShownOnce = true;
    hintDelayTimer = setTimeout(function () {
      hintDelayTimer = 0;
      if (!entered || !unlocked || hintDismissed || anyOverlayOpen() ||
          isShowRunning() || autoShowPending) {
        hintShownOnce = false;
        return;
      }
      dom.hint.classList.add('show');
      hintTimer = setTimeout(function () {
        dom.hint.classList.remove('show');
        hintTimer = 0;
      }, 10000);
    }, 700);
  }

  function refreshControls() {
    var busy = isPublicBusy() || !unlocked;
    var key = (busy ? '1' : '0') + (unlocked ? '1' : '0');
    if (key === lastControlBusy) return;
    lastControlBusy = key;

    var dim = busy && unlocked;
    dom.bigBtn.classList.toggle('is-busy', dim);
    dom.wishBtn.classList.toggle('is-busy', dim);
    dom.bigBtn.setAttribute('aria-disabled', busy ? 'true' : 'false');
    dom.wishBtn.setAttribute('aria-disabled', busy ? 'true' : 'false');
  }

  /* ============================================================
     声音开关
     ============================================================ */
  function updateSoundButton() {
    if (!dom.soundBtn) return;
    var muted = Sound.isMuted();
    dom.soundBtn.classList.toggle('muted', muted);
    dom.soundBtn.setAttribute('aria-label', muted ? '开启声音' : '关闭声音');
    dom.soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
  }

  function onSoundToggle() {
    if (!Sound.supported()) {
      showToast('这个浏览器暂时不支持声音');
      return;
    }
    if (!Sound.isStarted()) Sound.start();
    var muted = Sound.setMuted(!Sound.isMuted());
    updateSoundButton();
    if (!muted) Sound.uiTick();
    showToast(muted ? '已静音' : '声音已开启', 1400);
  }

  /* ============================================================
     开场
     ============================================================ */
  function enterScene() {
    if (entered) return;
    entered = true;
    dom.body.classList.add('is-entered');

    /* 必须在用户点击的手势里创建 / 恢复 AudioContext。 */
    Sound.start();

    dom.curtain.classList.add('leaving');
    setTimeout(function () {
      dom.curtain.setAttribute('aria-hidden', 'true');
      dom.curtain.hidden = true;
    }, 1050);

    if (unlocked && WAIT_FOR_NEW_YEAR === 1) Sound.unlockChime();

    if (autoShowPending) {
      armAutoShow(900);
    } else if (unlocked) {
      setTimeout(maybeShowHint, 950);
    }

    if (unlocked) nextAuto = Math.max(nextAuto, elapsed + 1.6);
    maybeRequestWakeLock();
    refreshControls();
  }

  /* ============================================================
     大烟花
     ============================================================ */
  function requestBigFirework() {
    if (!requireUnlocked()) return;
    dismissHint();
    if (isPublicBusy()) {
      showToast('等这一幕落完');
      return;
    }
    Sound.bigChime();
    startBigShow('button');
  }

  /* ============================================================
     屏幕常亮（安卓 Chrome 支持，不支持就算了）
     ============================================================ */
  function maybeRequestWakeLock() {
    if (!KEEP_SCREEN_AWAKE) return;
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    if (document.hidden || !entered || wakeLock) return;

    var remaining = TARGET.time - Date.now();
    if (!unlocked && remaining > 10 * 60 * 1000) return;

    try {
      navigator.wakeLock.request('screen').then(function (lock) {
        wakeLock = lock;
        lock.addEventListener('release', function () {
          wakeLock = null;
        });
      }).catch(function () {});
    } catch (err) {}
  }

  function releaseWakeLock() {
    if (!wakeLock) return;
    try { wakeLock.release(); } catch (err) {}
    wakeLock = null;
  }

  /* ============================================================
     画布上的触摸与拖动
     ============================================================ */
  function getPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onPointerDown(e) {
    if (!entered) return;
    if (!unlocked) {
      showLockedToast();
      return;
    }

    var pt = getPoint(e);
    var now = performance.now();

    /* 双击天空：放一场大烟花；单击仍然是普通烟花。
       第一次点击可能已经放出一颗小烟花，所以双击时天上会多一颗小的，
       但大烟花会马上接上，不会被拖慢。 */
    var sinceLast = now - lastTapFire;
    var isDoubleTap = (sinceLast > 0 && sinceLast < 320 &&
                       Math.abs(pt.x - lastTapFireX) < 64 &&
                       Math.abs(pt.y - lastTapFireY) < 64);
    lastTapFire = now;
    lastTapFireX = pt.x;
    lastTapFireY = pt.y;

    if (isDoubleTap) {
      dismissHint();
      if (isPublicBusy()) {
        showToast('等这一幕落完');
        return;
      }
      lastTapFire = 0;
      Sound.bigChime();
      startBigShow('tap');
      return;
    }

    if (sinceLast < 80 || rockets.length >= 12) return;
    dismissHint();
    launchRandomFireworkAt(pt.x, pt.y, 0.64);
  }

  /* ============================================================
     事件绑定
     ============================================================ */
  function bindEvents() {
    /* 每次触摸/点击都先把被系统挂起的音频叫醒，再执行后续动作。 */
    document.addEventListener('pointerdown', function () {
      Sound.kick();
    }, { passive: true, capture: true });
    document.addEventListener('click', function () {
      Sound.kick();
    }, { passive: true, capture: true });

    dom.curtain.addEventListener('click', enterScene);
    dom.soundBtn.addEventListener('click', onSoundToggle);

    dom.bigBtn.addEventListener('click', requestBigFirework);

    dom.wishBtn.addEventListener('click', function () {
      if (!requireUnlocked()) return;
      dismissHint();
      if (isPublicBusy()) {
        showToast('等这一刻先落定');
        return;
      }
      openWish();
    });

    dom.wishClose.addEventListener('click', function (e) {
      e.stopPropagation();
      closeWish();
    });
    dom.wishCancel.addEventListener('click', function (e) {
      e.stopPropagation();
      closeWish();
    });
    dom.wishSend.addEventListener('click', function (e) {
      e.stopPropagation();
      submitWish();
    });
    dom.wishLayer.addEventListener('click', function (e) {
      if (e.target === dom.wishLayer) closeWish();
    });

    dom.wishInput.addEventListener('compositionstart', function () {
      wishComposing = true;
    });
    dom.wishInput.addEventListener('compositionend', function () {
      wishComposing = false;
      enforceWishLimit();
    });
    dom.wishInput.addEventListener('input', function () {
      if (!wishComposing) enforceWishLimit();
      else updateWishCount();
    });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: true });

    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    window.addEventListener('resize', requestResize);
    window.addEventListener('orientationchange', function () {
      setTimeout(requestResize, 160);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (dom.wishLayer.classList.contains('open')) closeWish();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        releaseWakeLock();
        return;
      }
      lastTime = performance.now();
      tickCountdown();
      maybeRequestWakeLock();
      if (autoShowPending && entered) armAutoShow(280);
    });
  }

  /* ============================================================
     主循环
     ============================================================ */
  function frame(now) {
    if (!lastTime) lastTime = now;
    var rawDelta = (now - lastTime) / 1000;
    /* 上限放宽到 0.08 秒：低帧率设备上，烟花与倒计时不至于明显慢于真实时间。
       再大的卡顿仍然会被截断，避免粒子一次跳太远。 */
    var dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;
    var k = dt * 60;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fxCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(bgCanvas, 0, 0, W, H);

    drawStars(elapsed);
    drawMeteors(elapsed, dt);

    fxCtx.globalCompositeOperation = 'source-over';
    fxCtx.globalAlpha = 1;
    fxCtx.clearRect(0, 0, W, H);
    inkList.length = 0;

    updateAutoFire(elapsed);
    updateRockets(k, dt);
    updateSparks(k, dt);
    updateTextFirework(dt, k);
    drawTextFirework();
    updateFireballs(dt);
    drawFireballs();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.drawImage(fxC, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    drawInkParticles();

    if (finaleFlash > 0.01) {
      ctx.fillStyle = 'rgba(255, 242, 205, ' + finaleFlash.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      finaleFlash *= Math.pow(0.84, k);
      if (finaleFlash < 0.004) finaleFlash = 0;
    } else {
      finaleFlash = 0;
    }

    updateSnow(dt, elapsed);
    drawSnow(elapsed);

    /* 自适应清晰度：连续偏慢时，把渲染分辨率从 2 倍屏慢慢降到 1.25 倍。
       清晰度让位给流畅度，只降不升，避免来回抖动。 */
    if (rawDelta > 0 && rawDelta < 0.25) {
      perfAccum += rawDelta;
      perfFrames++;
    }
    if (perfFrames >= 90) {
      var avgFrame = perfAccum / perfFrames;
      perfAccum = 0;
      perfFrames = 0;
      if (elapsed > 4 && avgFrame > 0.043 && DPR_CAP > 1.25 && !document.hidden) {
        DPR_CAP = Math.max(1.25, DPR_CAP - 0.35);
        resize();
      }
    }

    refreshControls();
    requestAnimationFrame(frame);
  }

  /* ============================================================
     启动
     ============================================================ */
  function init() {
    collectDom();
    setupCanvas();

    dom.body.classList.toggle('is-test', testMode);
    dom.testBadge.hidden = !testMode;

    if (unlocked) {
      dom.body.classList.remove('is-locked');
      dom.body.classList.add('is-unlocked');
    } else {
      dom.body.classList.add('is-locked');
      dom.body.classList.remove('is-unlocked');
    }
    if (countdownDispersed) dom.hud.classList.add('hide');

    dom.eyebrow.textContent = timeReached
      ? '元旦快乐'
      : '距离 ' + GIFT_YEAR + ' 元旦 还有';

    var c = toCN(TARGET.time);
    dom.sub.textContent = c.y + ' 年 ' + c.m + ' 月 ' + c.d + ' 日 · 星期' + WEEK[c.w];
    document.title = '给雪人的元旦 · ' + GIFT_YEAR;
    var curtainYear = dom.curtain ? dom.curtain.querySelector('.curtain-year') : null;
    if (curtainYear) curtainYear.textContent = GIFT_YEAR + ' · 元旦';

    updateSoundButton();

    var note = dom.curtain ? dom.curtain.querySelector('.curtain-note') : null;
    if (note) {
      if (!Sound.supported()) note.textContent = '当前浏览器不支持声音';
      else if (Sound.isMuted()) note.textContent = '当前静音 · 进入后点右上角小喇叭';
    }

    bindEvents();
    tickCountdown();
    setInterval(tickCountdown, 250);

    resize();
    lastTime = performance.now();
    requestAnimationFrame(frame);

    setInterval(function () {
      maybeRequestWakeLock();
    }, 20000);
  }

  init();
})();
