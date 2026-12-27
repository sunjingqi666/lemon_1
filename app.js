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
      以后想再送给别人，只改这里和 LETTER 里的名字即可。
  */
  var GIFT_YEAR = 2027;

  /*  倒计时真正归零的那一刻，要不要自动点燃引线、放第一场烟花？
      true  = 自动（推荐，收礼的人只需要看着）
      false = 不自动，等人自己来点。
  */
  var AUTO_IGNITE_ON_UNLOCK = true;

  /*  WAIT_FOR_NEW_YEAR = 0 的测试模式下，是否也自动放第一场。
      建议保持 false，这样一打开就能直接测试火把、信、愿望、切换模式。 */
  var AUTO_IGNITE_IN_TEST_MODE = false;

  /*  压轴文字与许愿默认值 */
  var FINALE_TEXT = '元旦快乐';
  var WISH_DEFAULT = '平安喜乐';
  var WISH_MAX = 12;

  /* ============================================================
     【改信内容：只改下面这个 LETTER】
     title       —— 信纸最上面的抬头
     paragraphs  —— 信的正文。数组里每一个字符串就是一段，会自动逐字、
                    带着打字机效果跳出来。想加一段就加一行，想删就删一行。
                    段落里可以用中文标点，不需要自己写换行。
     signoff     —— 落款
     seal        —— 右下角小印章里的那个字（单字最好看）；不需要就改成 ''
     ============================================================ */
  var LETTER = {
    title: '致 雪人',
    paragraphs: [
      '见字如面。',
      '这一路走来，谢谢你在课间递过来的那半块橡皮，在我不想说话的时候安静地坐在旁边，在每一个普通的早晨对我说“早啊”。',
      '新的一年，愿你想去的地方都能抵达，想见的人都在身边，想做的事都有回音。愿你被这个世界温柔以待，也永远有勇气去温柔地对待这个世界。',
      '烟花是我放的，愿望是你许的。剩下的，交给时间。'
    ],
    signoff: '—— 柠檬',
    seal: '柠'
  };

  /*  打字机速度：每个字之间停顿的毫秒数（越小越快）。
      标点后面的停顿单独由 TYPE_PUNCT_PAUSE 控制。 */
  var TYPE_SPEED = 42;
  var TYPE_PUNCT_PAUSE = 170;

  /*  三个烟花模式。切换按钮会按这个顺序循环。 */
  var SHOW_MODES = [
    { key: 'bless', name: '元旦快乐' },
    { key: 'duo', name: '柠檬与雪人' },
    { key: 'rain', name: '漫天星雨' }
  ];

  /*  每个模式从烟花升空到落座后，画面展示的时长（秒）。
      模式 0 包含文字和角色，所以最长。 */
  var SHOW_DURATIONS = [6.9, 4.0, 4.4];

  /*  背景音乐与音效（全部用 Web Audio 现场合成，不需要任何音频文件）。
      CUSTOM_BGM_URL：如果你有一首更喜欢的歌/曲，把它放在同目录，
                      比如 'bgm.mp3'，填在这里即可换成它；留空则用内置音乐。
      MUSIC_VOLUME：背景音乐总线音量，建议 0.18 ~ 0.34。
      SFX_VOLUME：烟花、打字、信件音效总线音量，建议 0.40 ~ 0.65。
      CUSTOM_BGM_VOLUME：外接音乐的音量（0 ~ 1），内置音乐用 MUSIC_VOLUME。
  */
  var CUSTOM_BGM_URL = '';
  var MUSIC_VOLUME = 0.27;
  var CUSTOM_BGM_VOLUME = 0.34;
  var SFX_VOLUME = 0.50;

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
  function clampChars(str, max) {
    var arr = splitChars(str);
    return arr.length > max ? arr.slice(0, max).join('') : arr.join('');
  }
  function isPunctuation(ch) {
    return /[，。！？、；：…—,.!?;:]/.test(ch);
  }
  function toCN(ms) {
    var d = new Date(ms + 8 * 3600 * 1000);
    return {
      y: d.getUTCFullYear(), m: d.getUTCMonth() + 1,
      d: d.getUTCDate(), w: d.getUTCDay()
    };
  }
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  /* 安卓手机上的轻震动，有就用，没有就算了。 */
  function vibrate(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch (err) {}
  }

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

  /* 页面一打开时，如果已经过了零点（或者测试模式），自动首场要不要排队。 */
  var autoShowPending =
    (WAIT_FOR_NEW_YEAR === 1 && !testMode && unlocked && AUTO_IGNITE_ON_UNLOCK) ||
    (testMode && AUTO_IGNITE_IN_TEST_MODE);

  var entered = false;
  var currentMode = 0;

  /* 全局展示锁：从火焰球/引线开始，到这一场完全落幕。 */
  var show = {
    busy: false,
    token: 0,
    releaseTimer: 0,
    safetyTimer: 0,
    mode: 0
  };

  var autoPollTimer = 0;
  var hudHiddenByShow = false;
  var wishPending = false; /* 愿望纸还在飞向烟花筒的那 0.7 秒 */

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
  var smoke = [];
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
  var giantUntil = 0;
  var tubeAlpha = 1;
  var finaleFlash = 0;
  var fuseBurn = {
    active: false,
    progress: 0,
    cx: 0,
    topY: 0,
    tubeW: 0,
    leadLen: 0
  };
  var torch = {
    rx: 0.86, ry: 0, x: 0, y: 0, angle: 0,
    inited: false, dragging: false,
    grabDX: 0, grabDY: 0
  };

  /* 愿望/信 的弹层状态 */
  var letterType = {
    active: false,
    done: false,
    token: 0,
    timer: 0,
    plan: [],
    current: 0,
    cursor: null,
    signShown: false
  };
  var toastTimer = 0;
  var toastLock = 0;
  var hintTimer = 0;
  var hintDismissed = false;
  var lastTapFire = 0;

  /* 声音与模式相关的临时状态 */
  var lastShowModeToast = '';
  var lastControlBusy = null;
  var enteredTimestamp = 0;
  var wakeLock = null;

  /* 下面这些在各自章节里定义得更细 */
  var FUSE_BURN_DURATION = 1.0;
  var FIREWORK_HUES = [
    0, 12, 30, 45, 50, 120, 150, 170, 190,
    205, 220, 245, 270, 300, 330, 345
  ];
  var MODE_BAGS = [
    ['peony', 'willow', 'ring', 'double', 'heart', 'lemon', 'snowman', 'sparkle',
     'peony', 'lemon', 'snowman', 'peony'],
    ['lemon', 'lemon', 'snowman', 'snowman', 'heart', 'double', 'ring', 'peony',
     'sparkle', 'lemon', 'snowman'],
    ['peony', 'willow', 'ring', 'double', 'sparkle', 'peony', 'willow', 'heart',
     'lemon', 'snowman', 'double']
  ];
  var typeBag = [];
  var typeBagMode = -1;
  var MAX_TILT = 0.52;
  var TUBE_X_RATIO = 0.66;

  /* ============================================================
     03. 声音：全部由 Web Audio 现场合成，不依赖音频文件
     ------------------------------------------------------------
     如果以后想换成自己的歌：
       · 把 bgm.mp3 放在 index.html 同一个目录
       · 把上面的 CUSTOM_BGM_URL 改成 'bgm.mp3'
       · 想静音就点右上角的小喇叭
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
    var customAudio = null;
    var customFailed = false;
    var synthesizing = false;
    var synthTimer = 0;
    var nextLoopAt = 0;
    var loopIndex = 0;
    var bgmDuck = 1;
    var muted = false;

    var STORAGE_KEY = 'snowman_newyear_muted_v1';
    var BPM = 66;
    var BEAT = 60 / BPM;
    var LOOP_BEATS = 32;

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
          var t = i / len;
          var env = Math.pow(1 - t, decay);
          var white = Math.random() * 2 - 1;
          last += 0.22 * (white - last); /* 稍微压暗一点混响，不刺耳 */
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
      compressor.threshold.value = -17;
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
      musicBus.gain.value = MUSIC_VOLUME * bgmDuck;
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

    function setParam(param, value, timeConstant) {
      var t = ctx.currentTime;
      var cur = param.value;
      if (param.cancelAndHoldAtTime) {
        param.cancelAndHoldAtTime(t);
      } else if (param.cancelScheduledValues) {
        param.cancelScheduledValues(t);
      }
      param.setValueAtTime(cur, t);
      param.setTargetAtTime(value, t, timeConstant || 0.1);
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
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + 1.5);
      g.gain.setValueAtTime(Math.max(0.0002, vol), t + Math.max(1.6, dur - 1.8));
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
      src.stop(t + dur + 0.06);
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
    /* D 宫五声音阶的 8 小节小曲：D 大调的柔和钢琴/风铃。
       速度慢，音量小，留在人声与烟花后面。
       和弦进行：D - Bm - G - A × 2 */
    var CHORDS = [
      { notes: [50, 57, 62, 66], root: 38 },   /* D  */
      { notes: [47, 54, 59, 62], root: 35 },   /* Bm */
      { notes: [43, 50, 55, 59, 62], root: 31 }, /* G  */
      { notes: [45, 52, 57, 61, 64], root: 33 }  /* A  */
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

    function scheduleLoop(t0, index) {
      if (!ctx) return;
      for (var bar = 0; bar < 8; bar++) {
        var chord = CHORDS[PROGRESSION[bar]];
        var t = t0 + bar * 4 * BEAT;
        for (var n = 0; n < chord.notes.length; n++) {
          pad(chord.notes[n], t, 4 * BEAT + 2.1, 0.023, (n % 2 ? 0.16 : -0.16));
        }
        if (index % 2 === 0) {
          pluck(chord.root, t, 3.0, 0.035, 0);
        }
      }
      for (var i = 0; i < MELODY.length; i++) {
        var m = MELODY[i];
        var when = t0 + m[0] * BEAT;
        var dur = Math.max(0.65, m[1] * BEAT * 1.65);
        var pan = clamp((m[2] - 72) / 30, -0.35, 0.35);
        pluck(m[2], when, dur, 0.052 * m[3], pan);
        if (index % 2 === 1) {
          pluck(m[2] - 12, when, dur * 1.15, 0.018 * m[3], -pan);
        }
      }
      for (var s = 0; s < SPARKLES.length; s++) {
        bell(SPARKLES[s][1], t0 + SPARKLES[s][0] * BEAT, 0.026, 0.28);
      }
    }

    function scheduleSynthAhead() {
      if (!ctx || !started || muted) return;
      if (ctx.state !== 'running') return;
      if (!nextLoopAt || nextLoopAt < ctx.currentTime - 0.5) {
        nextLoopAt = ctx.currentTime + 0.25;
      }
      while (nextLoopAt < ctx.currentTime + 1.4) {
        scheduleLoop(nextLoopAt, loopIndex++);
        nextLoopAt += LOOP_BEATS * BEAT;
      }
    }

    function startSynth() {
      if (!ctx || synthesizing) return;
      synthesizing = true;
      nextLoopAt = ctx.currentTime + 0.25;
      scheduleSynthAhead();
      synthTimer = window.setInterval(scheduleSynthAhead, 320);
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
          customAudio.volume = clamp(CUSTOM_BGM_VOLUME * bgmDuck, 0, 1);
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

    /* ---------------- 对外：启动/静音/压低音乐 ---------------- */

    function start() {
      if (!ctx) init();
      if (!ctx) return;
      if (!started) {
        started = true;
        try {
          var rp = ctx.resume();
          if (rp && rp.catch) rp.catch(function () {});
        } catch (err) {}
      } else if (ctx.state === 'suspended' && !document.hidden) {
        try {
          var rp2 = ctx.resume();
          if (rp2 && rp2.catch) rp2.catch(function () {});
        } catch (err) {}
      }
      if (!muted) {
        setParam(master.gain, 1, 0.30);
        startMusic();
      } else {
        master.gain.value = 0;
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
        setParam(master.gain, 0, 0.07);
        if (customAudio) {
          try { customAudio.pause(); } catch (err) {}
        }
      } else {
        if (!started) {
          start();
        } else {
          if (ctx.state === 'suspended') {
            try {
              var rp = ctx.resume();
              if (rp && rp.catch) rp.catch(function () {});
            } catch (err) {}
          }
          setParam(master.gain, 1, 0.25);
          startMusic();
        }
      }
      return muted;
    }

    function duck(factor) {
      bgmDuck = clamp(factor, 0.12, 1);
      if (!ctx) return;
      setParam(musicBus.gain, MUSIC_VOLUME * bgmDuck, 0.12);
      if (customAudio) {
        try { customAudio.volume = clamp(CUSTOM_BGM_VOLUME * bgmDuck, 0, 1); } catch (err) {}
      }
    }

    /* ---------------- 对外的具体音效 ---------------- */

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
      g.gain.linearRampToValueAtTime(0.026 * s, t + 0.04);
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
      var soft = (type === 'lemon' || type === 'snowman' || type === 'heart');
      thump(t, 0.52, (soft ? 0.075 : 0.115) * s, soft ? 170 : 135, soft ? 72 : 55);
      noiseHit(t, 0.55, (soft ? 0.055 : 0.075) * s, 'lowpass', 1000, 180, pan || 0, 0.6);
      noiseHit(t + 0.05, type === 'willow' ? 0.95 : 0.40,
               (type === 'willow' ? 0.034 : 0.026) * s, 'highpass', 1800, 950, pan || 0, 0.9);
      if (type === 'heart') {
        chime(76, t + 0.10, 0.026 * s, pan || 0, 1.3);
        chime(81, t + 0.20, 0.022 * s, pan || 0, 1.5);
      } else if (type === 'lemon') {
        chime(79, t + 0.07, 0.024 * s, pan || 0, 0.9);
        chime(84, t + 0.15, 0.018 * s, pan || 0, 1.0);
      } else if (type === 'snowman') {
        chime(74, t + 0.08, 0.026 * s, pan || 0, 1.1);
        chime(81, t + 0.22, 0.020 * s, pan || 0, 1.2);
      } else if (type === 'sparkle') {
        chime(86, t + 0.06, 0.016 * s, pan || 0, 0.8);
        chime(90, t + 0.16, 0.012 * s, pan || 0, 0.9);
      }
    }

    function fuse() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.005;
      var src = ctx.createBufferSource();
      src.buffer = crackleBuf;
      src.playbackRate.value = 0.95;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2600;
      f.Q.value = 0.7;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.060, t + 0.04);
      g.gain.setValueAtTime(0.060, t + 0.75);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.18);
      src.connect(f);
      f.connect(g);
      connectPanned(g, sfxBus, 0.18);
      src.start(t);
      src.stop(t + 1.25);
      noiseHit(t, 0.6, 0.020, 'bandpass', 700, 1800, 0.18, 0.7);
    }

    function letterOpen(pan) {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      noiseHit(t, 0.55, 0.050, 'bandpass', 520, 1550, pan || 0, 0.8);
      noiseHit(t + 0.12, 0.38, 0.026, 'bandpass', 900, 2300, pan || 0, 1.0);
      chime(74, t + 0.10, 0.034, pan || 0, 1.4);
      chime(81, t + 0.22, 0.024, pan || 0, 1.6);
    }

    function letterClose() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      noiseHit(t, 0.34, 0.036, 'bandpass', 1200, 480, 0, 0.7);
    }

    function letterDone() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(86, t, 0.026, 0.18, 1.6);
      chime(81, t + 0.16, 0.020, -0.10, 1.8);
    }

    function stamp() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      thump(t, 0.16, 0.065, 120, 62);
      noiseHit(t, 0.10, 0.026, 'lowpass', 900, 350, 0.05, 0.6);
    }

    function typeTick() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.004;
      var o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = rand(1550, 2350);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.012, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.052);
      o.connect(g);
      connectPanned(g, sfxBus, rand(-0.18, 0.18));
      o.start(t);
      o.stop(t + 0.065);
    }

    function wishSend() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      noiseHit(t, 0.50, 0.040, 'bandpass', 420, 1600, 0, 0.8);
      chime(79, t + 0.08, 0.028, 0, 1.0);
      chime(84, t + 0.19, 0.020, 0, 1.2);
    }

    function wishArrive() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(86, t, 0.024, 0, 1.4);
      chime(81, t + 0.18, 0.020, 0, 1.5);
      noiseHit(t, 0.42, 0.036, 'bandpass', 900, 2600, 0, 0.9);
    }

    function unlockChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.02;
      var notes = [74, 81, 86, 90];
      for (var i = 0; i < notes.length; i++) {
        chime(notes[i], t + i * 0.13, 0.050 - i * 0.007, i % 2 ? 0.2 : -0.2, 2.3);
      }
      noiseHit(t, 0.9, 0.020, 'bandpass', 600, 2200, 0, 0.8);
    }

    function modeChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(76, t, 0.030, -0.12, 1.0);
      chime(83, t + 0.11, 0.024, 0.12, 1.2);
    }

    function giantChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.02;
      var notes = [62, 69, 74, 78];
      for (var i = 0; i < notes.length; i++) {
        chime(notes[i], t + i * 0.10, 0.036, i % 2 ? 0.22 : -0.22, 2.4);
      }
    }

    function textChime() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.01;
      chime(74, t, 0.024, 0, 1.2);
      chime(81, t + 0.10, 0.020, 0, 1.4);
      chime(86, t + 0.20, 0.015, 0, 1.6);
    }

    function uiTick() {
      if (!ready()) return;
      var t = ctx.currentTime + 0.005;
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 880;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.014, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g);
      connectPanned(g, sfxBus, 0);
      o.start(t);
      o.stop(t + 0.07);
    }

    document.addEventListener('visibilitychange', function () {
      if (!ctx || !started) return;
      if (document.hidden) {
        if (customAudio) {
          try { customAudio.pause(); } catch (err) {}
        }
        try { ctx.suspend(); } catch (err) {}
      } else {
        try {
          var rp = ctx.resume();
          if (rp && rp.catch) rp.catch(function () {});
        } catch (err) {}
        if (!muted) {
          if (CUSTOM_BGM_URL && !customFailed && customAudio) {
            try {
              var p = customAudio.play();
              if (p && p.catch) p.catch(function () {});
            } catch (err) {}
          } else {
            startSynth();
          }
        }
      }
    });

    return {
      supported: function () { return supported; },
      isMuted: function () { return muted; },
      isStarted: function () { return started; },
      start: start,
      setMuted: setMuted,
      duck: duck,
      launch: launch,
      explode: explode,
      fuse: fuse,
      letterOpen: letterOpen,
      letterClose: letterClose,
      letterDone: letterDone,
      stamp: stamp,
      typeTick: typeTick,
      wishSend: wishSend,
      wishArrive: wishArrive,
      unlockChime: unlockChime,
      modeChime: modeChime,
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
    dom.letterBtn = document.getElementById('letterBtn');
    dom.showcaseBtn = document.getElementById('showcaseBtn');
    dom.wishBtn = document.getElementById('wishBtn');
    dom.hint = document.getElementById('hint');
    dom.toast = document.getElementById('toast');
    dom.letterLayer = document.getElementById('letterLayer');
    dom.letterPaper = document.getElementById('letterPaper');
    dom.letterTitle = document.getElementById('letterTitle');
    dom.letterBody = document.getElementById('letterBody');
    dom.letterSign = document.getElementById('letterSign');
    dom.letterSignText = document.getElementById('letterSignText');
    dom.letterSeal = document.getElementById('letterSeal');
    dom.letterSkip = document.getElementById('letterSkip');
    dom.letterClose = document.getElementById('letterClose');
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
  function tubeCenterX() { return W * TUBE_X_RATIO; }

  var moonPos = { x: 0, y: 0, r: 0 };
  var glowWarm = null;
  var glowCool = null;
  var smokeSprite = null;

  function makeGlowSprite(kind) {
    var c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    var x = c.getContext('2d');
    var gr = x.createRadialGradient(80, 80, 0, 80, 80, 80);
    if (kind === 'cool') {
      gr.addColorStop(0, 'rgba(225, 238, 255, 0.85)');
      gr.addColorStop(0.28, 'rgba(170, 200, 255, 0.34)');
      gr.addColorStop(0.65, 'rgba(120, 150, 230, 0.08)');
      gr.addColorStop(1, 'rgba(90, 120, 220, 0)');
    } else {
      gr.addColorStop(0, 'rgba(255, 236, 192, 0.95)');
      gr.addColorStop(0.26, 'rgba(255, 176, 86, 0.36)');
      gr.addColorStop(0.62, 'rgba(255, 120, 40, 0.10)');
      gr.addColorStop(1, 'rgba(255, 90, 20, 0)');
    }
    x.fillStyle = gr;
    x.fillRect(0, 0, 160, 160);
    return c;
  }

  function makeSmokeSprite() {
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    var x = c.getContext('2d');
    var gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(226, 225, 232, 0.55)');
    gr.addColorStop(0.45, 'rgba(190, 188, 200, 0.22)');
    gr.addColorStop(1, 'rgba(170, 168, 180, 0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    return c;
  }

  function initSprites() {
    if (glowWarm) return;
    glowWarm = makeGlowSprite('warm');
    glowCool = makeGlowSprite('cool');
    smokeSprite = makeSmokeSprite();
  }

  function drawSprite(sprite, x, y, radius, alpha, scaleY, additive) {
    if (!sprite || alpha <= 0.002 || radius <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
    ctx.globalAlpha = alpha;
    var sy = radius * (scaleY || 1);
    ctx.drawImage(sprite, x - radius, y - sy, radius * 2, sy * 2);
    ctx.restore();
  }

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

  /* 贴地的暖光：火把照在雪上的一小片、烟花筒和灯笼的光。 */
  function drawGroundLights(t) {
    var flick = 0.88 + 0.12 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 23.7);
    var tor = torchHeight();
    var torchAlpha = 0.30 * flick;
    drawSprite(glowWarm, torch.x, torch.y - tor * 0.25, torchHeight() * 4.8,
               torchAlpha * torchVisibleAlpha(), 0.42, true);

    var m = tubeMetrics();
    var tubeA = tubeAlpha;
    drawSprite(glowWarm, tubeCenterX(), m.baseY - 2, m.tubeW * 6.0,
               0.20 * tubeA, 0.38, true);

    /* 两个小灯笼在雪上落下一点暖色 */
    if (tubeA > 0.02) {
      var lx = tubeCenterX();
      drawSprite(glowWarm, lx - m.tubeW * 1.5, m.topY + m.tubeH * 0.12, m.tubeW * 2.6,
                 0.12 * tubeA, 0.7, true);
      drawSprite(glowWarm, lx + m.tubeW * 1.5, m.topY + m.tubeH * 0.12, m.tubeW * 2.6,
                 0.12 * tubeA, 0.7, true);
    }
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
    initSprites();
    syncTorch();
    buildBackground();
  }

  function requestResize() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      if ((dom.wishLayer && dom.wishLayer.classList.contains('open')) ||
          (dom.letterLayer && dom.letterLayer.classList.contains('open'))) {
        resizeDeferred = true;
        return;
      }
      resize();
    }, 120);
  }

  function flushDeferredResize() {
    if (!resizeDeferred) return;
    if ((dom.wishLayer && dom.wishLayer.classList.contains('open')) ||
        (dom.letterLayer && dom.letterLayer.classList.contains('open'))) return;
    resizeDeferred = false;
    resize();
  }

  /* ============================================================
     05. 地面上的烟花筒、火把、引线、烟与升空火球
     ============================================================ */
  var tubeEnergy = 0;

  function torchHeight() { return Math.max(28, Math.min(H * 0.082, 56)); }
  function torchVisibleAlpha() { return 1; }

  function syncTorch() {
    if (!torch.inited) {
      torch.ry = groundBaseY() / H;
      torch.inited = true;
    }
    torch.x = torch.rx * W;
    torch.y = torch.ry * H;
  }

  function torchHit(px, py) {
    var h = torchHeight();
    var halfW = Math.max(h * 0.56, 25);
    return px >= torch.x - halfW && px <= torch.x + halfW &&
           py >= torch.y - h * 1.40 && py <= torch.y + h * 0.20;
  }

  function tubeHit(px, py) {
    var cx = tubeCenterX();
    var m = tubeMetrics();
    return px >= cx - m.tubeW * 0.95 && px <= cx + m.tubeW * 0.95 &&
           py >= m.topY - m.tubeH * 0.62 && py <= m.baseY + 12;
  }

  function computeTiltTarget() {
    var dx = torch.x - tubeCenterX();
    var range = Math.max(60, W * 0.12);
    var factor = clamp(dx / range, -1, 1);
    return -factor * MAX_TILT;
  }

  /* ---------------- 烟花筒 ---------------- */
  function tubeMetrics() {
    var tubeW = Math.max(22, Math.min(W * 0.095, 50));
    var tubeH = Math.max(40, Math.min(H * 0.115, 90));
    var baseY = groundBaseY();
    var topY = baseY - tubeH;
    var topW = tubeW * 0.80;
    return { tubeW: tubeW, tubeH: tubeH, baseY: baseY, topY: topY, topW: topW };
  }

  function drawLantern(lx, ly, r, anchorX, anchorY) {
    ctx.strokeStyle = 'rgba(220, 180, 100, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.lineTo(lx, ly - r * 1.05);
    ctx.stroke();

    var g = ctx.createRadialGradient(lx - r * 0.30, ly - r * 0.30, 0, lx, ly, r * 1.15);
    g.addColorStop(0, '#ff8070');
    g.addColorStop(0.55, '#e12b2b');
    g.addColorStop(1, '#790d0d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(lx, ly, r, r * 1.08, 0, 0, TAU);
    ctx.fill();

    /* 灯笼骨 */
    ctx.strokeStyle = 'rgba(255, 220, 150, 0.22)';
    ctx.lineWidth = Math.max(0.6, r * 0.07);
    ctx.beginPath();
    ctx.ellipse(lx, ly, r * 0.58, r * 1.08, 0, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 215, 122, 0.9)';
    ctx.fillRect(lx - r * 0.62, ly - r * 1.05, r * 1.24, Math.max(1.2, r * 0.16));
    ctx.fillRect(lx - r * 0.62, ly + r * 0.88, r * 1.24, Math.max(1.2, r * 0.16));

    ctx.strokeStyle = 'rgba(255, 200, 90, 0.72)';
    ctx.lineWidth = Math.max(0.8, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(lx, ly + r * 1.04);
    ctx.lineTo(lx, ly + r * 1.62);
    ctx.stroke();
  }

  function drawTube(t) {
    if (tubeAlpha <= 0.01) return;

    var cx = tubeCenterX();
    var m = tubeMetrics();
    var tubeW = m.tubeW;
    var tubeH = m.tubeH;
    var baseY = m.baseY;
    var topY = m.topY;
    var topW = m.topW;
    var bottomW = tubeW;
    var baseH = Math.max(5, tubeH * 0.12);
    var bodyBottomY = baseY - baseH;
    var energy = tubeEnergy;

    ctx.save();
    ctx.globalAlpha = tubeAlpha;
    ctx.globalCompositeOperation = 'source-over';

    /* 雪地上的一小捧雪，给筒子一个落处 */
    var moundGrad = ctx.createLinearGradient(0, baseY - 2, 0, baseY + tubeW * 0.58);
    moundGrad.addColorStop(0, 'rgba(178, 204, 245, 0.26)');
    moundGrad.addColorStop(1, 'rgba(30, 46, 76, 0)');
    ctx.fillStyle = moundGrad;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + tubeW * 0.16, bottomW * 1.18, bottomW * 0.42, 0, 0, TAU);
    ctx.fill();

    /* 影子 */
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, bottomW * 1.02, bottomW * 0.25, 0, 0, TAU);
    ctx.fill();

    /* 底座 */
    var baseW = bottomW * 1.28;
    var baseGrad = ctx.createLinearGradient(cx - baseW / 2, 0, cx + baseW / 2, 0);
    baseGrad.addColorStop(0.00, '#1c1206');
    baseGrad.addColorStop(0.22, '#5e3f16');
    baseGrad.addColorStop(0.50, '#b58a36');
    baseGrad.addColorStop(0.78, '#5e3f16');
    baseGrad.addColorStop(1.00, '#1c1206');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.moveTo(cx - baseW / 2, baseY);
    ctx.lineTo(cx + baseW / 2, baseY);
    ctx.lineTo(cx + baseW * 0.42, bodyBottomY + baseH * 0.2);
    ctx.lineTo(cx - baseW * 0.42, bodyBottomY + baseH * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 214, 120, 0.72)';
    ctx.lineWidth = Math.max(1.2, tubeW * 0.035);
    ctx.beginPath();
    ctx.moveTo(cx - baseW / 2 + 2, baseY - 1);
    ctx.lineTo(cx + baseW / 2 - 2, baseY - 1);
    ctx.stroke();

    /* 筒身 */
    var bodyGrad = ctx.createLinearGradient(cx - bottomW / 2, 0, cx + bottomW / 2, 0);
    bodyGrad.addColorStop(0.00, '#3a0505');
    bodyGrad.addColorStop(0.12, '#7c0d0d');
    bodyGrad.addColorStop(0.32, '#c81f1f');
    bodyGrad.addColorStop(0.50, '#ee4343');
    bodyGrad.addColorStop(0.68, '#c01a1a');
    bodyGrad.addColorStop(0.88, '#6b0a0a');
    bodyGrad.addColorStop(1.00, '#2c0303');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(cx - topW / 2, topY);
    ctx.lineTo(cx + topW / 2, topY);
    ctx.lineTo(cx + bottomW / 2, bodyBottomY);
    ctx.lineTo(cx - bottomW / 2, bodyBottomY);
    ctx.closePath();
    ctx.fill();

    /* 竖向金线 */
    ctx.strokeStyle = 'rgba(255, 206, 110, 0.27)';
    ctx.lineWidth = Math.max(1, tubeW * 0.02);
    for (var i = -2; i <= 2; i++) {
      var f = i / 3;
      ctx.beginPath();
      ctx.moveTo(cx + f * topW * 0.36, topY + tubeH * 0.10);
      ctx.lineTo(cx + f * bottomW * 0.36, bodyBottomY - tubeH * 0.08);
      ctx.stroke();
    }

    /* 金环 */
    var ringW1 = topW + (bottomW - topW) * 0.08;
    var ringGrad = ctx.createLinearGradient(cx - ringW1 / 2, 0, cx + ringW1 / 2, 0);
    ringGrad.addColorStop(0, '#5c3d10');
    ringGrad.addColorStop(0.35, '#d8ac4c');
    ringGrad.addColorStop(0.55, '#ffe089');
    ringGrad.addColorStop(0.80, '#c99a3a');
    ringGrad.addColorStop(1, '#4a2f0c');

    var ringH1 = Math.max(3.5, tubeH * 0.075);
    ctx.fillStyle = ringGrad;
    ctx.fillRect(cx - ringW1 / 2, topY + tubeH * 0.055, ringW1, ringH1);

    var ringH2 = Math.max(4, tubeH * 0.085);
    ctx.fillStyle = ringGrad;
    ctx.fillRect(cx - bottomW * 0.51, bodyBottomY - ringH2 - tubeH * 0.02, bottomW * 1.02, ringH2);

    /* 回纹带 */
    var bandY = topY + tubeH * 0.22;
    var bandH = tubeH * 0.07;
    ctx.fillStyle = 'rgba(255, 214, 120, 0.16)';
    ctx.fillRect(cx - topW * 0.48, bandY, topW * 0.96, bandH);
    ctx.strokeStyle = 'rgba(255, 220, 140, 0.52)';
    ctx.lineWidth = Math.max(1, tubeH * 0.012);
    var steps = 6;
    for (var k = 0; k < steps; k++) {
      var x0 = cx - topW * 0.42 + (topW * 0.84) * (k / steps);
      var x1 = cx - topW * 0.42 + (topW * 0.84) * ((k + 0.5) / steps);
      ctx.beginPath();
      ctx.moveTo(x0, bandY + bandH * 0.85);
      ctx.lineTo(x0, bandY + bandH * 0.25);
      ctx.lineTo(x1, bandY + bandH * 0.25);
      ctx.stroke();
    }

    /* 中央徽章 */
    var midY = topY + tubeH * 0.52;
    var midW = topW + (bottomW - topW) * 0.52;
    var badgeR = Math.min(midW * 0.26, tubeH * 0.19);

    var badgeGrad = ctx.createLinearGradient(cx - badgeR, midY - badgeR, cx + badgeR, midY + badgeR);
    badgeGrad.addColorStop(0, '#8a5a12');
    badgeGrad.addColorStop(0.45, '#f2c45c');
    badgeGrad.addColorStop(0.60, '#ffe9a8');
    badgeGrad.addColorStop(1, '#7a4c0c');
    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(cx, midY, badgeR, 0, TAU);
    ctx.fill();

    if (energy > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.35 + 0.35 * Math.sin(t * 9)) * energy * tubeAlpha;
      ctx.fillStyle = 'rgba(255, 225, 160, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, midY, badgeR * 0.82, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(255, 240, 190, 0.82)';
    ctx.lineWidth = Math.max(1, badgeR * 0.1);
    ctx.beginPath();
    ctx.arc(cx, midY, badgeR * 0.82, 0, TAU);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, midY);
    ctx.rotate(PI / 4);
    var dR = badgeR * 0.48;
    ctx.fillStyle = 'rgba(150, 22, 22, 0.95)';
    ctx.fillRect(-dR, -dR, dR * 2, dR * 2);
    ctx.fillStyle = 'rgba(255, 232, 150, 0.9)';
    ctx.fillRect(-dR * 0.55, -dR * 0.55, dR * 1.1, dR * 1.1);
    ctx.fillStyle = 'rgba(160, 26, 26, 0.95)';
    ctx.fillRect(-dR * 0.26, -dR * 0.26, dR * 0.52, dR * 0.52);
    ctx.restore();

    /* 高光 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var hl = ctx.createLinearGradient(cx - bottomW * 0.4, 0, cx - bottomW * 0.05, 0);
    hl.addColorStop(0, 'rgba(255, 170, 120, 0)');
    hl.addColorStop(0.45, 'rgba(255, 190, 140, 0.17)');
    hl.addColorStop(1, 'rgba(255, 170, 120, 0)');
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.moveTo(cx - topW * 0.40, topY);
    ctx.lineTo(cx - topW * 0.08, topY);
    ctx.lineTo(cx - bottomW * 0.06, bodyBottomY);
    ctx.lineTo(cx - bottomW * 0.40, bodyBottomY);
    ctx.closePath();
    ctx.fill();

    var warm = ctx.createLinearGradient(cx - bottomW * 0.5, 0, cx - bottomW * 0.1, 0);
    warm.addColorStop(0, 'rgba(255, 140, 80, 0)');
    warm.addColorStop(0.6, 'rgba(255, 140, 80, 0.10)');
    warm.addColorStop(1, 'rgba(255, 140, 80, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(cx - bottomW * 0.5, topY, bottomW * 0.4, tubeH);
    ctx.restore();

    /* 筒口 */
    ctx.fillStyle = '#1a0505';
    ctx.beginPath();
    ctx.ellipse(cx, topY, topW / 2, topW * 0.16, 0, 0, TAU);
    ctx.fill();

    var innerGrad = ctx.createRadialGradient(cx, topY, 0, cx, topY, topW / 2);
    innerGrad.addColorStop(0, 'rgba(90, 24, 24, 0.95)');
    innerGrad.addColorStop(1, 'rgba(8, 2, 2, 0.98)');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.ellipse(cx, topY, topW * 0.42, topW * 0.13, 0, 0, TAU);
    ctx.fill();

    if (energy > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var ig = ctx.createRadialGradient(cx, topY, 0, cx, topY, topW * 0.56);
      ig.addColorStop(0, 'rgba(255, 220, 150, ' + (0.22 * energy) + ')');
      ig.addColorStop(0.55, 'rgba(255, 140, 50, ' + (0.12 * energy) + ')');
      ig.addColorStop(1, 'rgba(255, 90, 20, 0)');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.ellipse(cx, topY, topW * 0.65, topW * 0.28, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(255, 205, 120, 0.58)';
    ctx.lineWidth = Math.max(1, tubeW * 0.03);
    ctx.beginPath();
    ctx.ellipse(cx, topY, topW / 2, topW * 0.16, 0, PI, TAU);
    ctx.stroke();

    /* 两侧小灯笼，轻轻晃 */
    var lr = Math.max(4, tubeW * 0.30);
    var lxOff = topW * 0.72;
    var ly = topY + tubeH * 0.20;
    var ax1 = cx - topW * 0.42;
    var ax2 = cx + topW * 0.42;
    var sway1 = Math.sin(t * 1.35 + 0.4) * lr * 0.30;
    var sway2 = Math.sin(t * 1.35 + 2.1) * lr * 0.30;

    drawSprite(glowWarm, cx - lxOff + sway1, ly, lr * 4.5, 0.14 * tubeAlpha, 1, true);
    drawSprite(glowWarm, cx + lxOff + sway2, ly, lr * 4.5, 0.14 * tubeAlpha, 1, true);
    drawLantern(cx - lxOff + sway1, ly + Math.abs(sway1) * 0.12, lr, ax1, topY);
    drawLantern(cx + lxOff + sway2, ly + Math.abs(sway2) * 0.12, lr, ax2, topY);

    /* 引线 */
    var leadLen = tubeH * 0.34;
    ctx.strokeStyle = '#7a6238';
    ctx.lineWidth = Math.max(1.6, tubeW * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, topY - 1);
    ctx.quadraticCurveTo(cx + tubeW * 0.26, topY - leadLen * 0.6,
                         cx + tubeW * 0.10, topY - leadLen);
    ctx.stroke();
    ctx.fillStyle = '#4a3520';
    ctx.beginPath();
    ctx.arc(cx + tubeW * 0.10, topY - leadLen, Math.max(2, tubeW * 0.07), 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  /* ---------------- 火把 ---------------- */
  function updateTorch(dt) {
    if (!torch.dragging) {
      var tx = torch.rx * W;
      var ty = torch.ry * H;
      torch.x += (tx - torch.x) * Math.min(1, dt * 9);
      torch.y += (ty - torch.y) * Math.min(1, dt * 9);
    }
    var target = computeTiltTarget();
    torch.angle += (target - torch.angle) * Math.min(1, dt * 10);

    if (!torch.dragging && unlocked) {
      tryAutoFuseByTorch();
    }

    /* 持续飘散的小火星 */
    if (Math.random() < dt * 13) {
      var hh = torchHeight();
      var fx = torch.x + Math.sin(-torch.angle) * hh * 0.95 + rand(-4, 4);
      var fy = torch.y - Math.cos(torch.angle) * hh * 0.95 + rand(-4, 4);
      sparks.push({
        mode: 0,
        x: fx, y: fy, px: fx, py: fy,
        vx: rand(-0.45, 0.45),
        vy: -0.45 - Math.random() * 1.4,
        life: 1,
        decay: 0.016 + Math.random() * 0.012,
        size: 0.9 + Math.random() * 1.5,
        hue: 30 + Math.random() * 22,
        sat: 100,
        light: 66 + Math.random() * 22,
        grav: -0.006
      });
    }
  }

  function drawTorch(t) {
    var h = torchHeight();
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = torchVisibleAlpha();

    /* 贴地影子 */
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(torch.x, torch.y + 1, h * 0.17, h * 0.055, 0, 0, TAU);
    ctx.fill();

    ctx.translate(torch.x, torch.y);
    ctx.rotate(torch.angle);

    var stickW = Math.max(4, h * 0.082);
    var stickTop = -h * 0.68;
    var headH = h * 0.26;
    var headW = stickW * 2.8;
    var headTop = stickTop - headH;
    var headBottom = stickTop + headH * 0.24;

    /* 火焰外的一圈暖光 */
    drawSprite(glowWarm, 0, headTop - h * 0.28, h * 2.2,
               0.30 + 0.05 * Math.sin(t * 8.3), 1, true);

    /* 木柄 */
    var stickGrad = ctx.createLinearGradient(-stickW, 0, stickW, 0);
    stickGrad.addColorStop(0.00, '#1a0d04');
    stickGrad.addColorStop(0.22, '#4d2e12');
    stickGrad.addColorStop(0.46, '#8a5a2a');
    stickGrad.addColorStop(0.62, '#a5713a');
    stickGrad.addColorStop(0.80, '#4a2b10');
    stickGrad.addColorStop(1.00, '#140902');
    ctx.fillStyle = stickGrad;
    ctx.beginPath();
    ctx.moveTo(-stickW * 0.66, 0);
    ctx.lineTo(stickW * 0.66, 0);
    ctx.lineTo(stickW * 0.46, stickTop + 1);
    ctx.lineTo(-stickW * 0.46, stickTop + 1);
    ctx.closePath();
    ctx.fill();

    /* 木纹 */
    ctx.strokeStyle = 'rgba(30, 14, 4, 0.34)';
    ctx.lineWidth = Math.max(0.6, stickW * 0.12);
    for (var i = 0; i < 3; i++) {
      var gx = -stickW * 0.30 + i * stickW * 0.30;
      ctx.beginPath();
      ctx.moveTo(gx, -h * 0.06);
      ctx.lineTo(gx * 0.86, stickTop + 4);
      ctx.stroke();
    }

    /* 金箍 */
    var collarH = Math.max(2.5, h * 0.055);
    var collarGrad = ctx.createLinearGradient(-stickW * 0.6, 0, stickW * 0.6, 0);
    collarGrad.addColorStop(0, '#5c3d10');
    collarGrad.addColorStop(0.4, '#e0b455');
    collarGrad.addColorStop(0.6, '#ffe7a0');
    collarGrad.addColorStop(1, '#4a2f0c');
    ctx.fillStyle = collarGrad;
    ctx.fillRect(-stickW * 0.58, stickTop + 2, stickW * 1.16, collarH);

    /* 火把头 */
    var headGrad = ctx.createLinearGradient(-headW / 2, 0, headW / 2, 0);
    headGrad.addColorStop(0.00, '#1e0c04');
    headGrad.addColorStop(0.24, '#5c1e0c');
    headGrad.addColorStop(0.50, '#a83a16');
    headGrad.addColorStop(0.74, '#5c1e0c');
    headGrad.addColorStop(1.00, '#180a03');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(-headW * 0.56, headBottom);
    ctx.lineTo(headW * 0.56, headBottom);
    ctx.lineTo(headW * 0.44, headTop);
    ctx.lineTo(-headW * 0.44, headTop);
    ctx.closePath();
    ctx.fill();

    /* 炭化横纹 */
    ctx.strokeStyle = 'rgba(24, 8, 2, 0.52)';
    ctx.lineWidth = Math.max(1, headH * 0.06);
    for (var j = 1; j <= 3; j++) {
      var ty = headTop + (headH * 0.95) * (j / 4);
      var tw = headW * (0.44 + 0.10 * (j / 4));
      ctx.beginPath();
      ctx.moveTo(-tw, ty);
      ctx.lineTo(tw, ty);
      ctx.stroke();
    }

    /* 高光 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var hh = ctx.createLinearGradient(-headW * 0.5, 0, headW * 0.1, 0);
    hh.addColorStop(0, 'rgba(255, 150, 90, 0)');
    hh.addColorStop(0.5, 'rgba(255, 160, 90, 0.20)');
    hh.addColorStop(1, 'rgba(255, 150, 90, 0)');
    ctx.fillStyle = hh;
    ctx.fillRect(-headW * 0.5, headTop, headW * 0.6, headH);
    ctx.restore();

    drawFlame(0, headTop + 1, h * 0.46, t);
    ctx.restore();
  }

  function drawFlame(cx, baseY, size, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    var haloR = size * 1.55;
    var halo = ctx.createRadialGradient(cx, baseY - size * 0.4, 0, cx, baseY - size * 0.4, haloR);
    halo.addColorStop(0, 'rgba(255, 120, 30, 0.20)');
    halo.addColorStop(0.55, 'rgba(255, 90, 20, 0.08)');
    halo.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, baseY - size * 0.4, haloR, 0, TAU);
    ctx.fill();

    var layers = [
      { k: 1.00, inner: 'rgba(255, 96, 16, 0.58)', outer: 'rgba(255, 50, 0, 0)' },
      { k: 0.80, inner: 'rgba(255, 150, 40, 0.76)', outer: 'rgba(255, 80, 10, 0)' },
      { k: 0.58, inner: 'rgba(255, 210, 90, 0.84)', outer: 'rgba(255, 150, 40, 0)' },
      { k: 0.36, inner: 'rgba(255, 250, 225, 0.94)', outer: 'rgba(255, 220, 130, 0)' }
    ];

    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      var k = L.k;
      var wob = Math.sin(t * (6.5 + i * 1.9) + i * 1.4) * size * 0.12 * k;
      var stretch = 1 + Math.sin(t * (9 + i * 2.3) + i) * 0.14;
      var px = cx + wob * (1 - k * 0.45);
      var py = baseY - size * 0.42 * k;
      var rx = size * 0.50 * k * (0.9 + 0.1 * Math.sin(t * 8 + i));
      var ry = size * 0.78 * k * stretch;
      var g = ctx.createRadialGradient(px, py + ry * 0.20, 0, px, py, Math.max(rx, ry));
      g.addColorStop(0, L.inner);
      g.addColorStop(0.55, L.inner);
      g.addColorStop(1, L.outer);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, TAU);
      ctx.fill();
    }

    /* 一点跳动的小火舌 */
    var tipX = cx + Math.sin(t * 7.3) * size * 0.14;
    var tipY = baseY - size * 1.12 + Math.sin(t * 11.4) * size * 0.09;
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = 'rgba(255, 175, 55, 0.82)';
    ctx.beginPath();
    ctx.ellipse(tipX, tipY, size * 0.13, size * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* ---------------- 引线燃烧 ---------------- */
  function startFuseBurn() {
    if (fuseBurn.active) return false;
    var m = tubeMetrics();
    fuseBurn.active = true;
    fuseBurn.progress = 0;
    fuseBurn.cx = tubeCenterX();
    fuseBurn.topY = m.topY;
    fuseBurn.tubeW = m.topW;
    fuseBurn.leadLen = m.tubeH * 0.34;
    tubeEnergy = Math.max(tubeEnergy, 0.35);
    Sound.fuse();
    vibrate(8);
    return true;
  }

  function updateFuseBurn(dt) {
    if (!fuseBurn.active) return;

    fuseBurn.progress += dt / FUSE_BURN_DURATION;
    var p = Math.min(1, fuseBurn.progress);
    var tw = fuseBurn.tubeW;
    var tl = fuseBurn.leadLen;
    var cx = fuseBurn.cx;
    var ty = fuseBurn.topY;

    var startX = cx, startY = ty - 1;
    var ctrlX = cx + tw * 0.24, ctrlY = ty - tl * 0.6;
    var endX = cx + tw * 0.10, endY = ty - tl;

    var tBurn = 1 - p;
    var qBurn = 1 - tBurn;
    var burnX = qBurn * qBurn * startX + 2 * qBurn * tBurn * ctrlX + tBurn * tBurn * endX;
    var burnY = qBurn * qBurn * startY + 2 * qBurn * tBurn * ctrlY + tBurn * tBurn * endY;

    var count = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < count; i++) {
      sparks.push({
        mode: 0,
        x: burnX + rand(-2.5, 2.5),
        y: burnY + rand(-2.5, 2.5),
        px: burnX, py: burnY,
        vx: rand(-1.5, 1.5),
        vy: -0.6 - Math.random() * 2.6,
        life: 1,
        decay: 0.022 + Math.random() * 0.018,
        size: 1.3 + Math.random() * 2.2,
        hue: 32 + Math.random() * 26,
        sat: 100,
        light: 62 + Math.random() * 24,
        grav: 0.035
      });
    }
    if (Math.random() < dt * 20) {
      spawnSmoke(burnX + rand(-4, 4), burnY + rand(-3, 3), 1, 0.5);
    }
    tubeEnergy = Math.max(tubeEnergy, 0.30 + 0.30 * p);

    if (fuseBurn.progress >= 1) {
      fuseBurn.active = false;
      tubeEnergy = 1;
      fuseCompleted();
    }
  }

  function drawFuseBurn() {
    if (!fuseBurn.active) return;

    var p = Math.min(1, fuseBurn.progress);
    var tw = fuseBurn.tubeW;
    var tl = fuseBurn.leadLen;
    var cx = fuseBurn.cx;
    var ty = fuseBurn.topY;

    var startX = cx, startY = ty - 1;
    var ctrlX = cx + tw * 0.24, ctrlY = ty - tl * 0.6;
    var endX = cx + tw * 0.10, endY = ty - tl;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = tubeAlpha;

    var tStart = 1 - p;
    var steps = 16;
    ctx.lineCap = 'round';

    /* 已经烧过的一段，暗红色余烬 */
    ctx.strokeStyle = 'rgba(120, 44, 18, 0.55)';
    ctx.lineWidth = Math.max(1.5, tw * 0.05);
    ctx.beginPath();
    for (var j = 0; j <= steps; j++) {
      var tj = (j / steps) * tStart;
      var qj = 1 - tj;
      var jx = qj * qj * startX + 2 * qj * tj * ctrlX + tj * tj * endX;
      var jy = qj * qj * startY + 2 * qj * tj * ctrlY + tj * tj * endY;
      if (j === 0) ctx.moveTo(jx, jy);
      else ctx.lineTo(jx, jy);
    }
    ctx.stroke();

    /* 还在烧的那一段，橙色亮线 */
    ctx.strokeStyle = 'rgba(255, 130, 40, 0.86)';
    ctx.lineWidth = Math.max(2, tw * 0.07);
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var tt = tStart + (1 - tStart) * (i / steps);
      var q = 1 - tt;
      var px = q * q * startX + 2 * q * tt * ctrlX + tt * tt * endX;
      var py = q * q * startY + 2 * q * tt * ctrlY + tt * tt * endY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    var tBurn = 1 - p;
    var qBurn = 1 - tBurn;
    var burnX = qBurn * qBurn * startX + 2 * qBurn * tBurn * ctrlX + tBurn * tBurn * endX;
    var burnY = qBurn * qBurn * startY + 2 * qBurn * tBurn * ctrlY + tBurn * tBurn * endY;

    var flicker = 0.85 + Math.random() * 0.30;
    var rad = Math.max(16, tw * 0.65) * flicker;
    var grad = ctx.createRadialGradient(burnX, burnY, 0, burnX, burnY, rad);
    grad.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 200, 90, 0.78)');
    grad.addColorStop(0.70, 'rgba(255, 110, 30, 0.38)');
    grad.addColorStop(1, 'rgba(255, 70, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(burnX, burnY, rad, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  /* ---------------- 烟 ---------------- */
  function spawnSmoke(x, y, count, power) {
    for (var i = 0; i < count; i++) {
      smoke.push({
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: rand(-0.20, 0.20) * (power || 1),
        vy: -rand(0.35, 0.90) * (power || 1),
        r: rand(5, 12),
        grow: rand(0.45, 1.0),
        life: 1,
        decay: rand(0.32, 0.52),
        alpha: rand(0.10, 0.22),
        ph: Math.random() * TAU
      });
    }
  }

  function updateSmoke(dt, t) {
    for (var i = smoke.length - 1; i >= 0; i--) {
      var s = smoke[i];
      s.life -= s.decay * dt;
      if (s.life <= 0) {
        removeAt(smoke, i);
        continue;
      }
      s.x += (s.vx + Math.sin(t * 1.7 + s.ph) * 0.12) * dt * 60 * 0.16;
      s.y += s.vy * dt * 60 * 0.16;
      s.r += s.grow * dt * 12;
    }
  }

  function drawSmoke() {
    if (!smoke.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (var i = 0; i < smoke.length; i++) {
      var s = smoke[i];
      var a = s.alpha * Math.min(1, s.life * 1.4);
      if (a <= 0.005) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(smokeSprite, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    ctx.restore();
  }

  /* ---------------- 升空的火球 ---------------- */
  function spawnFireball(o) {
    fireballs.push({
      x: o.startX, y: o.startY,
      startX: o.startX, startY: o.startY,
      endX: o.endX, endY: o.endY,
      t: 0,
      dur: o.dur || 2.0,
      size: o.size || Math.max(28, H * 0.048),
      trailAccum: 0,
      onArrive: o.onArrive || null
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
          sparks.push({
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
          });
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

      var haloR = coreSize * 4.2;
      var hg = fxCtx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, haloR);
      hg.addColorStop(0, 'rgba(255, 210, 120, 0.55)');
      hg.addColorStop(0.35, 'rgba(255, 130, 50, 0.22)');
      hg.addColorStop(1, 'rgba(255, 60, 0, 0)');
      fxCtx.fillStyle = hg;
      fxCtx.beginPath();
      fxCtx.arc(fb.x, fb.y, haloR, 0, TAU);
      fxCtx.fill();

      var midR = coreSize * 1.75;
      var mg = fxCtx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, midR);
      mg.addColorStop(0, 'rgba(255, 245, 200, 0.90)');
      mg.addColorStop(0.5, 'rgba(255, 170, 60, 0.55)');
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
      cg.addColorStop(0.35, 'rgba(255, 245, 200, 1)');
      cg.addColorStop(0.7, 'rgba(255, 180, 70, 1)');
      cg.addColorStop(1, 'rgba(255, 100, 20, 0.75)');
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

  function pickTypeFromBag() {
    if (typeBagMode !== currentMode || typeBag.length === 0) {
      typeBagMode = currentMode;
      typeBag = MODE_BAGS[currentMode % MODE_BAGS.length].slice();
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
    if (type === 'snowman') { spawnSnowman(x, y); return; }
    if (type === 'heart') { spawnHeart(x, y); return; }
    if (type === 'double') {
      explodePeony(x, y, hue, 1.0);
      explodePeony(x, y, (hue + 180) % 360, 0.55);
      return;
    }
    if (type === 'willow') { explodeWillow(x, y, hue); return; }
    if (type === 'ring') { explodeRing(x, y, hue); return; }
    if (type === 'sparkle') { explodeSparkle(x, y); return; }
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

  function spawnHeart(x, y, hue) {
    var n = 68;
    var scale = Math.max(2.2, H * 0.0045);
    for (var i = 0; i < n; i++) {
      var t = (i / n) * TAU;
      var hx = 16 * Math.pow(Math.sin(t), 3);
      var hyy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) -
                  2 * Math.cos(3 * t) - Math.cos(4 * t));
      var tx = x + hx * scale;
      var ty = y + (hyy - 2.5) * scale;
      pushShapeSpark(x, y, tx, ty, {
        speed: 1.55 + Math.random() * 0.45,
        size: Math.max(1.2, H * 0.0028) * (0.7 + Math.random() * 0.6),
        hue: 342 + rand(-9, 9), sat: 88 + Math.random() * 12,
        light: 66 + Math.random() * 20,
        spread: 0.8 * scale,
        fadeStart: 0.80, fadeEnd: 1.62
      });
    }
    /* 几粒白芯，像心口亮了一下 */
    for (var k = 0; k < 10; k++) {
      var a = Math.random() * TAU;
      var rr = Math.random() * scale * 4;
      pushShapeSpark(x, y, x + Math.cos(a) * rr, y + Math.sin(a) * rr, {
        speed: 1.35 + Math.random() * 0.3,
        size: Math.max(1.0, H * 0.0022),
        hue: 350, sat: 30, light: 92,
        spread: scale * 0.6,
        fadeStart: 0.82, fadeEnd: 1.60
      });
    }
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

  function spawnSnowman(x, y) {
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

      if (alpha > 0.22) {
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

    /* 两个人中间偏上方的一颗小爱心 */
    var heartX = W * 0.5 + (lemonW - snowW) / 2;
    var heartY = bottomY - 2.58 * R;
    spawnGiantHeart(heartX, heartY, base / 120);

    giantUntil = performance.now() + 3200;
    finaleFlash = Math.max(finaleFlash, 0.20);
    Sound.giantChime();
    vibrate(11);
  }

  function spawnGiantHeart(cx, cy, unit) {
    var scale = Math.max(0.85, 16 * unit * 0.085);
    var n = 46;
    for (var i = 0; i < n; i++) {
      var t = (i / n) * TAU;
      var hx = 16 * Math.pow(Math.sin(t), 3);
      var hyy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) -
                  2 * Math.cos(3 * t) - Math.cos(4 * t));
      pushShapeSpark(cx, cy, cx + hx * scale, cy + (hyy - 2.5) * scale, {
        speed: 0.92 + Math.random() * 0.24,
        size: Math.max(1.1, H * 0.0025) * (0.75 + Math.random() * 0.45),
        hue: 345 + rand(-6, 6), sat: 85,
        light: 68 + Math.random() * 18,
        spread: scale * 0.10,
        fadeStart: 0.72, fadeEnd: 2.15
      });
    }
    /* 心口一点亮 */
    for (var k = 0; k < 8; k++) {
      var a = Math.random() * TAU;
      var r = Math.random() * scale * 2.2;
      pushShapeSpark(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, {
        speed: 0.95 + Math.random() * 0.2,
        size: Math.max(1.0, H * 0.0022),
        hue: 348, sat: 40, light: 92,
        spread: scale * 0.4,
        fadeStart: 0.72, fadeEnd: 2.10
      });
    }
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
     09. 场次调度：引线、升空火球、三个模式、自动烟花
     ============================================================ */

  var autoShowReadyAt = 0;
  var nextAuto = 1.8;

  function anyOverlayOpen() {
    return (dom.letterLayer && dom.letterLayer.classList.contains('open')) ||
           (dom.wishLayer && dom.wishLayer.classList.contains('open'));
  }

  function isTextBusy() {
    return textFx.active || textJobs.length > 0;
  }

  function isShowRunning() {
    return show.busy || fuseBurn.active;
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
    if (isShowRunning() || isTextBusy() || fireballs.length > 0 || wishPending) return;

    clearAutoShow();
    currentMode = 0;
    tryIgniteFuse(true);
  }

  function armAutoShow(delay) {
    if (!autoShowPending) return;
    autoShowReadyAt = performance.now() + (delay == null ? 0 : delay);
    if (!autoPollTimer) autoPollTimer = setInterval(autoPollTick, 320);
  }

  /* 火把自己凑到引线旁边时，也会悄悄点燃。 */
  function tryAutoFuseByTorch() {
    if (!unlocked) return;
    if (isShowRunning() || isTextBusy() || fireballs.length > 0) return;
    var m = tubeMetrics();
    var leadX = tubeCenterX() + m.topW * 0.10;
    var leadY = m.topY - m.tubeH * 0.34;
    var flameX = torch.x + Math.sin(-torch.angle) * torchHeight() * 1.1;
    var flameY = torch.y - Math.cos(torch.angle) * torchHeight() * 1.1;
    var dx = flameX - leadX;
    var dy = flameY - leadY;
    if (dx * dx + dy * dy < 48 * 48) {
      tryIgniteFuse(false);
    }
  }

  function tryIgniteFuse(auto) {
    if (!unlocked) {
      if (!auto) showLockedToast();
      return false;
    }
    if (isShowRunning() || fireballs.length > 0 || wishPending) {
      if (!auto) showToast('等这一场烟花落完');
      return false;
    }
    if (isTextBusy()) {
      if (!auto) showToast('等这句话写完');
      return false;
    }
    clearAutoShow();
    hideHint();
    return startFuseBurn();
  }

  /* 引线烧到尽头后由这里接手。 */
  function fuseCompleted() {
    launchShowBall(currentMode, 'fuse');
  }

  function showEndAtHud(showHud) {
    if (showHud) {
      dom.hud.classList.add('hide');
      hudHiddenByShow = true;
    }
  }

  function launchShowBall(modeIndex, source) {
    if (!unlocked) {
      if (source !== 'auto') showLockedToast();
      return false;
    }
    if (show.busy || fuseBurn.active) {
      if (source !== 'auto') showToast('等这一场烟花落完');
      return false;
    }
    if (isTextBusy() || fireballs.length > 0 || wishPending) {
      if (source !== 'auto') showToast('等这一刻先落定');
      return false;
    }

    clearAutoShow();
    hideHint();

    modeIndex = modeIndex % SHOW_MODES.length;
    currentMode = modeIndex;
    show.mode = modeIndex;
    show.busy = true;
    show.token++;
    var token = show.token;

    var endX = W * 0.5 + rand(-0.025, 0.025) * W;
    var endY = H * 0.27 + rand(-0.012, 0.012) * H;
    var flight = 1.8 + Math.random() * 0.4;

    spawnFireball({
      startX: tubeCenterX(),
      startY: groundBaseY() - Math.max(50, H * 0.07),
      endX: endX,
      endY: endY,
      dur: flight,
      size: Math.max(28, H * 0.048),
      onArrive: function () {
        onShowArrive(modeIndex, token, endX, endY);
      }
    });

    show.safetyTimer = setTimeout(function () {
      if (show.token === token && show.busy) {
        releaseShow();
      }
    }, (flight + SHOW_DURATIONS[modeIndex] + 4) * 1000);

    Sound.launch(panFor(tubeCenterX()), 0.9);
    tubeEnergy = 1;
    if (typeof refreshControls === 'function') refreshControls();
    return true;
  }

  function onShowArrive(modeIndex, token, x, y) {
    if (show.token !== token || !show.busy) return;
    if (show.safetyTimer) {
      clearTimeout(show.safetyTimer);
      show.safetyTimer = 0;
    }

    showEndAtHud(true);
    finaleFlash = Math.max(finaleFlash, 0.34);

    if (modeIndex === 0) {
      /* 元旦快乐：先写字，再让柠檬和雪人从字的下方浮出来 */
      enqueueTextShow(FINALE_TEXT, x, y, {
        onStart: function () {
          setTimeout(function () {
            if (show.token === token && show.busy) {
              triggerGiantCharacters(x, y);
            }
          }, (textFx.flyTotal + textFx.holdTotal + 0.82) * 1000);
        }
      });
    } else if (modeIndex === 1) {
      /* 柠檬与雪人：角色同框，两侧各补一颗小小的心 */
      triggerGiantCharacters(x, y);
      setTimeout(function () {
        if (show.token !== token || !show.busy) return;
        launchRocket(W * 0.16, H * 0.20, 'heart', 345, 0.80);
        launchRocket(W * 0.84, H * 0.20, 'heart', 345, 0.80);
      }, 220);
    } else {
      /* 漫天星雨：连发数朵，慢慢落下 */
      var seq = [
        { t: 0.00, x: 0.50, y: 0.20, type: 'willow', hue: 42, s: 0.92 },
        { t: 0.12, x: 0.24, y: 0.24, type: 'peony', hue: 345, s: 0.80 },
        { t: 0.25, x: 0.76, y: 0.23, type: 'ring', hue: 198, s: 0.80 },
        { t: 0.42, x: 0.38, y: 0.16, type: 'lemon', hue: 45, s: 0.84 },
        { t: 0.58, x: 0.62, y: 0.17, type: 'snowman', hue: 205, s: 0.84 },
        { t: 0.76, x: 0.50, y: 0.12, type: 'sparkle', hue: 48, s: 0.78 },
        { t: 0.94, x: 0.18, y: 0.27, type: 'double', hue: 300, s: 0.78 },
        { t: 1.10, x: 0.82, y: 0.27, type: 'willow', hue: 46, s: 0.78 }
      ];
      for (var i = 0; i < seq.length; i++) {
        (function (item) {
          setTimeout(function () {
            if (show.token !== token || !show.busy) return;
            launchRocket(W * item.x, H * item.y, item.type, item.hue, item.s);
          }, item.t * 1000);
        })(seq[i]);
      }
    }

    if (show.releaseTimer) clearTimeout(show.releaseTimer);
    show.releaseTimer = setTimeout(function () {
      if (show.token === token) releaseShow();
    }, SHOW_DURATIONS[modeIndex] * 1000);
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
      dom.hud.classList.remove('hide');
      hudHiddenByShow = false;
    }
    nextAuto = elapsed + 1.2;

    if (typeof maybeShowHint === 'function') maybeShowHint();
    if (typeof refreshControls === 'function') refreshControls();
  }

  function updateAutoFire(t) {
    if (!unlocked) return;
    if (autoShowPending) return;
    if (anyOverlayOpen()) return;
    if (isShowRunning() || isTextBusy() || fireballs.length > 0) return;
    if (t < nextAuto) return;

    nextAuto = t + rand(2.0, 3.9);
    var x = W * rand(0.14, 0.86);
    var y = H * rand(0.08, 0.33);
    launchRocket(x, y, pickTypeFromBag(), null, 0.42);

    if (Math.random() < 0.32) {
      setTimeout(function () {
        if (!unlocked || autoShowPending || anyOverlayOpen()) return;
        if (isShowRunning() || isTextBusy() || fireballs.length > 0) return;
        if (rockets.length > 5) return;
        var x2 = W * rand(0.16, 0.84);
        var y2 = H * rand(0.08, 0.30);
        launchRocket(x2, y2, 'peony', null, 0.38);
      }, 170 + Math.random() * 240);
    }
  }

  /* ============================================================
     10. 信：打开、逐字打字、点一下展开全文
     ============================================================ */

  function prepareLetter() {
    dom.letterTitle.textContent = LETTER.title || '';
    dom.letterSignText.textContent = LETTER.signoff || '';

    if (LETTER.seal) {
      dom.letterSeal.hidden = false;
      dom.letterSeal.textContent = LETTER.seal;
    } else {
      dom.letterSeal.hidden = true;
    }

    dom.letterSign.classList.remove('show');
    dom.letterBody.innerHTML = '';
    letterType.plan = [];
    letterType.cursor = null;
    letterType.done = false;
    letterType.active = false;
    dom.letterSkip.hidden = false;
    dom.letterPaper.scrollTop = 0;

    for (var i = 0; i < LETTER.paragraphs.length; i++) {
      var p = document.createElement('p');
      p.className = 'letter-p';
      dom.letterBody.appendChild(p);
      letterType.plan.push({
        p: p,
        chars: splitChars(LETTER.paragraphs[i] || ''),
        pos: 0,
        started: false
      });
    }
  }

  function scrollLetterCursor() {
    if (!letterType.cursor) return;
    var paper = dom.letterPaper;
    if (paper.scrollHeight <= paper.clientHeight + 2) return;
    var cr = letterType.cursor.getBoundingClientRect();
    var pr = paper.getBoundingClientRect();
    if (cr.bottom > pr.bottom - 24) {
      paper.scrollTop += (cr.bottom - pr.bottom + 32);
    }
  }

  function beginLetterTyping() {
    letterType.token++;
    var token = letterType.token;
    letterType.active = true;
    letterType.done = false;
    letterType.timer = setTimeout(function () {
      if (token !== letterType.token) return;
      typeLetterParagraph(token, 0);
    }, 380);
  }

  function typeLetterParagraph(token, index) {
    if (token !== letterType.token) return;
    if (index >= letterType.plan.length) {
      finishLetterTyping(false);
      return;
    }

    var plan = letterType.plan[index];
    plan.started = true;

    var cursor = document.createElement('span');
    cursor.className = 'letter-cursor';
    plan.p.appendChild(cursor);
    letterType.cursor = cursor;

    function typeChar() {
      if (token !== letterType.token) return;

      if (plan.pos >= plan.chars.length) {
        if (cursor.parentNode) cursor.parentNode.removeChild(cursor);
        letterType.cursor = null;
        letterType.timer = setTimeout(function () {
          if (token !== letterType.token) return;
          typeLetterParagraph(token, index + 1);
        }, 330);
        return;
      }

      var ch = plan.chars[plan.pos++];
      var span = document.createElement('span');
      span.className = 'letter-ch';
      span.textContent = ch;
      plan.p.insertBefore(span, cursor);

      if (ch.trim() !== '') Sound.typeTick();
      scrollLetterCursor();

      var wait = TYPE_SPEED + (isPunctuation(ch) ? TYPE_PUNCT_PAUSE : 0);
      letterType.timer = setTimeout(typeChar, wait);
    }

    typeChar();
  }

  function finishLetterTyping(natural) {
    if (!letterType.active && letterType.done) return;

    letterType.token++;
    if (letterType.timer) {
      clearTimeout(letterType.timer);
      letterType.timer = 0;
    }
    if (letterType.cursor && letterType.cursor.parentNode) {
      letterType.cursor.parentNode.removeChild(letterType.cursor);
    }
    letterType.cursor = null;

    for (var i = 0; i < letterType.plan.length; i++) {
      var plan = letterType.plan[i];
      while (plan.pos < plan.chars.length) {
        var span = document.createElement('span');
        span.className = 'letter-ch no-anim';
        span.textContent = plan.chars[plan.pos++];
        plan.p.appendChild(span);
      }
    }
    /* 动画结束后统一回到行内元素：
       inline-block 会让浏览器把每个字都当成“原子”，中文标点就可能落到行首；
       行内元素能遵守正常的中文避头尾规则。 */
    var allChars = dom.letterBody.querySelectorAll('.letter-ch');
    for (var c = 0; c < allChars.length; c++) {
      allChars[c].style.display = 'inline';
      allChars[c].style.animation = 'none';
      allChars[c].style.opacity = '1';
      allChars[c].style.transform = 'none';
    }

    letterType.active = false;
    letterType.done = true;
    dom.letterSkip.hidden = true;
    dom.letterSign.classList.add('show');

    if (dom.letterPaper.scrollHeight > dom.letterPaper.clientHeight + 2) {
      /* 自然打完时把落款轻轻带进视野；手动展开时不抢阅读位置。 */
      if (natural) dom.letterPaper.scrollTop = dom.letterPaper.scrollHeight;
    }

    Sound.letterDone();
    setTimeout(function () {
      if (dom.letterLayer.classList.contains('open')) Sound.stamp();
    }, 360);
  }

  function openLetter() {
    if (!unlocked) {
      showLockedToast();
      return;
    }
    if (dom.letterLayer.classList.contains('open')) return;
    if (dom.wishLayer.classList.contains('open')) closeWish();

    prepareLetter();
    dom.letterLayer.classList.add('open');
    dom.letterLayer.setAttribute('aria-hidden', 'false');
    dom.letterBtn.classList.remove('has-dot');

    Sound.duck(0.52);
    Sound.letterOpen(-0.12);
    vibrate(7);
    hideHint();
    beginLetterTyping();
  }

  function closeLetter() {
    if (!dom.letterLayer.classList.contains('open')) return;

    letterType.token++;
    letterType.active = false;
    if (letterType.timer) {
      clearTimeout(letterType.timer);
      letterType.timer = 0;
    }
    if (letterType.cursor && letterType.cursor.parentNode) {
      letterType.cursor.parentNode.removeChild(letterType.cursor);
    }
    letterType.cursor = null;

    dom.letterLayer.classList.remove('open');
    dom.letterLayer.setAttribute('aria-hidden', 'true');
    Sound.letterClose();
    if (!dom.wishLayer.classList.contains('open')) Sound.duck(1);
    flushDeferredResize();
  }

  function skipLetterTyping() {
    if (!dom.letterLayer.classList.contains('open')) return;
    if (letterType.active) finishLetterTyping(false);
  }

  /* ============================================================
     11. 愿望：写下 → 飞进烟花筒 → 在天空变成文字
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
    if (dom.letterLayer.classList.contains('open')) closeLetter();

    dom.wishLayer.classList.add('open');
    dom.wishLayer.setAttribute('aria-hidden', 'false');
    updateWishCount();
    Sound.duck(0.45);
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
    if (!dom.letterLayer.classList.contains('open')) Sound.duck(1);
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
    var el = document.createElement('div');
    el.className = 'wish-fly';
    el.textContent = formatWishText(text);
    el.style.left = (W * 0.5) + 'px';
    el.style.top = (H * 0.43) + 'px';
    el.style.opacity = '1';
    el.style.transform = 'translate(-50%, -50%) scale(1) rotate(-1deg)';
    document.body.appendChild(el);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.style.left = tubeCenterX() + 'px';
        el.style.top = (groundBaseY() - Math.max(50, H * 0.07)) + 'px';
        el.style.transform = 'translate(-50%, -50%) scale(0.14) rotate(20deg)';
        el.style.opacity = '0';
      });
    });

    /* 一路撒下几粒金粉 */
    var started = performance.now();
    (function trail() {
      if (!el.parentNode) return;
      var k = (performance.now() - started) / 700;
      if (k >= 1) return;
      var x = W * 0.5 + (tubeCenterX() - W * 0.5) * k;
      var y = H * 0.43 + ((groundBaseY() - Math.max(50, H * 0.07)) - H * 0.43) * k;
      sparks.push({
        mode: 0,
        x: x + rand(-8, 8),
        y: y + rand(-6, 6),
        px: x, py: y,
        vx: rand(-0.4, 0.4),
        vy: rand(-0.8, -0.2),
        life: 1,
        decay: 0.030 + Math.random() * 0.020,
        size: 1.2 + Math.random() * 2.0,
        hue: 40 + Math.random() * 12,
        sat: 100,
        light: 78 + Math.random() * 16,
        grav: 0.010
      });
      setTimeout(trail, 48);
    })();

    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      launchWishFirework(text);
    }, 740);
  }

  function launchWishFirework(text) {
    wishPending = false;
    var originX = W * 0.5;
    var originY = H * 0.30;

    spawnFireball({
      startX: tubeCenterX(),
      startY: groundBaseY() - Math.max(50, H * 0.07),
      endX: originX,
      endY: originY,
      dur: 1.85,
      size: Math.max(26, H * 0.044),
      onArrive: function () {
        for (var i = 0; i < 48; i++) {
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
            hue: 38 + Math.random() * 28,
            sat: 100,
            light: 66 + Math.random() * 24,
            grav: 0.020
          });
        }
        finaleFlash = Math.max(finaleFlash, 0.30);
        Sound.wishArrive();
        enqueueTextShow(formatWishText(text), originX, originY, { hideHud: true });
      }
    });

    Sound.launch(panFor(tubeCenterX()), 0.80);
    tubeEnergy = 1;
  }

  function submitWish() {
    if (!dom.wishLayer.classList.contains('open')) return;
    if (!unlocked) {
      showLockedToast();
      return;
    }
    if (isShowRunning() || isTextBusy() || fireballs.length > 0) {
      showToast('等这一刻先落定');
      return;
    }

    /* 用户已经主动许愿，就让自动首场退后，不再和纸飞机抢时间。 */
    if (typeof clearAutoShow === 'function') clearAutoShow();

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
    vibrate(12);
    wishPending = true;
    flyWishPaper(wish);
  }

  /* ============================================================
     12. 界面：开场、倒计时、锁定、按钮与提示
     ============================================================ */
  var KEEP_SCREEN_AWAKE = true; /* 零点前十分钟 / 解锁后，自动申请屏幕常亮 */
  var letterOpened = false;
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
        : '元旦零点 · 烟花和信会醒来';
      if (dom.lockText.textContent !== newLabel) dom.lockText.textContent = newLabel;
    }
  }

  function applyUnlockedUI() {
    dom.body.classList.remove('is-locked');
    dom.body.classList.add('is-unlocked');
    if (!letterOpened) dom.letterBtn.classList.add('has-dot');
    refreshControls();
  }

  function handleTimeReached() {
    if (timeReached) return;
    timeReached = true;
    dom.eyebrow.textContent = '元旦快乐';

    if (!unlocked) {
      unlocked = true;
      autoShowPending = AUTO_IGNITE_ON_UNLOCK;
      applyUnlockedUI();
      if (entered) {
        Sound.unlockChime();
        vibrate(16);
      }
      if (autoShowPending) {
        armAutoShow(1100);
      } else if (entered) {
        setTimeout(maybeShowHint, 900);
      }
    } else {
      /* 测试模式：倒计时归零时只更新抬头，不打断手头的测试。 */
      if (testMode && AUTO_IGNITE_IN_TEST_MODE && !autoShowPending) {
        autoShowPending = true;
        armAutoShow(500);
      }
      if (entered) Sound.unlockChime();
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
      showToast('元旦零点，烟花和信会醒来');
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
    dom.letterBtn.classList.toggle('is-busy', dim);
    dom.showcaseBtn.classList.toggle('is-busy', dim);
    dom.wishBtn.classList.toggle('is-busy', dim);
    dom.letterBtn.setAttribute('aria-disabled', busy ? 'true' : 'false');
    dom.showcaseBtn.setAttribute('aria-disabled', busy ? 'true' : 'false');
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
    vibrate(9);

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
     模式切换
     ============================================================ */
  function cycleMode() {
    if (!requireUnlocked()) return;
    dismissHint();
    if (isPublicBusy()) {
      showToast('等这一刻先落定');
      return;
    }

    currentMode = (currentMode + 1) % SHOW_MODES.length;
    typeBag = [];
    typeBagMode = -1;
    Sound.modeChime();
    showToast('烟花模式 · ' + SHOW_MODES[currentMode].name, 1800);
    launchShowBall(currentMode, 'mode');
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

    if (torchHit(pt.x, pt.y)) {
      dismissHint();
      torch.dragging = true;
      torch.grabDX = torch.x - pt.x;
      torch.grabDY = torch.y - pt.y;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
      return;
    }

    if (tubeHit(pt.x, pt.y)) {
      dismissHint();
      tryIgniteFuse(false);
      return;
    }

    var now = performance.now();
    if (now - lastTapFire > 100 && rockets.length < 8) {
      lastTapFire = now;
      dismissHint();
      launchRandomFireworkAt(pt.x, pt.y, 0.72);
    }
  }

  function onPointerMove(e) {
    if (!torch.dragging) return;
    var pt = getPoint(e);
    torch.x = clamp(pt.x + torch.grabDX, W * 0.08, W * 0.94);
    torch.y = clamp(pt.y + torch.grabDY, H * 0.18, H * 0.94);

    if (!unlocked || isShowRunning() || isTextBusy() || fireballs.length > 0) return;
    var m = tubeMetrics();
    var leadX = tubeCenterX() + m.topW * 0.10;
    var leadY = m.topY - m.tubeH * 0.34;
    var flameX = torch.x + Math.sin(-torch.angle) * torchHeight() * 1.1;
    var flameY = torch.y - Math.cos(torch.angle) * torchHeight() * 1.1;
    var dx = flameX - leadX, dy = flameY - leadY;
    if (dx * dx + dy * dy < 52 * 52) {
      tryIgniteFuse(false);
    }
  }

  function onPointerUp() {
    if (!torch.dragging) return;
    torch.dragging = false;
  }

  /* ============================================================
     事件绑定
     ============================================================ */
  function bindEvents() {
    dom.curtain.addEventListener('click', enterScene);
    dom.soundBtn.addEventListener('click', onSoundToggle);

    dom.letterBtn.addEventListener('click', function () {
      if (!requireUnlocked()) return;
      dismissHint();
      if (isPublicBusy()) {
        showToast('等这一刻先落定');
        return;
      }
      letterOpened = true;
      openLetter();
    });

    dom.showcaseBtn.addEventListener('click', cycleMode);

    dom.wishBtn.addEventListener('click', function () {
      if (!requireUnlocked()) return;
      dismissHint();
      if (isPublicBusy()) {
        showToast('等这一刻先落定');
        return;
      }
      openWish();
    });

    dom.letterClose.addEventListener('click', function (e) {
      e.stopPropagation();
      closeLetter();
    });
    dom.letterPaper.addEventListener('click', function () {
      skipLetterTyping();
    });
    dom.letterLayer.addEventListener('click', function (e) {
      if (e.target === dom.letterLayer) closeLetter();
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
    /* 每个字蹦完之后回到普通行内排版，让中文换行遵循避头尾规则。 */
    dom.letterBody.addEventListener('animationend', function (e) {
      if (e.target && e.target.classList &&
          e.target.classList.contains('letter-ch')) {
        e.target.style.display = 'inline';
      }
    });

    canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });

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
        else if (dom.letterLayer.classList.contains('open')) closeLetter();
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

    updateTorch(dt);
    updateFuseBurn(dt);

    var targetTubeAlpha = performance.now() < giantUntil ? 0 : 1;
    tubeAlpha += (targetTubeAlpha - tubeAlpha) * Math.min(1, dt * 6);
    if (tubeAlpha < 0.004) tubeAlpha = 0;
    if (tubeAlpha > 0.996) tubeAlpha = 1;

    drawGroundLights(elapsed);
    drawTube(elapsed);
    drawFuseBurn();
    drawTorch(elapsed);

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

    updateSmoke(dt, elapsed);
    drawSmoke();
    updateSnow(dt, elapsed);
    drawSnow(elapsed);

    tubeEnergy = Math.max(0, tubeEnergy - dt * 0.32);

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
    initSprites();

    dom.body.classList.toggle('is-test', testMode);
    dom.testBadge.hidden = !testMode;

    if (unlocked) {
      dom.body.classList.remove('is-locked');
      dom.body.classList.add('is-unlocked');
      if (!letterOpened) dom.letterBtn.classList.add('has-dot');
    } else {
      dom.body.classList.add('is-locked');
      dom.body.classList.remove('is-unlocked');
    }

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
