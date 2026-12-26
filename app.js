'use strict';

// Global screen mode queried by site.js before auto-reloading for updates.
var currentScreen = 'setup'; // 'setup' | 'play' | 'reveal'

(() => {
  const SCHEMA_VERSION = 1;
  const STORAGE_KEY = 'blind-arrow.state.v1';
  const TOAST_MS = 1800;
  const MIN_SWIPE_DIST = 46;    // SVG units (out of radius 184) to register a valid blind swipe
  const HUB_GRAB_RADIUS = 82;   // generous center grab radius for effortless one-hand table play
  const ARROW_TIP_R = 136;
  const ARROW_BASE_R = 46;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const DECK_KEYS = ['dinner', 'workplace', 'drinks', 'friends', 'all', 'custom'];
  const DEFAULT_STATE = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    lang: '',              // '' = auto-detect
    players: 5,
    deck: 'dinner',
    customPrompts: [],
    shieldChance: 30,      // 0, 15, 30, 50, 100
    theme: 'slate',        // 'slate' | 'light'
    sound: 'on',           // 'on' | 'off'
    haptics: 'on',         // 'on' | 'off'
    guideLine: 'off'       // 'off' | 'on'
  });

  // --- Safe persistence helpers ---
  function readSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function persistState() {
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      lang: state.lang,
      players: state.players,
      deck: state.deck,
      customPrompts: state.customPrompts,
      shieldChance: state.shieldChance,
      theme: state.theme,
      sound: state.sound,
      haptics: state.haptics,
      guideLine: state.guideLine
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch { /* Private mode or quota limit: continue in-memory. */ }
  }

  function clearSaved() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch { /* ignore */ }
  }

  function sanitizeState(raw) {
    const players = Number.isInteger(raw.players) ? Math.max(3, Math.min(10, raw.players)) : DEFAULT_STATE.players;
    const deck = DECK_KEYS.includes(raw.deck) ? raw.deck : DEFAULT_STATE.deck;
    const customPrompts = Array.isArray(raw.customPrompts)
      ? raw.customPrompts.map(s => String(s || '').trim()).filter(Boolean).slice(0, 100)
      : [];
    const shieldChance = [0, 15, 30, 50, 100].includes(Number(raw.shieldChance))
      ? Number(raw.shieldChance) : DEFAULT_STATE.shieldChance;
    const theme = raw.theme === 'light' ? 'light' : 'slate';
    const sound = raw.sound === 'off' ? 'off' : 'on';
    const haptics = raw.haptics === 'off' ? 'off' : 'on';
    const guideLine = raw.guideLine === 'on' ? 'on' : 'off';
    const lang = typeof raw.lang === 'string' && Object.hasOwn(messages, raw.lang) ? raw.lang : '';
    return {
      schemaVersion: SCHEMA_VERSION,
      lang,
      players,
      deck: deck === 'custom' && customPrompts.length === 0 ? 'dinner' : deck,
      customPrompts,
      shieldChance,
      theme,
      sound,
      haptics,
      guideLine
    };
  }

  const state = sanitizeState(readSaved());

  // Runtime round state (ephemeral, never leaked to storage or URLs)
  let activeLang = 'en';
  let roundNumber = 1;
  let deckQueue = [];
  let currentPrompt = null; // { 'zh-TW': string, en: string }
  let swipes = [];          // [{ angle: radians, deg: 0..359 }]
  let revealed = false;
  let revealResult = null;  // computed cluster & shield outcome
  let shieldTimer = null;
  let toastTimer = null;
  let toastHideTimer = null;
  let flashTimer = null;
  let skipConfirmTimer = null;
  let skipConfirmPending = false;
  let audioCtx = null;

  // Active pointer drag state
  let draggingPointerId = null;
  let dragStart = null;
  let dragCurrent = null;

  // --- DOM references ---
  const $ = id => document.getElementById(id);
  const el = {
    version: $('version'),
    appTitle: $('appTitle'),
    shareBtn: $('shareBtn'),
    helpBtn: $('help'),
    openDeckBtn: $('openDeckBtn'),
    deckNameLabel: $('deckNameLabel'),
    seatsMinus: $('seatsMinus'),
    seatsPlus: $('seatsPlus'),
    seatsValueBtn: $('seatsValueBtn'),
    seatsCount: $('seatsCount'),
    seatsUnit: $('seatsUnit'),
    roundLabel: $('roundLabel'),
    promptText: $('promptText'),
    skipPromptBtn: $('skipPromptBtn'),
    compassSvg: $('compassSvg'),
    dialTicks: $('dialTicks'),
    dialSeatPips: $('dialSeatPips'),
    lblN: $('lblN'),
    lblE: $('lblE'),
    lblS: $('lblS'),
    lblW: $('lblW'),
    sectorLayer: $('sectorLayer'),
    arrowsLayer: $('arrowsLayer'),
    shieldLayer: $('shieldLayer'),
    dragRing: $('dragRing'),
    dragArc: $('dragArc'),
    hubGroup: $('hubGroup'),
    hubCount: $('hubCount'),
    hubSub: $('hubSub'),
    swipeStatus: $('swipeStatus'),
    compassHint: $('compassHint'),
    revealBanner: $('revealBanner'),
    revealBadge: $('revealBadge'),
    revealMetric: $('revealMetric'),
    revealDetail: $('revealDetail'),
    revealBtn: $('revealBtn'),
    revealBtnText: $('revealBtnText'),
    revealBtnCount: $('revealBtnCount'),
    nextRoundBtn: $('nextRoundBtn'),
    nextRoundText: $('nextRoundText'),
    dockSecondaryRow: $('dockSecondaryRow'),
    undoBtn: $('undoBtn'),
    undoBtnText: $('undoBtnText'),
    replayBtn: $('replayBtn'),
    replayBtnText: $('replayBtnText'),
    shareResultBtn: $('shareResultBtn'),
    shareResultText: $('shareResultText'),
    deckDialog: $('deckDialog'),
    deckDialogTitle: $('deckDialogTitle'),
    playersFieldLabel: $('playersFieldLabel'),
    seatGrid: $('seatGrid'),
    deckFieldLabel: $('deckFieldLabel'),
    deckGrid: $('deckGrid'),
    customFieldLabel: $('customFieldLabel'),
    customSavedCount: $('customSavedCount'),
    customPromptsInput: $('customPromptsInput'),
    applyDeckBtn: $('applyDeckBtn'),
    helpDialog: $('helpDialog'),
    helpGuideTitle: $('helpGuideTitle'),
    helpStepsList: $('helpStepsList'),
    helpShortcuts: $('helpShortcuts'),
    prefsTitle: $('prefsTitle'),
    prefShield: $('prefShield'),
    prefShieldLabel: $('prefShieldLabel'),
    prefTheme: $('prefTheme'),
    prefThemeLabel: $('prefThemeLabel'),
    prefSound: $('prefSound'),
    prefSoundLabel: $('prefSoundLabel'),
    testSoundBtn: $('testSoundBtn'),
    prefHaptics: $('prefHaptics'),
    prefHapticsLabel: $('prefHapticsLabel'),
    prefGuideLine: $('prefGuideLine'),
    prefGuideLineLabel: $('prefGuideLineLabel'),
    language: $('language'),
    moreApps: $('moreApps'),
    toast: $('toast'),
    shareFallbackBar: $('shareFallbackBar'),
    shareFallbackInput: $('shareFallbackInput'),
    shareFallbackClose: $('shareFallbackClose'),
    errorBoundary: $('errorBoundary'),
    errorBoundaryText: $('errorBoundaryText'),
    errorReloadBtn: $('errorReloadBtn'),
    errorResetBtn: $('errorResetBtn'),
    errorDismissBtn: $('errorDismissBtn')
  };

  function copy() {
    return activeLang === 'zh-TW' ? APP_COPY['zh-TW'] : APP_COPY.en;
  }

  function shellWords() {
    return messages[activeLang] || messages.en;
  }

  // --- Language selection per languages.md ---
  function resolveLanguage() {
    try {
      const param = new URLSearchParams(location.search).get('lang');
      if (param) {
        const matched = matchLanguage(param);
        if (matched && Object.hasOwn(messages, matched)) return matched;
      }
    } catch { /* ignore */ }
    if (state.lang && Object.hasOwn(messages, state.lang)) return state.lang;
    return detectLanguage(navigator.languages, navigator.language);
  }

  function applyLanguage() {
    activeLang = resolveLanguage();
    const t = shellWords();
    const c = copy();
    document.documentElement.lang = activeLang;
    document.documentElement.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    document.title = c.appTitle;
    el.appTitle.textContent = c.appTitle;

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', c.metaDesc);

    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key]) node.textContent = t[key];
    }
    for (const node of document.querySelectorAll('[data-label]')) {
      const key = node.dataset.label;
      if (t[key]) node.setAttribute('aria-label', t[key]);
    }

    el.lblN.textContent = c.cardinalN;
    el.lblE.textContent = c.cardinalE;
    el.lblS.textContent = c.cardinalS;
    el.lblW.textContent = c.cardinalW;

    el.seatsUnit.textContent = c.playersUnit;
    el.deckNameLabel.textContent = getDeckLabel(state.deck);
    el.skipPromptBtn.setAttribute('aria-label', c.nextPromptBtn);
    el.undoBtnText.textContent = c.undoBtn;
    el.replayBtnText.textContent = c.replayBtn;
    el.shareResultText.textContent = c.shareResultBtn;
    el.nextRoundText.textContent = c.nextBtn;

    // Dialog labels
    el.deckDialogTitle.textContent = c.deckDialogTitle;
    el.playersFieldLabel.textContent = c.playersField;
    el.deckFieldLabel.textContent = c.deckField;
    el.customFieldLabel.textContent = c.customField;
    el.customPromptsInput.placeholder = c.customPlaceholder;
    el.applyDeckBtn.textContent = c.applyDeckBtn;
    el.customSavedCount.textContent = c.customSavedCount(state.customPrompts.length);

    el.helpGuideTitle.textContent = c.helpGuideTitle;
    el.helpStepsList.replaceChildren();
    for (const htmlStep of c.helpSteps) {
      const li = document.createElement('li');
      li.innerHTML = htmlStep;
      el.helpStepsList.appendChild(li);
    }
    el.helpShortcuts.textContent = c.helpShortcuts;

    el.prefsTitle.textContent = c.prefsTitle;
    el.prefShieldLabel.textContent = c.prefShield;
    const shieldOpts = el.prefShield.options;
    shieldOpts[0].textContent = c.shieldOff;
    shieldOpts[1].textContent = c.shield15;
    shieldOpts[2].textContent = c.shield30;
    shieldOpts[3].textContent = c.shield50;
    shieldOpts[4].textContent = c.shield100;

    el.prefThemeLabel.textContent = c.prefTheme;
    el.prefTheme.options[0].textContent = c.themeSlate;
    el.prefTheme.options[1].textContent = c.themeLight;

    el.prefSoundLabel.textContent = c.prefSound;
    el.prefSound.options[0].textContent = c.soundOn;
    el.prefSound.options[1].textContent = c.soundOff;
    el.testSoundBtn.textContent = c.testSoundBtn;

    el.prefHapticsLabel.textContent = c.prefHaptics;
    el.prefHaptics.options[0].textContent = c.hapticsOn;
    el.prefHaptics.options[1].textContent = c.hapticsOff;

    el.prefGuideLineLabel.textContent = c.prefGuideLine;
    el.prefGuideLine.options[0].textContent = c.guideOff;
    el.prefGuideLine.options[1].textContent = c.guideOn;

    el.moreApps.textContent = c.moreAppsLabel;
    el.moreApps.setAttribute('aria-label', c.moreAppsAria);
    el.errorBoundaryText.textContent = c.toastError;
    el.errorReloadBtn.textContent = c.reloadBtn;
    el.errorResetBtn.textContent = c.resetPrefsBtn;

    // Sync language selector options
    if (el.language.options.length === 0) {
      const autoOpt = document.createElement('option');
      autoOpt.value = '';
      el.language.appendChild(autoOpt);
      for (const code of Object.keys(messages)) {
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = messages[code].name;
        el.language.appendChild(opt);
      }
    }
    el.language.options[0].textContent = t.auto;
    el.language.value = state.lang;

    renderPrompt();
    renderControls();
    if (revealed && revealResult) renderRevealBanner(revealResult);
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', state.theme === 'light' ? '#F3F0E8' : '#0F1419');
  }

  function getDeckLabel(key) {
    const c = copy();
    if (key === 'all') return c.allDeck;
    if (key === 'custom') return c.customDeck;
    return PROMPT_DECKS[key]?.label[activeLang === 'zh-TW' ? 'zh-TW' : 'en'] || c.allDeck;
  }

  // --- Synthesized mechanical compass WebAudio ---
  function ensureAudio() {
    if (state.sound === 'off') return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch {
      return null;
    }
  }

  function suspendAudio() {
    try {
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    } catch { /* ignore */ }
  }

  function playTone(kind) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      if (kind === 'tick') {
        // Crisp mechanical detent click
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
      } else if (kind === 'cancel') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.07);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.085);
      } else if (kind === 'launch') {
        // Synchronized bow-release snap
        const len = Math.floor(ctx.sampleRate * 0.14);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.032));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(520, now + 0.12);
        filter.Q.value = 1.4;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        noise.connect(filter).connect(gain).connect(ctx.destination);
        noise.start(now);

        const ping = ctx.createOscillator();
        const pGain = ctx.createGain();
        ping.type = 'triangle';
        ping.frequency.setValueAtTime(520, now);
        ping.frequency.exponentialRampToValueAtTime(260, now + 0.12);
        pGain.gain.setValueAtTime(0.1, now);
        pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        ping.connect(pGain).connect(ctx.destination);
        ping.start(now);
        ping.stop(now + 0.135);
      } else if (kind === 'ricochet') {
        // Two-stage brass lock + metallic bounce chime
        const freqs = [
          { t: 0, f0: 440, f1: 660, d: 0.075, vol: 0.1 },
          { t: 0.09, f0: 1480, f1: 880, d: 0.16, vol: 0.11 },
          { t: 0.17, f0: 1120, f1: 1320, d: 0.22, vol: 0.09 }
        ];
        for (const s of freqs) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(s.f0, now + s.t);
          osc.frequency.exponentialRampToValueAtTime(s.f1, now + s.t + s.d);
          gain.gain.setValueAtTime(0.001, now + s.t);
          gain.gain.linearRampToValueAtTime(s.vol, now + s.t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.d);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + s.t);
          osc.stop(now + s.t + s.d + 0.02);
        }
      }
    } catch { /* Audio error must not disrupt gameplay. */ }
  }

  function vibrate(pattern) {
    if (state.haptics === 'off') return;
    try {
      navigator.vibrate?.(pattern);
    } catch { /* Unsupported browsers silently ignore. */ }
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    if (toastTimer) clearTimeout(toastTimer);
    if (toastHideTimer) {
      clearTimeout(toastHideTimer);
      toastHideTimer = null;
    }
    try {
      if (typeof el.toast.showPopover === 'function') {
        if (el.toast.matches(':popover-open')) el.toast.hidePopover();
        el.toast.showPopover();
      }
    } catch { /* Graceful fallback for browsers without popover API. */ }
    el.toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('is-visible');
      toastHideTimer = setTimeout(() => {
        try {
          if (typeof el.toast.hidePopover === 'function' && el.toast.matches(':popover-open')) {
            el.toast.hidePopover();
          }
        } catch { /* ignore */ }
      }, 200);
    }, TOAST_MS);
  }

  function clearSkipConfirm() {
    skipConfirmPending = false;
    if (skipConfirmTimer) {
      clearTimeout(skipConfirmTimer);
      skipConfirmTimer = null;
    }
    el.skipPromptBtn.classList.remove('is-confirm');
  }

  function syncSwipeStatusHint() {
    if (revealed) return;
    const c = copy();
    if (swipes.length === 0) {
      setStatus(c.compassHintIdle);
    } else if (swipes.length >= state.players) {
      setStatus(c.compassHintFull, 'ok');
    } else {
      setStatus(`${c.compassHintRecorded} · ${swipes.length}/${state.players}`, 'ok');
    }
  }

  // --- Prompt deck queue ---
  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function getDeckItems(deckKey) {
    if (deckKey === 'custom' && state.customPrompts.length > 0) {
      return state.customPrompts.map(text => ({ 'zh-TW': text, en: text }));
    }
    if (deckKey === 'all') {
      return ['dinner', 'workplace', 'drinks', 'friends'].flatMap(k => PROMPT_DECKS[k].prompts);
    }
    return (PROMPT_DECKS[deckKey] || PROMPT_DECKS.dinner).prompts;
  }

  function refillDeckQueue() {
    deckQueue = shuffle(getDeckItems(state.deck));
  }

  function drawNextPrompt(incrementRound) {
    if (deckQueue.length === 0) refillDeckQueue();
    currentPrompt = deckQueue.pop();
    if (incrementRound) roundNumber += 1;
    resetRoundVisuals();
    renderPrompt();
    renderControls();
  }

  function renderPrompt() {
    const c = copy();
    const numStr = String(roundNumber).padStart(2, '0');
    el.roundLabel.textContent = c.roundPrefix + numStr + c.roundSuffix;
    el.deckNameLabel.textContent = getDeckLabel(state.deck);
    el.seatsCount.textContent = String(state.players);
    if (currentPrompt) {
      el.promptText.textContent = activeLang === 'zh-TW' ? currentPrompt['zh-TW'] : currentPrompt.en;
    }
  }

  // --- SVG Compass builder ---
  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function buildDialTicks() {
    el.dialTicks.replaceChildren();
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg - 90) * (Math.PI / 180);
      const isMajor = deg % 30 === 0;
      const isMid = !isMajor && deg % 15 === 0;
      const rOuter = 172;
      const rInner = isMajor ? 156 : isMid ? 162 : 167;
      const line = svgEl('line', {
        x1: (200 + Math.cos(rad) * rInner).toFixed(2),
        y1: (200 + Math.sin(rad) * rInner).toFixed(2),
        x2: (200 + Math.cos(rad) * rOuter).toFixed(2),
        y2: (200 + Math.sin(rad) * rOuter).toFixed(2),
        class: isMajor ? 'tick-line major' : isMid ? 'tick-line mid' : 'tick-line'
      });
      el.dialTicks.appendChild(line);
    }
  }

  function buildSeatPips() {
    el.dialSeatPips.replaceChildren();
    for (let i = 0; i < state.players; i++) {
      const rad = ((i * 360) / state.players - 90) * (Math.PI / 180);
      const pip = svgEl('circle', {
        cx: (200 + Math.cos(rad) * 144).toFixed(2),
        cy: (200 + Math.sin(rad) * 144).toFixed(2),
        r: 2.8,
        class: 'seat-pip'
      });
      el.dialSeatPips.appendChild(pip);
    }
  }

  function sectorPath(cx, cy, rInner, rOuter, centerDeg, halfSpanDeg) {
    const startRad = (centerDeg - halfSpanDeg - 90) * (Math.PI / 180);
    const endRad = (centerDeg + halfSpanDeg - 90) * (Math.PI / 180);
    const largeArc = halfSpanDeg * 2 > 180 ? 1 : 0;
    const x1 = cx + Math.cos(startRad) * rOuter;
    const y1 = cy + Math.sin(startRad) * rOuter;
    const x2 = cx + Math.cos(endRad) * rOuter;
    const y2 = cy + Math.sin(endRad) * rOuter;
    const x3 = cx + Math.cos(endRad) * rInner;
    const y3 = cy + Math.sin(endRad) * rInner;
    const x4 = cx + Math.cos(startRad) * rInner;
    const y4 = cy + Math.sin(startRad) * rInner;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
  }

  function arcPath(cx, cy, r, centerDeg, halfSpanDeg) {
    const startRad = (centerDeg - halfSpanDeg - 90) * (Math.PI / 180);
    const endRad = (centerDeg + halfSpanDeg - 90) * (Math.PI / 180);
    const x1 = cx + Math.cos(startRad) * r;
    const y1 = cy + Math.sin(startRad) * r;
    const x2 = cx + Math.cos(endRad) * r;
    const y2 = cy + Math.sin(endRad) * r;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  // --- Bearing, Clock Readout & Circular Clustering Math ---
  // Bearing 0° = 12 o'clock (up), clockwise to 359°
  function toBearing(dx, dy) {
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    return ((Math.round(deg) % 360) + 360) % 360;
  }

  function toClockLabel(deg) {
    const norm = ((deg % 360) + 360) % 360;
    const halfStep = Math.round(norm / 15) % 24;
    const hour = Math.floor(halfStep / 2) || 12;
    const isHalf = halfStep % 2 === 1;
    if (activeLang === 'zh-TW') {
      return isHalf ? `${hour} 點半` : `${hour} 點鐘`;
    }
    return isHalf ? `${hour}:30` : `${hour} o'clock`;
  }

  function circularMean(degrees) {
    let sx = 0, sy = 0;
    for (const d of degrees) {
      const r = (d - 90) * (Math.PI / 180);
      sx += Math.cos(r);
      sy += Math.sin(r);
    }
    const avg = (Math.atan2(sy, sx) * 180) / Math.PI + 90;
    return ((Math.round(avg) % 360) + 360) % 360;
  }

  function clusterArrows(entries, playerCount) {
    const halfWindow = Math.min(28, Math.max(16, (360 / playerCount) * 0.46));
    const fullWindow = halfWindow * 2;
    const n = entries.length;
    if (n === 0) {
      return {
        total: 0,
        bestCount: 0,
        halfWindow,
        isTie: false,
        tieCount: 0,
        groups: [],
        target: { center: 0, members: [], halfWindow },
        ricochet: false,
        bounceCenter: 180,
        bouncedPhase: false
      };
    }

    // Two-pointer circular sweep over sorted angles to catch boundary consensus (e.g. 0° & 35°).
    const sorted = entries.map((e, idx) => ({ idx, deg: e.deg })).sort((a, b) => a.deg - b.deg);
    const doubled = sorted.concat(sorted.map(item => ({ idx: item.idx, deg: item.deg + 360 })));

    let bestCount = 0;
    const candidates = [];
    const seen = new Set();
    let right = 0;

    for (let left = 0; left < n; left++) {
      if (right < left) right = left;
      while (right - left < n && doubled[right].deg - doubled[left].deg <= fullWindow + 1e-6) {
        right++;
      }
      const count = right - left;
      if (count < bestCount) continue;
      const slice = doubled.slice(left, right);
      const members = slice.map(x => x.idx).sort((a, b) => a - b);
      const sig = members.join(',');
      if (seen.has(sig)) continue;
      seen.add(sig);

      const span = slice[slice.length - 1].deg - slice[0].deg;
      const center = circularMean(members.map(idx => entries[idx].deg));
      if (count > bestCount) {
        bestCount = count;
        candidates.length = 0;
      }
      candidates.push({ center, members, halfWindow, span });
    }

    // Keep disjoint tied clusters; if two max windows share members, prefer the tighter span.
    candidates.sort((a, b) => a.span - b.span);
    const maxGroups = [];
    for (const cand of candidates) {
      const candSet = new Set(cand.members);
      const overlaps = maxGroups.some(g => g.members.some(m => candSet.has(m)));
      if (!overlaps) {
        maxGroups.push({ center: cand.center, members: cand.members, halfWindow: cand.halfWindow });
      }
    }

    const picked = maxGroups[Math.floor(Math.random() * maxGroups.length)] || { center: 0, members: [], halfWindow };
    const shouldRicochet = picked.members.length > 0 && Math.random() * 100 < state.shieldChance;
    const bounceCenter = (picked.center + 180) % 360;
    return {
      total: entries.length,
      bestCount,
      halfWindow,
      isTie: maxGroups.length > 1,
      tieCount: maxGroups.length,
      groups: maxGroups,
      target: picked,
      ricochet: shouldRicochet,
      bounceCenter,
      bouncedPhase: false
    };
  }

  // --- Blind Swipe Pointer Handling ---
  function clientToSvg(clientX, clientY) {
    const rect = el.compassSvg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 200, y: 200 };
    return {
      x: ((clientX - rect.left) / rect.width) * 424 - 12,
      y: ((clientY - rect.top) / rect.height) * 424 - 12
    };
  }

  function resetDragCue() {
    el.dragRing.setAttribute('opacity', '0');
    el.dragArc.setAttribute('opacity', '0');
    el.dragArc.setAttribute('d', '');
    el.hubGroup.classList.remove('is-armed');
    el.compassSvg.classList.remove('is-dragging');
  }

  function flashHub() {
    el.hubGroup.classList.add('is-flash');
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => el.hubGroup.classList.remove('is-flash'), 240);
  }

  function setStatus(text, tone = '') {
    el.swipeStatus.className = 'swipe-status' + (tone ? ' is-' + tone : '');
    el.compassHint.textContent = text;
  }

  function onPointerDown(event) {
    if (revealed || draggingPointerId !== null) return;
    if (event.button && event.button !== 0) return;
    if (swipes.length >= state.players) {
      flashHub();
      playTone('cancel');
      setStatus(copy().compassHintFull, 'ok');
      return;
    }
    const p = clientToSvg(event.clientX, event.clientY);
    const distFromHub = Math.hypot(p.x - 200, p.y - 200);
    if (distFromHub > HUB_GRAB_RADIUS) {
      flashHub();
      playTone('cancel');
      setStatus(copy().compassHintCenterOnly, 'warn');
      return;
    }

    clearSkipConfirm();
    draggingPointerId = event.pointerId;
    dragStart = p;
    dragCurrent = p;
    el.compassSvg.classList.add('is-dragging');
    el.hubGroup.classList.add('is-armed');
    el.dragRing.setAttribute('r', '48');
    el.dragRing.setAttribute('opacity', '0.55');
    setStatus(copy().compassHintActive);
    ensureAudio();

    try {
      el.compassSvg.setPointerCapture(event.pointerId);
    } catch { /* ignore */ }
  }

  function onPointerMove(event) {
    if (event.pointerId !== draggingPointerId || !dragStart) return;
    dragCurrent = clientToSvg(event.clientX, event.clientY);
    const dx = dragCurrent.x - 200;
    const dy = dragCurrent.y - 200;
    const dist = Math.hypot(dx, dy);

    // Subtle non-directional radial tension cue so neighbors can't peek the chosen seat
    const r = Math.max(46, Math.min(82, 42 + dist * 0.28));
    el.dragRing.setAttribute('r', r.toFixed(1));
    el.dragRing.setAttribute('opacity', dist >= MIN_SWIPE_DIST ? '0.92' : '0.45');

    // Optional faint inner cue arc if explicitly enabled in preferences
    if (state.guideLine === 'on' && dist >= 22) {
      const deg = toBearing(dx, dy);
      el.dragArc.setAttribute('d', arcPath(200, 200, 62, deg, 16));
      el.dragArc.setAttribute('opacity', dist >= MIN_SWIPE_DIST ? '0.65' : '0.3');
    } else {
      el.dragArc.setAttribute('opacity', '0');
    }
  }

  function onPointerUp(event) {
    if (event.pointerId !== draggingPointerId) return;
    const end = clientToSvg(event.clientX, event.clientY);
    const dx = end.x - 200;
    const dy = end.y - 200;
    const dist = Math.hypot(dx, dy);
    draggingPointerId = null;
    dragStart = null;
    dragCurrent = null;
    resetDragCue();

    try {
      if (el.compassSvg.hasPointerCapture(event.pointerId)) {
        el.compassSvg.releasePointerCapture(event.pointerId);
      }
    } catch { /* ignore */ }

    if (revealed) return;
    if (swipes.length >= state.players) {
      setStatus(copy().compassHintFull, 'ok');
      return;
    }
    if (dist < MIN_SWIPE_DIST) {
      playTone('cancel');
      setStatus(copy().compassHintShort, 'warn');
      return;
    }

    // Record direction and IMMEDIATELY clear all visual traces on screen
    const deg = toBearing(dx, dy);
    swipes.push({ deg });
    currentScreen = 'play';
    flashHub();
    playTone('tick');
    vibrate(18);
    renderControls();
    syncSwipeStatusHint();
  }

  function onPointerCancel(event) {
    if (event.pointerId !== draggingPointerId) return;
    draggingPointerId = null;
    dragStart = null;
    dragCurrent = null;
    resetDragCue();
    setStatus(copy().compassHintIdle);
  }

  // --- Reveal & Mirror Shield Ricochet ---
  function resetRoundVisuals() {
    clearSkipConfirm();
    if (shieldTimer) {
      clearTimeout(shieldTimer);
      shieldTimer = null;
    }
    swipes = [];
    revealed = false;
    revealResult = null;
    currentScreen = 'setup';
    el.sectorLayer.replaceChildren();
    el.arrowsLayer.replaceChildren();
    el.shieldLayer.replaceChildren();
    el.compassSvg.classList.remove('is-locked');
    el.revealBanner.hidden = true;
    el.revealBanner.classList.remove('is-ricochet');
    el.swipeStatus.hidden = false;
    setStatus(copy().compassHintIdle);
  }

  function appendSectorBadge(centerDeg, count, isBounced) {
    const lblRad = (centerDeg - 90) * (Math.PI / 180);
    const bx = 200 + Math.cos(lblRad) * 155;
    const by = 200 + Math.sin(lblRad) * 155;
    const badgeLabel = `${count} ${copy().arrowCountUnit}`;
    const pillW = Math.max(46, badgeLabel.length * 8.5 + 14);
    const badgeRect = svgEl('rect', {
      x: (bx - pillW / 2).toFixed(1),
      y: (by - 11).toFixed(1),
      width: pillW.toFixed(1),
      height: '22',
      rx: '11',
      class: isBounced ? 'sector-badge-bg is-bounced' : 'sector-badge-bg'
    });
    const badge = svgEl('text', {
      x: bx.toFixed(1),
      y: by.toFixed(1),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      class: 'sector-badge'
    });
    badge.textContent = badgeLabel;
    el.sectorLayer.append(badgeRect, badge);
  }

  function drawArrows(res, bouncedPhase) {
    el.sectorLayer.replaceChildren();
    el.shieldLayer.replaceChildren();

    const targetMembers = new Set(res.target.members);
    const activeWedgeDeg = bouncedPhase ? res.bounceCenter : res.target.center;

    // Render highlighted sector wedge(s) + count badges
    if (!bouncedPhase && res.isTie && !res.ricochet) {
      for (const g of res.groups) {
        const w = svgEl('path', {
          d: sectorPath(200, 200, 50, 162, g.center, g.halfWindow),
          class: 'sector-wedge'
        });
        el.sectorLayer.appendChild(w);
        appendSectorBadge(g.center, res.bestCount, false);
      }
    } else {
      const w = svgEl('path', {
        d: sectorPath(200, 200, 50, 162, activeWedgeDeg, res.target.halfWindow),
        class: bouncedPhase ? 'sector-wedge is-bounced' : 'sector-wedge'
      });
      el.sectorLayer.appendChild(w);
      appendSectorBadge(activeWedgeDeg, res.bestCount, bouncedPhase);
    }

    if (!bouncedPhase) {
      // Initial synchronized launch of every arrow
      el.arrowsLayer.replaceChildren();
      swipes.forEach((s, idx) => {
        const isHot = targetMembers.has(idx);
        const jitter = ((idx % 5) - 2) * 1.6;
        const rad = (s.deg + jitter - 90) * (Math.PI / 180);
        const x1 = 200 + Math.cos(rad) * ARROW_BASE_R;
        const y1 = 200 + Math.sin(rad) * ARROW_BASE_R;
        const tipR = isHot ? ARROW_TIP_R : ARROW_TIP_R - 14;
        const x2 = 200 + Math.cos(rad) * tipR;
        const y2 = 200 + Math.sin(rad) * tipR;

        const line = svgEl('line', {
          'data-idx': idx,
          x1: x1.toFixed(1),
          y1: y1.toFixed(1),
          x2: x2.toFixed(1),
          y2: y2.toFixed(1),
          class: `arrow-line arrow-animate ${isHot ? 'hot' : 'neutral'}`,
          'marker-end': isHot ? 'url(#arrowHeadHot)' : 'url(#arrowHeadMain)'
        });
        el.arrowsLayer.appendChild(line);
      });
    } else {
      // Physical ricochet: leave neutral arrows untouched; bounce ONLY hot arrows off the shield!
      for (const idx of res.target.members) {
        const s = swipes[idx];
        if (!s) continue;
        const oldLine = el.arrowsLayer.querySelector(`line[data-idx="${idx}"]`);
        const jitter = ((idx % 5) - 2) * 1.6;
        const origRad = (s.deg + jitter - 90) * (Math.PI / 180);
        const oppRad = (s.deg + 180 + jitter - 90) * (Math.PI / 180);
        // Start from the brass shield impact point and pierce back through the hub to the opposite seat
        const x1 = 200 + Math.cos(origRad) * 144;
        const y1 = 200 + Math.sin(origRad) * 144;
        const x2 = 200 + Math.cos(oppRad) * ARROW_TIP_R;
        const y2 = 200 + Math.sin(oppRad) * ARROW_TIP_R;

        const bouncedLine = svgEl('line', {
          'data-idx': idx,
          x1: x1.toFixed(1),
          y1: y1.toFixed(1),
          x2: x2.toFixed(1),
          y2: y2.toFixed(1),
          class: 'arrow-line arrow-ricochet ricochet',
          'marker-end': 'url(#arrowHeadBrass)'
        });
        if (oldLine) oldLine.replaceWith(bouncedLine);
        else el.arrowsLayer.appendChild(bouncedLine);
      }

      // Draw Mirror Shield arc at the original target bearing during ricochet
      const shieldInner = svgEl('path', {
        d: arcPath(200, 200, 152, res.target.center, res.target.halfWindow + 6),
        class: 'shield-arc shield-animate'
      });
      const shieldOuter = svgEl('path', {
        d: arcPath(200, 200, 161, res.target.center, res.target.halfWindow + 10),
        class: 'shield-arc-outer shield-animate'
      });
      el.shieldLayer.append(shieldOuter, shieldInner);
    }
  }

  function renderRevealBanner(res) {
    const c = copy();
    el.swipeStatus.hidden = true;
    el.revealBanner.hidden = false;
    el.revealBanner.classList.toggle('is-ricochet', res.bouncedPhase);

    const targetClock = toClockLabel(res.target.center);
    const bounceClock = toClockLabel(res.bounceCenter);

    if (res.bouncedPhase) {
      el.revealBadge.textContent = c.shieldTriggered;
      el.revealMetric.textContent = `${targetClock} → ${bounceClock}`;
      el.revealDetail.textContent = c.shieldDetail(targetClock, res.bestCount, bounceClock);
    } else if (res.ricochet) {
      el.revealBadge.textContent = c.shieldPending;
      el.revealMetric.textContent = `${targetClock} · ${res.bestCount}/${res.total}`;
      el.revealDetail.textContent = c.focusDetail(targetClock, res.target.center, res.bestCount, res.total);
    } else if (res.isTie) {
      const sep = activeLang === 'zh-TW' ? '、' : ' & ';
      const tieClocks = res.groups.map(g => toClockLabel(g.center)).join(sep);
      el.revealBadge.textContent = c.focusTie;
      el.revealMetric.textContent = `${res.bestCount}/${res.total} ${c.arrowCountUnit}`;
      el.revealDetail.textContent = c.focusTieDetail(tieClocks, res.bestCount, res.total);
    } else {
      el.revealBadge.textContent = c.focusTitle;
      el.revealMetric.textContent = `${targetClock} · ${res.bestCount}/${res.total}`;
      el.revealDetail.textContent = c.focusDetail(targetClock, res.target.center, res.bestCount, res.total);
    }
  }

  function revealRound() {
    if (revealed) return;
    if (swipes.length < 2) {
      showToast(copy().toastNeed2);
      return;
    }
    clearSkipConfirm();
    revealed = true;
    currentScreen = 'reveal';
    el.compassSvg.classList.add('is-locked');
    revealResult = clusterArrows(swipes, state.players);
    drawArrows(revealResult, false);
    renderRevealBanner(revealResult);
    playTone('launch');
    vibrate(28);
    renderControls();

    if (revealResult.ricochet) {
      shieldTimer = setTimeout(() => {
        shieldTimer = null;
        if (!revealed || !revealResult) return;
        revealResult.bouncedPhase = true;
        drawArrows(revealResult, true);
        renderRevealBanner(revealResult);
        playTone('ricochet');
        vibrate([22, 40, 52]);
      }, 620);
    }
  }

  function renderControls() {
    const c = copy();
    const count = swipes.length;
    el.hubCount.textContent = `${count}/${state.players}`;
    el.hubSub.textContent = c.swipedLabel.toUpperCase();
    el.revealBtnCount.textContent = `${count}/${state.players}`;

    if (revealed) {
      el.revealBtn.hidden = true;
      el.nextRoundBtn.hidden = false;
      el.undoBtn.hidden = true;
      el.replayBtn.hidden = false;
      el.shareResultBtn.hidden = false;
      el.dockSecondaryRow.hidden = false;
    } else {
      el.revealBtn.hidden = false;
      el.nextRoundBtn.hidden = true;
      el.revealBtn.disabled = count < 2;
      el.revealBtnText.textContent = count >= 2 && count < state.players ? c.revealEarly : c.revealBtn;
      el.undoBtn.hidden = count === 0;
      el.replayBtn.hidden = true;
      el.shareResultBtn.hidden = true;
      el.dockSecondaryRow.hidden = count === 0;
    }
  }

  // --- Dialogs ---
  function renderDeckDialogChoices() {
    const c = copy();
    el.seatGrid.replaceChildren();
    for (let n = 3; n <= 10; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = `${n}${c.playersUnit}`;
      btn.dataset.seats = String(n);
      btn.setAttribute('aria-pressed', String(state.players === n));
      btn.onclick = () => {
        for (const node of el.seatGrid.querySelectorAll('.choice-btn')) {
          node.setAttribute('aria-pressed', String(node === btn));
        }
      };
      el.seatGrid.appendChild(btn);
    }

    el.deckGrid.replaceChildren();
    for (const key of DECK_KEYS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = getDeckLabel(key);
      btn.dataset.deck = key;
      btn.setAttribute('aria-pressed', String(state.deck === key));
      btn.onclick = () => {
        for (const node of el.deckGrid.querySelectorAll('.choice-btn')) {
          node.setAttribute('aria-pressed', String(node === btn));
        }
      };
      el.deckGrid.appendChild(btn);
    }

    el.customPromptsInput.value = state.customPrompts.join('\n');
    el.customSavedCount.textContent = c.customSavedCount(state.customPrompts.length);
  }

  function openDeckDialog() {
    renderDeckDialogChoices();
    if (!el.deckDialog.open) el.deckDialog.showModal();
  }

  function applyDeckDialog() {
    const selectedSeatBtn = el.seatGrid.querySelector('[aria-pressed="true"]');
    const selectedDeckBtn = el.deckGrid.querySelector('[aria-pressed="true"]');
    const prevPlayers = state.players;
    const prevDeck = state.deck;
    const prevCustomJoined = state.customPrompts.join('\n');
    const newPlayers = Math.max(3, Math.min(10, (selectedSeatBtn ? Number(selectedSeatBtn.dataset.seats) : state.players) || 5));
    let newDeck = selectedDeckBtn ? selectedDeckBtn.dataset.deck : state.deck;
    const customLines = el.customPromptsInput.value
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 100);
    const customChanged = customLines.join('\n') !== prevCustomJoined;

    let emptyWarned = false;
    if (newDeck === 'custom' && customLines.length === 0) {
      newDeck = prevDeck === 'custom' ? 'dinner' : prevDeck;
      emptyWarned = true;
    }

    const deckChanged = newDeck !== prevDeck || (newDeck === 'custom' && customChanged);

    // Prevent shrinking seats below current swipes when staying in the same round
    if (!deckChanged && !revealed && newPlayers < swipes.length) {
      showToast(copy().toastSeatsMinBlocked(swipes.length));
      playTone('cancel');
      return;
    }

    state.players = newPlayers;
    state.customPrompts = customLines;
    state.deck = newDeck;
    persistState();
    buildSeatPips();

    if (emptyWarned) {
      showToast(copy().customEmptyWarn);
    } else if (deckChanged) {
      showToast(copy().toastDeckApplied);
    } else if (newPlayers !== prevPlayers) {
      showToast(copy().toastPlayersUpdated(state.players));
    }

    if (deckChanged) {
      roundNumber = 1;
      refillDeckQueue();
      drawNextPrompt(false);
    } else {
      renderPrompt();
      renderControls();
      syncSwipeStatusHint();
    }
    el.customSavedCount.textContent = copy().customSavedCount(state.customPrompts.length);
    el.deckDialog.close();
  }

  function adjustSeats(delta) {
    const next = Math.max(3, Math.min(10, state.players + delta));
    if (next === state.players) return;
    if (!revealed && next < swipes.length) {
      showToast(copy().toastSeatsMinBlocked(swipes.length));
      playTone('cancel');
      return;
    }
    state.players = next;
    persistState();
    buildSeatPips();
    renderPrompt();
    renderControls();
    syncSwipeStatusHint();
  }

  // --- Share helpers with safe fallbacks ---
  function shareUrl() {
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      return location.origin + location.pathname;
    }
    return 'https://peterkuo.github.io/blind-arrow/';
  }

  function openShareFallback(text) {
    el.shareFallbackInput.value = text;
    el.shareFallbackBar.hidden = false;
    el.shareFallbackInput.focus();
    el.shareFallbackInput.select();
  }

  async function doShare(customText) {
    const t = shellWords();
    const url = shareUrl();
    const payloadText = customText || t.shareText;

    if (navigator.share) {
      try {
        await navigator.share({ title: t.shareTitle, text: payloadText, url });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const copyStr = customText ? `${customText}\n${url}` : url;
    try {
      await navigator.clipboard.writeText(copyStr);
      showToast(customText ? copy().toastCopied : t.shareCopied);
    } catch {
      openShareFallback(copyStr);
    }
  }

  // --- Wire events ---
  function bindEvents() {
    el.compassSvg.addEventListener('pointerdown', onPointerDown);
    el.compassSvg.addEventListener('pointermove', onPointerMove);
    el.compassSvg.addEventListener('pointerup', onPointerUp);
    el.compassSvg.addEventListener('pointercancel', onPointerCancel);

    el.seatsMinus.onclick = () => adjustSeats(-1);
    el.seatsPlus.onclick = () => adjustSeats(1);
    el.seatsValueBtn.onclick = openDeckDialog;
    el.openDeckBtn.onclick = openDeckDialog;
    el.applyDeckBtn.onclick = applyDeckDialog;
    el.customPromptsInput.addEventListener('input', () => {
      const lines = el.customPromptsInput.value
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(Boolean);
      el.customSavedCount.textContent = copy().customSavedCount(lines.length);
      if (lines.length > 0) {
        for (const node of el.deckGrid.querySelectorAll('.choice-btn')) {
          node.setAttribute('aria-pressed', String(node.dataset.deck === 'custom'));
        }
      }
    });

    el.skipPromptBtn.onclick = () => {
      if (!revealed && swipes.length > 0) {
        if (!skipConfirmPending) {
          skipConfirmPending = true;
          el.skipPromptBtn.classList.add('is-confirm');
          playTone('cancel');
          showToast(copy().toastSkipConfirm(swipes.length));
          if (skipConfirmTimer) clearTimeout(skipConfirmTimer);
          skipConfirmTimer = setTimeout(clearSkipConfirm, 3000);
          return;
        }
        clearSkipConfirm();
      }
      drawNextPrompt(true);
    };
    el.revealBtn.onclick = revealRound;
    el.nextRoundBtn.onclick = () => drawNextPrompt(true);
    el.replayBtn.onclick = () => {
      resetRoundVisuals();
      renderControls();
    };
    el.undoBtn.onclick = () => {
      if (revealed || swipes.length === 0) return;
      clearSkipConfirm();
      swipes.pop();
      currentScreen = swipes.length ? 'play' : 'setup';
      playTone('cancel');
      renderControls();
      setStatus(copy().toastUndone);
    };

    el.shareBtn.onclick = () => { doShare(''); };
    el.shareResultBtn.onclick = () => {
      if (!revealResult || !currentPrompt) return;
      const pText = activeLang === 'zh-TW' ? currentPrompt['zh-TW'] : currentPrompt.en;
      const origClock = toClockLabel(revealResult.target.center);
      const finalClock = toClockLabel(revealResult.bouncedPhase ? revealResult.bounceCenter : revealResult.target.center);
      const sep = activeLang === 'zh-TW' ? '、' : ' & ';
      const tieClocks = !revealResult.bouncedPhase && revealResult.isTie
        ? revealResult.groups.map(g => toClockLabel(g.center)).join(sep)
        : '';
      const msg = copy().shareResultText(pText, finalClock, revealResult.bestCount, revealResult.total, revealResult.bouncedPhase, origClock, tieClocks);
      doShare(msg);
    };
    el.shareFallbackClose.onclick = () => { el.shareFallbackBar.hidden = true; };

    el.helpBtn.onclick = () => {
      el.prefShield.value = String(state.shieldChance);
      el.prefTheme.value = state.theme;
      el.prefSound.value = state.sound;
      el.prefHaptics.value = state.haptics;
      el.prefGuideLine.value = state.guideLine;
      el.language.value = state.lang;
      if (!el.helpDialog.open) el.helpDialog.showModal();
    };

    el.prefShield.onchange = () => {
      state.shieldChance = Number(el.prefShield.value);
      persistState();
    };
    el.prefTheme.onchange = () => {
      state.theme = el.prefTheme.value === 'light' ? 'light' : 'slate';
      applyTheme();
      persistState();
    };
    el.prefSound.onchange = () => {
      state.sound = el.prefSound.value === 'off' ? 'off' : 'on';
      if (state.sound === 'off') suspendAudio();
      persistState();
    };
    el.testSoundBtn.onclick = () => {
      const prev = state.sound;
      state.sound = 'on';
      playTone('ricochet');
      state.sound = prev;
    };
    el.prefHaptics.onchange = () => {
      state.haptics = el.prefHaptics.value === 'off' ? 'off' : 'on';
      persistState();
    };
    el.prefGuideLine.onchange = () => {
      state.guideLine = el.prefGuideLine.value === 'on' ? 'on' : 'off';
      persistState();
    };
    el.language.onchange = () => {
      state.lang = el.language.value;
      persistState();
      applyLanguage();
    };

    // Global keyboard shortcuts
    document.addEventListener('keydown', event => {
      const target = event.target;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (event.key === 'Escape') {
        if (!el.shareFallbackBar.hidden) el.shareFallbackBar.hidden = true;
        return;
      }
      if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '?') {
        event.preventDefault();
        if (el.helpDialog.open) el.helpDialog.close();
        else el.helpBtn.click();
        return;
      }
      if (el.helpDialog.open || el.deckDialog.open) return;
      if (event.key === 'z' || event.key === 'Z') {
        if (!revealed && swipes.length > 0) el.undoBtn.click();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        if (target?.tagName === 'BUTTON') return;
        event.preventDefault();
        if (revealed) el.nextRoundBtn.click();
        else if (swipes.length >= 2) el.revealBtn.click();
      }
    });

    // Audio lifecycle cleanup
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') suspendAudio();
    });
    window.addEventListener('pagehide', suspendAudio);

    // Global error boundary
    window.addEventListener('error', () => { el.errorBoundary.hidden = false; });
    window.addEventListener('unhandledrejection', () => { el.errorBoundary.hidden = false; });
    el.errorReloadBtn.onclick = () => window.history.go(0);
    el.errorResetBtn.onclick = () => { clearSaved(); window.history.go(0); };
    el.errorDismissBtn.onclick = () => { el.errorBoundary.hidden = true; };
  }

  // --- Init ---
  if (typeof RELEASE === 'string') el.version.textContent = RELEASE;
  applyTheme();
  buildDialTicks();
  buildSeatPips();
  refillDeckQueue();
  applyLanguage();
  drawNextPrompt(false);
  bindEvents();
})();
