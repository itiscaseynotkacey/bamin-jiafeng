/* 八闽家风录 · 应用逻辑
 * 负责：开场、HUD、巡堂图、卷轴阅读、家风小考、印谱、史料、证书与本地存档。
 */
(function () {
  'use strict';

  const D = window.BAMIN_DATA;
  const F = D.figures;
  const ROOMS = D.rooms;
  const AREAS = D.areas || ROOMS;
  const PA = window.PortraitArt;
  const ROMAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '二十一', '二十二', '二十三'];
  const ALL_COUNT = F.length;
  const ALL_CN = ROMAN[ALL_COUNT - 1] || String(ALL_COUNT);
  const TOTAL_PAGES = F.reduce((n, f) => n + f.pages.length, 0);
  const ROOM_BY_ID = {};
  ROOMS.forEach((r) => { ROOM_BY_ID[r.id] = r; });
  const AREA_BY_ID = {};
  AREAS.forEach((r) => { AREA_BY_ID[r.id] = r; });
  const AREA_PORTALS = D.areaPortals || [];
  const CALLI_QUOTES = D.calligraphyQuotes || [];
  const QUOTE_BY_ID = {};
  CALLI_QUOTES.forEach((q) => { QUOTE_BY_ID[q.id] = q; });
  const FAMSIM = D.familySim || null;
  const FAMILY_ENDINGS = FAMSIM ? FAMSIM.endings : [];
  const FAMILY_ENDINGS_BY_ID = {};
  FAMILY_ENDINGS.forEach((e) => { FAMILY_ENDINGS_BY_ID[e.id] = e; });
  const FAMILY_BACKGROUNDS = FAMSIM && FAMSIM.backgrounds ? FAMSIM.backgrounds : [];
  const FAMILY_MODERN_BACKGROUNDS = FAMSIM && FAMSIM.modernBackgrounds ? FAMSIM.modernBackgrounds : [];
  const FAMILY_ALL_BACKGROUNDS = FAMILY_BACKGROUNDS.concat(FAMILY_MODERN_BACKGROUNDS);
  const FAMILY_BG_BY_ID = {};
  FAMILY_ALL_BACKGROUNDS.forEach((b) => { FAMILY_BG_BY_ID[b.id] = b; });
  const FAMILY_SIDE_EVENTS = FAMSIM && FAMSIM.sideEvents ? FAMSIM.sideEvents : [];
  const FAMILY_SIDE_BY_ID = {};
  FAMILY_SIDE_EVENTS.forEach((e) => { FAMILY_SIDE_BY_ID[e.id] = e; });
  const FAMILY_SIDE_EXTRAS = FAMSIM && FAMSIM.sideExtras ? FAMSIM.sideExtras : [];
  const FAMILY_SIDE_POSITIONS = FAMSIM && FAMSIM.sidePositions ? FAMSIM.sidePositions : [1, 3, 5, 7, 8];
  let familySpanPreference = '50';
  const FAMILY_CHAPTER_BY_ID = {};
  if (FAMSIM) (FAMSIM.chapters || []).forEach((c) => { FAMILY_CHAPTER_BY_ID[c.id] = c; });
  const COURTYARD = D.courtyard || null;
  const COURTYARD_VISITORS = D.courtyardVisitors || [];
  const VISITOR_BY_ID = {};
  COURTYARD_VISITORS.forEach((v) => { VISITOR_BY_ID[v.id] = v; });
  const ROSTER_CITIES = D.familyRoster || [];
  const ROSTER_TOTAL = ROSTER_CITIES.reduce((n, r) => n + r.people.length, 0);
  const COURT_VISITOR_SPOTS = [[-2.9, -2.2], [2.8, -2.4], [0, -5.4]];
  const AVATAR_STYLES = D.avatarStyles || { eras: [], outfits: { ancient: [], modern: [] } };
  const AVATAR_DEFAULT = { gender: 'girl', hair: 'long', glasses: false, era: 'ancient', outfit: 'cinnabar' };
  const HINT_COURTYARD = '<span class="hint-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>行走</span>' +
    '<span class="hint-sep">·</span><span>按住拖拽 环视</span><span class="hint-sep">·</span><span>走近来客 <kbd>E</kbd> 对话</span>' +
    '<span class="hint-sep">·</span><span>右上「遇」选访客</span>' +
    '<span class="hint-sep">·</span><span><kbd>R</kbd> 换区域</span>';
  const HINT_FIGURE = '<span class="hint-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>行走</span>' +
    '<span class="hint-sep">·</span><span>按住拖拽 环视</span><span class="hint-sep">·</span><span>滚轮 远近</span>' +
    '<span class="hint-sep">·</span><span>靠近后 点击 / <kbd>E</kbd> 翻阅</span><span class="hint-sep">·</span>' +
    '<span><kbd>P</kbd> 合影</span><span class="hint-sep">·</span><span><kbd>L</kbd> 家书</span>';
  const HINT_STUDIO = '<span class="hint-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>行走</span>' +
    '<span class="hint-sep">·</span><span>按住拖拽 环视</span><span class="hint-sep">·</span><span>滚轮 远近</span>' +
    '<span class="hint-sep">·</span><span>靠近签筒 / 太师椅 <kbd>E</kbd></span><span class="hint-sep">·</span><span><kbd>R</kbd> 换区域</span>';
  const FIG_BY_ID = {};
  F.forEach((f) => { FIG_BY_ID[f.id] = f; });

  const STORE = {
    seals: 'bamin_jiafeng_seals_v1',
    name: 'bamin_jiafeng_holder_v1',
    sound: 'bamin_jiafeng_sound_v1',
    guideSeen: 'bamin_jiafeng_guide_v1',
    room: 'bamin_jiafeng_room_v1',
    drawSeen: 'bamin_jiafeng_draw_seen_v1',
    familyEndings: 'bamin_jiafeng_family_endings_v1',
    avatar: 'bamin_jiafeng_avatar_v1',
    courtyardMet: 'bamin_jiafeng_courtyard_met_v1'
  };

  const $ = (id) => document.getElementById(id);
  const el = {};

  const state = {
    seals: new Set(),
    holderName: '',
    sound: true,
    view: 'entry',
    started: false,
    modal: null,
    underModal: null,
    drawer: false,
    currentId: null,
    nearId: null,
    reader: null,
    touch: false,
    no3d: false,
    pendingComplete: false,
    focusStack: [],
    tagEl: null,
    toastTimer: null,
    guideTimer: null,
    resetArmed: false,
    resetTimer: null,
    certTimer: null,
    lastMapUpdate: 0,
    lastStepSound: 0,
    thumbCache: {},
    guideSeen: false,
    certDate: '',
    roomId: 'fuzhou',
    letterFigureId: null,
    letterIndex: 0,
    selfieFigureId: null,
    stationNear: false,
    stationId: null,
    stationTagEl: null,
    drawSeen: new Set(),
    lastQuoteId: null,
    draw: { stage: 'idle', quote: null, style: 'scroll', font: 'kai', timer: 0 },
    familySeen: new Set(),
    family: null,
    avatar: Object.assign({}, AVATAR_DEFAULT),
    avatarDraft: Object.assign({}, AVATAR_DEFAULT),
    avatarStored: false,
    courtyardIds: [],
    courtyardMet: new Set(),
    courtyardTimer: null,
    visitorId: null,
    visitorRead: new Set(),
    rosterRegion: 'fuzhou',
    lastStory: null,
    lastSelfie: null,
    lastEnding: null,
    shareShot: null,
    shareMode: 'scene',
    shareRenderToken: 0,
    shareReturnModal: null,
    shareReturnUnder: null
  };

  let hall = null;
  let audio = null;

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }
  function storeGet(key, fallback) {
    try { const v = window.localStorage.getItem(key); return v === null ? fallback : v; }
    catch (err) { return fallback; }
  }
  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (err) { /* 本地存档不可用时仍可游玩 */ }
  }
  function saveSeals() { storeSet(STORE.seals, JSON.stringify(Array.from(state.seals))); }
  function isTouchEnv() {
    return window.matchMedia('(pointer: coarse), (max-width: 820px)').matches;
  }
  function figRoom(f) { return ROOM_BY_ID[f.room] || ROOMS[0]; }
  function currentArea() { return AREA_BY_ID[state.roomId] || AREAS[0]; }
  function normalizeAvatar(a) {
    const s = a || {};
    const era = s.era === 'modern' ? 'modern' : 'ancient';
    const list = (AVATAR_STYLES.outfits && AVATAR_STYLES.outfits[era]) || [];
    const outfit = list.some((o) => o.id === s.outfit) ? s.outfit : (list[0] ? list[0].id : 'cinnabar');
    return {
      gender: s.gender === 'boy' ? 'boy' : 'girl',
      hair: s.hair === 'short' ? 'short' : 'long',
      glasses: era === 'modern' && s.glasses === true,
      era: era,
      outfit: outfit
    };
  }
  function cloneAvatar(a) { return normalizeAvatar(a); }
  function roomFigures(roomId) {
    return F.filter((f) => f.room === roomId).sort((a, b) => a.volume - b.volume);
  }
  function sealMarkup(text, extraClass) {
    return '<div class="done-seal ' + (extraClass || '') + '">' + Array.from(text).map((c) => '<span>' + esc(c) + '</span>').join('') + '</div>';
  }
  function mapX(wx) { return 15 + ((wx + 10) / 20) * 90; }
  function mapY(wz) { return 15 + ((wz + 10) / 20) * 90; }

  /* =========================================================
   *  初始化
   * ========================================================= */
  function init() {
    cacheEls();
    loadState();
    buildMiniMap();
    bindStaticEvents();
    initAudio();
    initHall();
    updateHud();
    updateSoundUI();
    updateEntryProgress();
    updateAvatarUI();
    updateTouchClass();
    window.requestAnimationFrame(uiTick);
    if (!state.avatarStored) window.setTimeout(maybeOpenAvatarFirstRun, 260);
  }

  function cacheEls() {
    const ids = [
      'app', 'scene', 'hud', 'brandBtn', 'roomPill', 'questTitle', 'questText', 'progressBar', 'bookBtn', 'sourcesBtn', 'soundBtn', 'soundGlyph', 'soundLabel', 'helpBtn',
      'minimapPanel', 'minimapWrap', 'sceneTags', 'interactPrompt', 'interactName', 'interactBtn', 'selfieBtn', 'letterBtn', 'controlsHint', 'joystick', 'joystickKnob', 'guideBar', 'guideText', 'guideClose',
      'entryScreen', 'entryBottomHint', 'enterBtn', 'entryResume', 'entryHelpBtn', 'entrySourcesBtn', 'entrySoundBtn', 'webglFallback',
      'portraitModal', 'portraitCard', 'portraitClose', 'portraitLeft', 'portraitVolume', 'portraitEra', 'portraitCanvas', 'portraitTheme', 'portraitIntro',
      'readerKicker', 'portraitTitle', 'portraitSourcesBtn', 'portraitLetterBtn', 'readerSteps', 'readerScroll', 'storyView', 'quizView', 'doneView',
      'prevBtn', 'nextBtn', 'readerPageCount', 'readerFoot',
      'bookDrawer', 'bookClose', 'bookSummary', 'bookList', 'bookSourcesBtn', 'bookResetBtn',
      'sourcesModal', 'sourcesClose', 'sourcesBody', 'rosterModal', 'rosterClose', 'rosterSummary', 'rosterTabs', 'rosterBody',
      'rosterOpenBtn', 'entryRosterBtn', 'roomModal', 'roomClose', 'roomGrid',
      'shareBtn', 'portraitShareBtn', 'selfieShareBtn', 'completeShareBtn', 'familyShareBtn',
      'shareModal', 'shareClose', 'shareCanvas', 'shareSources', 'shareReshootBtn', 'saveShareBtn',
      'sendShareBtn', 'copyShareBtn', 'shareLinkLine',
      'letterModal', 'letterClose', 'letterModalTitle', 'letterModalLede', 'letterBody', 'letterPrev', 'letterNext', 'letterCount',
      'helpModal', 'helpClose', 'helpOkBtn',
      'completeModal', 'completeClose', 'completeContinueBtn', 'certificateCanvas', 'certificateName', 'downloadCertBtn',
      'selfieModal', 'selfieClose', 'selfieTitle', 'selfieLede', 'selfieCanvas', 'downloadSelfieBtn', 'selfieContinueBtn',
      'drawModal', 'drawClose', 'drawTitle', 'drawIdle', 'drawReveal', 'drawArt', 'drawBtn', 'drawSeenText', 'tubeArt',
      'drawSignNo', 'drawQuoteText', 'drawQuoteBy', 'drawQuoteNote', 'drawSourceLink', 'composeBtn', 'drawAgainBtn', 'artAgainBtn',
      'calligraphyCanvas', 'artCaption', 'saveArtBtn', 'shareArtBtn', 'copyCaptionBtn',
      'familyModal', 'familyClose', 'familyTitle', 'familyLede', 'familyStats', 'familyIntro', 'familyStartBtn',
      'familyIntroCopy', 'familyNote', 'familyBackground', 'familyBackgroundCards', 'familyRandomBtn', 'familyBackBtn', 'familyEraSwitch',
      'familyPortrait', 'familyEndingPortrait', 'familyPlayerTitle', 'familyPlayerReview', 'familyIntegrityWarning',
      'familySeen', 'familyPlay', 'familyEvent', 'familyEventTitle', 'familyProgress', 'familyScene', 'familyQuote',
      'familyQuoteText', 'familyQuoteBy', 'familyOptions', 'familyOutcome', 'familyOutcomeProgress', 'familyChoiceMade',
      'familyOutcomeText', 'familyOutcomeVoice', 'familyOutcomeReply', 'familyOutcomeDelta', 'familyContinueBtn',
      'familyEnding', 'familyEndingSeal', 'familyEndingKicker', 'familyEndingTitle', 'familyEndingSub', 'familyEndingDesc',
      'familyEndingLetter', 'familyChoiceLog', 'familyCollectionTitle', 'familyCollection', 'familyAgainBtn', 'familyLeaveBtn',
      'avatarModal', 'avatarClose', 'avatarCanvas', 'avatarSummary', 'avatarConfirmBtn', 'entryAvatarBtn',
      'avatarOutfits', 'avatarOutfitHint', 'avatarGlassesRow',
      'visitorModal', 'visitorClose', 'visitorCrest', 'visitorName', 'visitorMeta', 'visitorTheme', 'visitorGreeting',
      'visitorTopics', 'visitorLog', 'visitorSources', 'visitorMetCount', 'visitorLeaveBtn', 'visitorSwapBtn',
      'visitorPickBtn', 'visitorPickModal', 'visitorPickClose', 'visitorPickCurrent', 'visitorPickRandomBtn',
      'visitorPickGrid',
      'toast', 'fx'
    ];
    ids.forEach((id) => { el[id] = $(id); });
  }

  function loadState() {
    let savedSeals = [];
    try { savedSeals = JSON.parse(storeGet(STORE.seals, '[]')); } catch (err) { savedSeals = []; }
    if (Array.isArray(savedSeals)) {
      savedSeals.forEach((id) => { if (FIG_BY_ID[id]) state.seals.add(id); });
    }
    state.holderName = storeGet(STORE.name, '') || '';
    state.sound = storeGet(STORE.sound, 'on') !== 'off';
    state.guideSeen = storeGet(STORE.guideSeen, '') === '1';
    const savedRoom = storeGet(STORE.room, '');
    state.roomId = AREA_BY_ID[savedRoom] ? savedRoom : ROOMS[0].id;
    let seen = [];
    try { seen = JSON.parse(storeGet(STORE.drawSeen, '[]')); } catch (err) { seen = []; }
    if (Array.isArray(seen)) seen.forEach((id) => { if (QUOTE_BY_ID[id]) state.drawSeen.add(id); });
    let endingSeen = [];
    try { endingSeen = JSON.parse(storeGet(STORE.familyEndings, '[]')); } catch (err) { endingSeen = []; }
    if (Array.isArray(endingSeen)) endingSeen.forEach((id) => { if (FAMILY_ENDINGS_BY_ID[id]) state.familySeen.add(id); });
    const savedAvatar = storeGet(STORE.avatar, '');
    if (savedAvatar) {
      try { state.avatar = normalizeAvatar(JSON.parse(savedAvatar)); state.avatarStored = true; } catch (err) { /* 保持默认形象 */ }
    }
    state.avatarDraft = cloneAvatar(state.avatar);
    let met = [];
    try { met = JSON.parse(storeGet(STORE.courtyardMet, '[]')); } catch (err) { met = []; }
    if (Array.isArray(met)) met.forEach((id) => { if (VISITOR_BY_ID[id]) state.courtyardMet.add(id); });
    state.touch = isTouchEnv();
    state.certDate = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function initAudio() {
    if (window.BaminAudio) {
      audio = new window.BaminAudio();
      audio.enabled = state.sound;
    }
  }

  function initHall() {
    if (!window.THREE || !window.BaminHall) {
      setupNo3d();
      return;
    }
    try {
      hall = new window.BaminHall(el.scene, { collected: Array.from(state.seals), roomId: state.roomId, avatar: state.avatar });
      hall.onNearChange = handleNearChange;
      hall.onPortraitClick = (id) => { openPortrait(id); };
      hall.onPortraitFar = (id) => {
        const f = FIG_BY_ID[id];
        if (f) showToast('再走近些——走到【' + figRoom(f).name + '】里「' + f.name + '」的画像前，就能翻阅这一卷了。');
      };
      hall.onLetterClick = (id) => { openLetter(id, 'hall'); };
      hall.onLetterFar = (id) => {
        const f = FIG_BY_ID[id];
        if (f) showToast('再走近些——走到「' + f.name + '」的画像前，才能翻开他的家书。');
      };
      hall.onStationChange = handleStationChange;
      hall.onStationClick = (id) => {
        if (id === 'studio-chair') openFamilySim();
        else if (id === 'studio-tube') openDrawModal();
        else if (id && id.indexOf('visitor:') === 0) openVisitor(id.slice(8));
      };
      hall.onStationFar = (id) => {
        if (id && id.indexOf('visitor:') === 0) {
          const v = VISITOR_BY_ID[id.slice(8)];
          showToast('再走近些——' + (v ? v.name : '那位来客') + '正等你上前见礼。');
        } else {
          showToast(id === 'studio-chair' ? '再走近些——书案后的太师椅，是这一代的家长位。' : '再走近些——书案上的家风签筒在等你。');
        }
      };
      hall.onPortal = (toId) => { walkThroughPortal(toId); };
      hall.onFirstMove = () => { hideGuide(); };
      state.roomId = hall.roomId;
      hall.setMode('entry');
      hall.setInputEnabled(false);
    } catch (err) {
      console.warn('3D 场景初始化失败：', err);
      setupNo3d();
    }
  }

  function setupNo3d() {
    state.no3d = true;
    hall = null;
    el.scene.classList.add('is-hidden');
    el.webglFallback.classList.remove('is-hidden');
    el.enterBtn.innerHTML = '翻阅' + ALL_CN + '位先贤 <i aria-hidden="true">→</i>';
    el.entryResume.classList.add('is-hidden');
    document.body.classList.add('no-3d');
  }

  /* =========================================================
   *  开场与进入
   * ========================================================= */
  function updateEntryProgress() {
    if (state.no3d) return;
    const n = state.seals.size;
    el.entryResume.classList.toggle('is-hidden', n === 0);
    if (n > 0) {
      el.entryResume.textContent = n >= ALL_COUNT ? ALL_CN + '印已齐 · 可重游六坊' : '上次已收 ' + n + ' / ' + ALL_COUNT + ' 枚印';
      el.enterBtn.innerHTML = (n >= ALL_COUNT ? '重游六坊' : '继续寻访') + ' <i aria-hidden="true">→</i>';
    } else {
      el.enterBtn.innerHTML = '入堂寻风 <i aria-hidden="true">→</i>';
    }
  }

  /* =========================================================
   *  巡堂小使 · 开场形象
   * ========================================================= */
  function avatarOutfitsFor(era) {
    return (AVATAR_STYLES.outfits && AVATAR_STYLES.outfits[era]) || [];
  }

  function avatarOutfitOf(a) {
    const list = avatarOutfitsFor(a.era);
    return list.find((o) => o.id === a.outfit) || list[0] || null;
  }

  function avatarEraInfo(era) {
    return (AVATAR_STYLES.eras || []).find((e) => e.id === era) || { label: era === 'modern' ? '现代' : '古代', short: era === 'modern' ? '现代装' : '古装' };
  }

  function avatarLabel(a) {
    const outfit = avatarOutfitOf(a);
    return avatarEraInfo(a.era).label + ' · ' + (a.gender === 'boy' ? '男孩' : '女孩') + ' · ' + (outfit ? outfit.name : '') +
      ' · ' + (a.hair === 'short' ? '短发' : '长发') + (a.era === 'modern' ? ' · ' + (a.glasses ? '戴眼镜' : '不戴眼镜') : '');
  }

  function saveAvatar() {
    storeSet(STORE.avatar, JSON.stringify(state.avatar));
  }

  function updateAvatarUI() {
    if (!el.entryAvatarBtn) return;
    const a = state.avatar;
    el.entryAvatarBtn.textContent = '小使 · ' + avatarEraInfo(a.era).short + ' · ' + (a.gender === 'boy' ? '男孩' : '女孩');
    el.entryAvatarBtn.setAttribute('aria-label', '换巡堂小使形象，当前：' + avatarLabel(a));
  }

  function renderAvatarDraft() {
    if (!el.avatarCanvas) return;
    PA.renderAvatarPreview(el.avatarCanvas, state.avatarDraft);
    el.avatarSummary.textContent = avatarLabel(state.avatarDraft);
    const outfits = avatarOutfitsFor(state.avatarDraft.era);
    el.avatarOutfits.innerHTML = outfits.map((o) =>
      '<button type="button" class="avatar-chip" data-avatar-group="outfit" data-avatar-value="' + o.id + '" title="' + esc(o.note) + '">' + esc(o.name) + '</button>'
    ).join('');
    const currentOutfit = avatarOutfitOf(state.avatarDraft);
    el.avatarOutfitHint.textContent = currentOutfit ? currentOutfit.note : '';
    el.avatarGlassesRow.classList.toggle('is-hidden', state.avatarDraft.era !== 'modern');
    el.avatarModal.querySelectorAll('.avatar-chip').forEach((b) => {
      const group = b.getAttribute('data-avatar-group');
      const value = b.getAttribute('data-avatar-value');
      let on = false;
      if (group === 'gender') on = state.avatarDraft.gender === value;
      else if (group === 'hair') on = state.avatarDraft.hair === value;
      else if (group === 'glasses') on = state.avatarDraft.glasses === (value === '1');
      else if (group === 'era') on = state.avatarDraft.era === value;
      else if (group === 'outfit') on = state.avatarDraft.outfit === value;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function openAvatarModal() {
    if (!el.avatarModal || state.modal || state.drawer || state.started) return;
    pushFocus();
    state.avatarDraft = cloneAvatar(state.avatar);
    state.modal = 'avatar';
    el.avatarModal.classList.remove('is-hidden');
    renderAvatarDraft();
    syncInput();
    el.avatarClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeAvatarModal() {
    if (state.modal !== 'avatar') return;
    el.avatarModal.classList.add('is-hidden');
    state.modal = null;
    if (!state.avatarStored) {
      state.avatarStored = true;
      saveAvatar();
    }
    state.avatarDraft = cloneAvatar(state.avatar);
    updateAvatarUI();
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function confirmAvatar() {
    if (state.modal !== 'avatar') return;
    state.avatar = cloneAvatar(state.avatarDraft);
    state.avatarStored = true;
    saveAvatar();
    if (hall) hall.setAvatar(state.avatar);
    updateAvatarUI();
    closeAvatarModal();
    if (audio) audio.ui();
  }

  function maybeOpenAvatarFirstRun() {
    if (state.avatarStored || state.started || state.modal) return;
    openAvatarModal();
  }

  function enterHall() {
    if (state.no3d) { openBook(); return; }
    if (state.started) return;
    hideGuide();
    state.started = true;
    state.view = 'play';
    if (audio) {
      audio.ensure();
      if (state.sound) audio.ui();
    }
    el.entryScreen.classList.add('is-leaving');
    window.setTimeout(() => { el.entryScreen.classList.add('is-hidden'); }, 560);
    el.hud.classList.remove('is-hidden');
    el.minimapPanel.classList.remove('is-hidden');
    el.joystick.classList.toggle('is-hidden', !state.touch);
    el.controlsHint.classList.toggle('is-hidden', state.touch);
    document.body.classList.add('in-play');
    if (hall) {
      hall.setMode('play');
      hall.refreshLocation();
      if (currentArea().type === 'courtyard') {
        if (hall.isMobileLayout) { hall.cam.targetDist = 8.9; hall.cam.dist = 8.9; }
        refreshCourtyardVisitors({ silent: true });
        startCourtyardTimer();
      }
    }
    syncInput();
    updateHud();
    window.setTimeout(showGuideIfNeeded, 700);
  }

  function showGuideIfNeeded() {
    if (!state.started || state.guideSeen || state.modal || state.drawer) return;
    state.guideSeen = true;
    storeSet(STORE.guideSeen, '1');
    if (currentArea().type === 'courtyard') {
      el.guideText.innerHTML = state.touch
        ? '拖左下角<b>摇杆</b>走近庭中来客，靠近后点“交谈”。点左上角名牌换区域，月门可回六坊，东壁小门可进翰墨斋。'
        : '用 <b>W A S D</b> 走近庭中来客，靠近后按 <b>E</b> 或点“交谈”。点左上角名牌换区域；月门可回六坊，东壁小门可进翰墨斋。';
    } else {
      el.guideText.innerHTML = state.touch
        ? '拖左下角<b>摇杆</b>走近本坊先贤画像，靠近后点画像或“翻阅”。点左上角名牌换区域；墙边敞开的坊门可去邻坊，院门通庭院。'
        : '用 <b>W A S D</b> 走近本坊先贤画像，点画像或按 <b>E</b> 翻阅；点左上角名牌换区域。墙边敞开的坊门可去邻坊，院门通庭院；拖动环视，<b>P</b> 可合影。';
    }
    el.guideBar.classList.remove('is-hidden');
    clearTimeout(state.guideTimer);
    state.guideTimer = window.setTimeout(hideGuide, 15000);
  }

  function hideGuide() {
    if (!el.guideBar) return;
    el.guideBar.classList.add('is-hidden');
    clearTimeout(state.guideTimer);
  }

  /* =========================================================
   *  输入同步与指针
   * ========================================================= */
  function syncInput() {
    const overlayOpen = !!(state.modal || state.drawer);
    const paused = overlayOpen || state.view !== 'play' || !state.started;
    if (hall && hall.paused !== paused) hall.setInputEnabled(!paused);
    document.body.classList.toggle('has-overlay', overlayOpen);
    updateMapDots();
  }

  function pushFocus() {
    const a = document.activeElement;
    state.focusStack.push(a && a !== document.body ? a : null);
  }
  function popFocus() {
    const a = state.focusStack.pop();
    if (a && a.isConnected && a.getClientRects().length > 0) {
      try { a.focus({ preventScroll: true }); return; } catch (err) { /* noop */ }
    }
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
  }

  function updateTouchClass() {
    state.touch = isTouchEnv();
    document.body.classList.toggle('is-touch', state.touch);
    if (el.entryBottomHint) {
      el.entryBottomHint.textContent = state.touch ? '拖动左下摇杆行走 · 滑动环视 · 临近翻阅' : '拖拽环视 · WASD 行走 · 临近翻阅';
    }
    if (state.started) {
      el.joystick.classList.toggle('is-hidden', !state.touch);
      el.controlsHint.classList.toggle('is-hidden', state.touch);
    }
  }

  function bindJoystick() {
    const ring = el.joystick.querySelector('.joystick-ring');
    let pointerId = null;
    const maxR = 34;
    const reset = () => {
      pointerId = null;
      el.joystickKnob.style.transform = 'translate(-50%, -50%)';
      if (hall) hall.setJoystick(0, 0);
    };
    const move = (e) => {
      if (pointerId !== e.pointerId) return;
      const r = ring.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
      el.joystickKnob.style.transform = 'translate(-50%, -50%) translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      if (hall) hall.setJoystick(dx / maxR, -dy / maxR);
    };
    ring.addEventListener('pointerdown', (e) => {
      if (state.modal || state.drawer || state.view !== 'play') return;
      e.preventDefault();
      e.stopPropagation();
      pointerId = e.pointerId;
      try { ring.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      move(e);
    });
    ring.addEventListener('pointermove', (e) => { e.stopPropagation(); move(e); });
    const up = (e) => {
      if (pointerId !== e.pointerId) return;
      e.stopPropagation();
      reset();
    };
    ring.addEventListener('pointerup', up);
    ring.addEventListener('pointercancel', up);
    ring.addEventListener('lostpointercapture', () => { if (pointerId !== null) reset(); });
  }

  /* =========================================================
   *  行游戏：HUD、巡堂图、附近交互
   * ========================================================= */
  function updateHud() {
    const n = state.seals.size;
    const room = currentArea();
    if (el.visitorPickBtn) el.visitorPickBtn.classList.toggle('is-hidden', room.type !== 'courtyard');
    document.body.classList.toggle('in-courtyard', room.type === 'courtyard');
    el.progressBar.style.width = Math.round(n / ALL_COUNT * 100) + '%';
    el.questTitle.textContent = room.name + ' · ' + room.title;
    if (room.type === 'studio') {
      el.questText.textContent = '抽签挥毫 · 太师椅当家';
      el.roomPill.setAttribute('aria-label', '当前在翰墨斋。点击打开八闽家风图，切换区域');
      if (el.controlsHint) el.controlsHint.innerHTML = HINT_STUDIO;
    } else if (room.type === 'courtyard') {
      el.questText.textContent = '来客 ' + state.courtyardIds.length + ' 位 · 已遇 ' + state.courtyardMet.size + ' / ' + COURTYARD_VISITORS.length;
      el.roomPill.setAttribute('aria-label', '当前在榕荫庭院。点击打开八闽家风图，切换区域');
      if (el.controlsHint) el.controlsHint.innerHTML = HINT_COURTYARD;
    } else {
      const got = roomFigures(room.id).filter((f) => state.seals.has(f.id)).length;
      el.questText.textContent = '本坊 ' + got + '/' + room.figures.length + ' · ' + (n >= ALL_COUNT ? ALL_CN + '印已齐' : '全图 ' + n + '/' + ALL_COUNT + ' 印');
      el.roomPill.setAttribute('aria-label', '当前在' + room.name + '。点击打开八闽家风图，切换家风坊');
      if (el.controlsHint) el.controlsHint.innerHTML = HINT_FIGURE;
    }
    updateMapDots();
  }

  function buildMiniMap() {
    const room = currentArea();
    const isStudio = room.type === 'studio';
    const isCourt = room.type === 'courtyard';
    let desk = '';
    if (isStudio) {
      const dx1 = mapX(-2.8), dx2 = mapX(2.8), dz1 = mapY(-5.42), dz2 = mapY(-3.68);
      const tx = mapX(-1.8), ty = mapY(-4.02);
      const cx = mapX(0), cy = mapY(-6.72);
      desk = '<rect class="map-studio-desk" x="' + dx1.toFixed(1) + '" y="' + dz1.toFixed(1) + '" width="' + (dx2 - dx1).toFixed(1) + '" height="' + (dz2 - dz1).toFixed(1) + '" rx="1.5"></rect>' +
        '<text class="map-dot-label" x="60" y="' + (dz2 + 9).toFixed(1) + '" text-anchor="middle">书案</text>' +
        '<circle class="map-station-dot" cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="3"></circle>' +
        '<text class="map-dot-label is-station-label" x="' + (tx - 6).toFixed(1) + '" y="' + (ty + 1.5).toFixed(1) + '" text-anchor="end">签筒</text>' +
        '<circle class="map-chair-dot" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3"></circle>' +
        '<text class="map-dot-label is-station-label" x="60" y="' + (cy - 6).toFixed(1) + '" text-anchor="middle">太师椅</text>';
    }
    let courtMap = '';
    if (isCourt) {
      const tX = mapX(-5.1), tY = mapY(-5.1);
      const pX = mapX(4.55), pY = mapY(-4.85);
      courtMap = '<circle class="map-court-tree" cx="' + tX.toFixed(1) + '" cy="' + tY.toFixed(1) + '" r="9"></circle>' +
        '<text class="map-court-mark" x="' + tX.toFixed(1) + '" y="' + (tY + 2).toFixed(1) + '">榕</text>' +
        '<rect class="map-court-pavilion" x="' + (pX - 7).toFixed(1) + '" y="' + (pY - 6).toFixed(1) + '" width="14" height="12" rx="2"></rect>' +
        '<text class="map-court-mark" x="' + pX.toFixed(1) + '" y="' + (pY + 1.8).toFixed(1) + '" style="font-size:5.2px">亭</text>';
      state.courtyardIds.slice(0, 3).forEach((vid, i) => {
        const v = VISITOR_BY_ID[vid];
        if (!v) return;
        const spot = COURT_VISITOR_SPOTS[i];
        const vx = mapX(spot[0]), vy = mapY(spot[1]);
        courtMap += '<circle class="map-visitor-dot' + (state.courtyardMet.has(vid) ? ' is-found' : '') + '" data-visitor="' + vid + '" cx="' + vx.toFixed(1) + '" cy="' + vy.toFixed(1) + '" r="3.6"></circle>' +
          '<text class="map-dot-label" x="' + vx.toFixed(1) + '" y="' + (vy - 6.2).toFixed(1) + '" text-anchor="middle">' + esc(v.name) + '</text>';
      });
    }
    const figs = roomFigures(room.id).map((f) => {
      const x = mapX(f.world.x), y = mapY(f.world.z);
      let lx = x, ly = y + 11.5, anchor = 'middle';
      if (f.wall === 'north') { ly = y + 11.5; lx = x; }
      else if (f.wall === 'east') { lx = x - 10.5; ly = y + 1.4; anchor = 'end'; }
      else if (f.wall === 'south') { ly = y - 6.2; lx = x; anchor = 'middle'; }
      else if (f.wall === 'west') { lx = x + 10.5; ly = y + 1.4; anchor = 'start'; }
      return '<g><circle class="map-dot" data-figure="' + f.id + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.3"></circle>' +
        '<text class="map-dot-label" data-figure="' + f.id + '" x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + anchor + '">' + esc(f.name) + '</text></g>';
    }).join('');
    el.minimapWrap.innerHTML =
      '<svg viewBox="0 0 120 120" role="img" aria-label="' + esc(room.name) + (isStudio ? '平面图：书案上的签筒与案后的太师椅，箭头表示你的位置。' : (isCourt ? '庭院平面图：榕树、清风亭与三位来客，箭头表示你的位置。' : '平面图：本坊先贤画像，圆点表示已收印，箭头表示你的位置。')) + '">' +
        '<rect class="map-room" x="15" y="15" width="90" height="90" rx="3"></rect>' +
        '<line class="map-wall-line" x1="15" y1="15" x2="105" y2="15"></line>' +
        '<line class="map-wall-line" x1="15" y1="105" x2="105" y2="105"></line>' +
        '<line class="map-wall-line" x1="15" y1="15" x2="15" y2="105"></line>' +
        '<line class="map-wall-line" x1="105" y1="15" x2="105" y2="105"></line>' +
        '<circle class="map-medallion" cx="60" cy="60" r="9"></circle>' +
        '<text class="map-wall-text" x="60" y="11.3">北</text>' +
        '<text class="map-wall-text" x="60" y="114.9">南</text>' +
        '<text class="map-wall-text" x="114.2" y="61">东</text>' +
        '<text class="map-wall-text" x="5.8" y="61">西</text>' +
        (isStudio ? desk : (isCourt ? courtMap : figs)) +
        '<g id="mapPlayer">' +
          '<path class="map-player-cone" d="M0,-5 L-10,-23 Q0,-30 10,-23 Z"></path>' +
          '<path class="map-player" d="M0,-7 L5.5,6 L0,3.5 L-5.5,6 Z"></path>' +
        '</g>' +
      '</svg>';
    updateMapDots();
  }

  function updateMapDots() {
    if (!el.minimapWrap) return;
    const overlay = !!(state.modal || state.drawer);
    el.minimapWrap.querySelectorAll('.map-dot').forEach((dot) => {
      const id = dot.getAttribute('data-figure');
      dot.classList.toggle('is-found', state.seals.has(id));
      dot.classList.toggle('is-near', state.nearId === id && !overlay && state.view === 'play');
    });
    el.minimapWrap.querySelectorAll('.map-dot-label').forEach((label) => {
      const id = label.getAttribute('data-figure');
      label.classList.toggle('is-found', state.seals.has(id));
    });
    const stationDot = el.minimapWrap.querySelector('.map-station-dot');
    if (stationDot) stationDot.classList.toggle('is-near', state.stationId === 'studio-tube' && !overlay && state.view === 'play');
    const chairDot = el.minimapWrap.querySelector('.map-chair-dot');
    if (chairDot) chairDot.classList.toggle('is-near', state.stationId === 'studio-chair' && !overlay && state.view === 'play');
    el.minimapWrap.querySelectorAll('.map-visitor-dot').forEach((dot) => {
      const id = dot.getAttribute('data-visitor');
      if (!id) return;
      dot.classList.toggle('is-found', state.courtyardMet.has(id));
      dot.classList.toggle('is-near', state.stationId === 'visitor:' + id && !overlay && state.view === 'play');
    });
  }

  function updateMapPlayer() {
    const player = $('mapPlayer');
    if (!player) return;
    if (!hall || !state.started) { player.style.display = 'none'; return; }
    const s = hall.getDebugState();
    const px = mapX(s.player.x), py = mapY(s.player.z);
    const deg = 180 - s.player.facing * 180 / Math.PI;
    player.setAttribute('transform', 'translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ') rotate(' + deg.toFixed(1) + ')');
    player.style.display = '';
  }

  function handleNearChange(id) {
    state.nearId = id;
    renderInteractPrompt();
    updateMapDots();
  }

  function handleStationChange(id) {
    state.stationId = id || null;
    state.stationNear = !!id;
    renderInteractPrompt();
    updateMapDots();
  }

  function openCurrentStation() {
    if (state.modal || state.drawer) return;
    if (state.stationId === 'studio-chair') openFamilySim();
    else if (state.stationId === 'studio-tube') openDrawModal();
    else if (state.stationId && state.stationId.indexOf('visitor:') === 0) openVisitor(state.stationId.slice(8));
  }

  function ensureStationTag() {
    if (state.stationTagEl) return state.stationTagEl;
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = 'scene-tag station-tag';
    tag.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.stationNear && !state.modal && !state.drawer) openCurrentStation();
    });
    tag.innerHTML = '<span class="tag-seal">签</span><span>家风签筒</span>' +
      (state.touch ? '' : '<span class="tag-key">E · 抽签</span>');
    el.sceneTags.appendChild(tag);
    state.stationTagEl = tag;
    return tag;
  }

  function renderInteractPrompt() {
    const prompt = el.interactPrompt;
    const f = state.nearId ? FIG_BY_ID[state.nearId] : null;
    const seal = prompt.querySelector('.interact-seal');
    const eyebrow = prompt.querySelector('.interact-copy small');
    if (f) {
      prompt.classList.remove('is-station');
      el.interactName.textContent = f.name + ' · ' + f.theme;
      if (seal) seal.textContent = '阅';
      if (eyebrow) eyebrow.textContent = '已走近画像';
      el.interactBtn.innerHTML = '翻阅 <span class="keycap">E</span>';
      const hasLetters = !!(f.letters && f.letters.length);
      el.letterBtn.classList.toggle('is-hidden', !hasLetters);
      el.letterBtn.setAttribute('data-figure', state.nearId);
      el.letterBtn.setAttribute('aria-label', '翻开' + f.name + '的家书（L）');
      prompt.classList.remove('is-hidden');
      if (!state.tagEl) {
        state.tagEl = document.createElement('button');
        state.tagEl.type = 'button';
        state.tagEl.className = 'scene-tag';
        state.tagEl.addEventListener('click', (e) => {
          e.stopPropagation();
          const tid = state.tagEl.getAttribute('data-figure');
          if (tid && state.nearId === tid && !state.modal && !state.drawer) openPortrait(tid);
        });
        el.sceneTags.appendChild(state.tagEl);
      }
      state.tagEl.setAttribute('data-figure', state.nearId);
      state.tagEl.innerHTML = '<span class="tag-seal">' + esc(Array.from(f.theme)[0]) + '</span><span>' + esc(f.name) + ' · ' + esc(f.theme) + '</span>' + (state.touch ? '' : '<span class="tag-key">E · 翻阅</span>');
      state.tagEl.style.display = 'inline-flex';
      if (state.stationTagEl) state.stationTagEl.style.display = 'none';
      document.body.classList.add('has-interact');
      hideGuide();
    } else if (state.stationNear && state.stationId) {
      const visitor = state.stationId.indexOf('visitor:') === 0 ? VISITOR_BY_ID[state.stationId.slice(8)] : null;
      const isChair = state.stationId === 'studio-chair';
      prompt.classList.add('is-station');
      prompt.classList.remove('is-hidden');
      el.letterBtn.classList.add('is-hidden');
      if (state.tagEl) state.tagEl.style.display = 'none';
      const tag = ensureStationTag();
      if (visitor) {
        const initial = Array.from(visitor.name)[0] || '谈';
        if (seal) seal.textContent = initial;
        if (eyebrow) eyebrow.textContent = '庭院来客';
        el.interactName.textContent = visitor.name + ' · ' + visitor.theme;
        el.interactBtn.innerHTML = '交谈 <span class="keycap">E</span>';
        tag.innerHTML = '<span class="tag-seal">' + esc(initial) + '</span><span>' + esc(visitor.name) + ' · ' + esc(visitor.theme) + '</span>' +
          (state.touch ? '' : '<span class="tag-key">E · 交谈</span>');
      } else {
        if (seal) seal.textContent = isChair ? '座' : '签';
        if (eyebrow) eyebrow.textContent = isChair ? '已走近太师椅' : '已走近签筒';
        el.interactName.textContent = isChair ? '太师椅 · 坐一日家长' : '家风签筒 · 抽一支家风签';
        el.interactBtn.innerHTML = (isChair ? '入座' : '抽签') + ' <span class="keycap">E</span>';
        tag.innerHTML = '<span class="tag-seal">' + (isChair ? '座' : '签') + '</span><span>' + (isChair ? '太师椅 · 当家五十年' : '家风签筒') + '</span>' +
          (state.touch ? '' : '<span class="tag-key">E · ' + (isChair ? '入座' : '抽签') + '</span>');
      }
      tag.style.display = 'inline-flex';
      document.body.classList.add('has-interact');
      hideGuide();
    } else {
      prompt.classList.add('is-hidden');
      prompt.classList.remove('is-station');
      el.letterBtn.classList.add('is-hidden');
      el.interactBtn.innerHTML = '翻阅 <span class="keycap">E</span>';
      if (state.tagEl) state.tagEl.style.display = 'none';
      if (state.stationTagEl) state.stationTagEl.style.display = 'none';
      document.body.classList.remove('has-interact');
    }
  }

  function positionSceneTag() {
    if (!state.tagEl || !state.nearId) return;
    if (!hall || state.modal || state.drawer || state.view !== 'play') {
      state.tagEl.style.display = 'none';
      return;
    }
    const pos = hall.getNearTag();
    if (pos && pos.id === state.nearId) {
      state.tagEl.style.display = 'inline-flex';
      state.tagEl.style.left = pos.x.toFixed(1) + 'px';
      state.tagEl.style.top = (pos.y - 4).toFixed(1) + 'px';
    } else {
      state.tagEl.style.display = 'none';
    }
  }

  function positionStationTag() {
    if (!state.stationTagEl || !state.stationNear || state.nearId) {
      if (state.stationTagEl) state.stationTagEl.style.display = 'none';
      return;
    }
    if (!hall || state.modal || state.drawer || state.view !== 'play') {
      state.stationTagEl.style.display = 'none';
      return;
    }
    const pos = hall.getStationTag();
    if (pos) {
      state.stationTagEl.style.display = 'inline-flex';
      state.stationTagEl.style.left = pos.x.toFixed(1) + 'px';
      state.stationTagEl.style.top = (pos.y - 4).toFixed(1) + 'px';
    } else {
      state.stationTagEl.style.display = 'none';
    }
  }

  function uiTick(now) {
    if (state.started && state.view === 'play' && !state.modal && !state.drawer) {
      positionSceneTag();
      positionStationTag();
      if (now - state.lastMapUpdate > 65) {
        updateMapPlayer();
        state.lastMapUpdate = now;
      }
      if (hall && hall.player.moving && now - state.lastStepSound > 420) {
        state.lastStepSound = now;
        if (audio) audio.walk();
      }
    } else {
      if (state.tagEl) state.tagEl.style.display = 'none';
      if (state.stationTagEl) state.stationTagEl.style.display = 'none';
    }
    window.requestAnimationFrame(uiTick);
  }

  /* =========================================================
   *  卷轴阅读
   * ========================================================= */
  function openPortrait(id, fromNo3d) {
    const f = FIG_BY_ID[id];
    if (!f) return;
    if (!state.started && !state.no3d) return;
    if (state.modal) return;
    hideGuide();
    if (state.drawer) closeBook({ silent: true });
    state.reader = { id, page: 0, mode: 'read', wrong: new Set(), quizSolved: false, justEarned: false };
    state.currentId = id;
    state.modal = 'portrait';
    state.underModal = null;
    pushFocus();
    fillPortraitChrome(f);
    renderPortraitCanvas(f, el.portraitCanvas, 600, 900);
    el.portraitSourcesBtn.setAttribute('data-figure', id);
    renderReader();
    el.portraitModal.classList.remove('is-hidden');
    syncInput();
    el.readerScroll.scrollTop = 0;
    el.portraitClose.focus({ preventScroll: true });
    if (audio) { audio.ensure(); audio.openScroll(); }
    updateMapDots();
  }

  function fillPortraitChrome(f) {
    const room = figRoom(f);
    const hasLetters = !!(f.letters && f.letters.length);
    el.portraitLeft.style.setProperty('--left-a', f.palette.bgA);
    el.portraitLeft.style.setProperty('--left-b', f.palette.bgB);
    el.portraitLeft.style.setProperty('--accent', f.palette.accent);
    el.portraitLeft.style.setProperty('--accent-soft', PA.rgba(f.palette.accent, 0.22));
    el.portraitLeft.setAttribute('data-mark', Array.from(f.theme)[0] || '风');
    el.portraitVolume.textContent = '卷' + ROMAN[f.volume - 1] + ' · 共' + ROMAN[ALL_COUNT - 1] + '卷';
    el.portraitEra.textContent = window.innerWidth <= 920 ? f.era : f.lifespan + ' · ' + f.era;
    el.portraitTheme.textContent = f.theme;
    el.portraitIntro.textContent = f.intro;
    el.readerKicker.textContent = room.name + ' · ' + room.title + '  ／  ' + f.courtesy;
    el.portraitTitle.textContent = f.name + ' · ' + f.theme;
    el.portraitCanvas.setAttribute('aria-label', f.name + '的原创风格化画像');
    el.portraitLetterBtn.classList.toggle('is-hidden', !hasLetters);
    el.portraitLetterBtn.setAttribute('data-figure', f.id);
    el.portraitLetterBtn.setAttribute('aria-label', '翻开' + f.name + '的家书');
  }

  function renderPortraitCanvas(f, canvas, w, h) {
    const img = PA.renderPortrait(f, w, h);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
  }

  function updateReaderSteps(mode, page) {
    const steps = el.readerSteps.querySelectorAll('.reader-step');
    steps.forEach((step) => {
      const i = Number(step.getAttribute('data-step'));
      step.classList.remove('is-active', 'is-done');
      if (mode === 'done') {
        step.classList.add('is-done');
      } else if (mode === 'quiz') {
        step.classList.add(i < 3 ? 'is-done' : 'is-active');
      } else if (i < page) {
        step.classList.add('is-done');
      } else if (i === page) {
        step.classList.add('is-active');
      }
    });
  }

  function renderReader() {
    const r = state.reader;
    if (!r) return;
    const f = FIG_BY_ID[r.id];
    updateReaderSteps(r.mode, r.page);
    el.storyView.classList.add('is-hidden');
    el.quizView.classList.add('is-hidden');
    el.doneView.classList.add('is-hidden');

    if (r.mode === 'read') {
      el.storyView.classList.remove('is-hidden');
      el.readerFoot.classList.remove('is-hidden');
      renderStory(f, r.page);
      el.prevBtn.disabled = r.page === 0;
      el.readerPageCount.textContent = (r.page + 1) + ' / 3';
      if (r.page < 2) {
        el.nextBtn.innerHTML = '下一页 <i aria-hidden="true">→</i>';
      } else if (state.seals.has(r.id)) {
        el.nextBtn.innerHTML = '重温家风印 <i aria-hidden="true">→</i>';
      } else {
        el.nextBtn.innerHTML = '去作答 <i aria-hidden="true">→</i>';
      }
    } else if (r.mode === 'quiz') {
      el.quizView.classList.remove('is-hidden');
      el.readerFoot.classList.add('is-hidden');
      renderQuiz(f);
    } else {
      el.doneView.classList.remove('is-hidden');
      el.readerFoot.classList.add('is-hidden');
      renderDone(f);
    }
    el.readerScroll.scrollTop = 0;
  }

  function renderStory(f, page) {
    const p = f.pages[page];
    let html = '<div class="story-kicker">' + esc(p.kicker) + ' · 卷' + ROMAN[f.volume - 1] + '</div>' +
      '<h3 class="story-title">' + esc(p.title) + '</h3>' +
      '<div class="story-paras">' + p.paras.map((para) => '<p>' + esc(para) + '</p>').join('') + '</div>';
    if (p.quote) {
      html += '<figure class="story-quote">' +
        '<blockquote>' + esc(p.quote) + '</blockquote>' +
        '<cite>' + esc(p.quoteBy) + '</cite>' +
      '</figure>';
    }
    if (page === 2) {
      html += '<p class="story-note"><b>史实小注</b>　' + esc(f.factNote) + '</p>';
    }
    el.storyView.innerHTML = html;
    state.lastStory = { figureId: f.id, page: page };
  }

  function quizFeedbackHtml(kind, text) {
    if (kind === 'wrong') {
      return '<div class="quiz-feedback is-wrong" role="status"><span aria-hidden="true">○</span><div><strong>不急，再想想</strong><p>' + esc(text) + '</p></div></div>';
    }
    return '<div class="quiz-feedback is-correct" role="status"><span aria-hidden="true">✓</span><div><strong>答对了</strong><p>' + esc(text) + '</p></div></div>';
  }

  function renderQuiz(f) {
    const r = state.reader;
    const q = f.quiz;
    let html = '<div class="quiz-topline"><span class="quiz-badge">家风小考</span><span class="quiz-progress">卷' + ROMAN[f.volume - 1] + ' · 答对即可收印</span></div>' +
      '<h3 class="quiz-question">' + esc(q.question) + '</h3><div class="quiz-options" role="group" aria-label="选项">';
    q.options.forEach((opt, i) => {
      let cls = '';
      let disabled = false;
      if (r.quizSolved && i === q.answer) { cls = 'is-correct'; disabled = true; }
      else if (r.wrong.has(i)) { cls = 'is-wrong'; disabled = true; }
      else if (r.quizSolved) { disabled = true; }
      html += '<button class="quiz-option ' + cls + '" data-index="' + i + '" type="button"' + (disabled ? ' disabled' : '') + '>' +
        '<span class="opt-letter">' + 'ABCD'.charAt(i) + '</span><span>' + esc(opt) + '</span></button>';
    });
    html += '</div>';
    if (r.quizSolved) {
      html += quizFeedbackHtml('correct', q.explain);
      html += '<div class="quiz-solved-actions"><button id="claimSealBtn" class="btn-primary btn-primary--small" type="button">收下这枚家风印 <i aria-hidden="true">→</i></button></div>';
    } else if (r.wrong.size > 0) {
      html += quizFeedbackHtml('wrong', q.hint);
    }
    html += '<div class="quiz-backrow"><button id="quizBackBtn" class="btn-quiet" type="button">回到原文再读一遍</button></div>';
    el.quizView.innerHTML = html;

    el.quizView.querySelectorAll('.quiz-option').forEach((btn) => {
      btn.addEventListener('click', () => handleQuizAnswer(Number(btn.getAttribute('data-index')), f));
    });
    const back = $('quizBackBtn');
    if (back) back.addEventListener('click', () => {
      r.mode = 'read';
      r.page = 2;
      if (audio) audio.page();
      renderReader();
    });
    const claim = $('claimSealBtn');
    if (claim) claim.addEventListener('click', claimSeal);
  }

  function handleQuizAnswer(idx, f) {
    const r = state.reader;
    if (!r || r.mode !== 'quiz' || r.quizSolved) return;
    const q = f.quiz;
    if (r.wrong.has(idx)) return;
    const keepScroll = el.readerScroll.scrollTop;
    if (idx === q.answer) {
      r.quizSolved = true;
      if (audio) audio.correct();
    } else {
      r.wrong.add(idx);
      if (audio) audio.wrong();
    }
    renderReader();
    el.readerScroll.scrollTop = keepScroll;
    const active = el.quizView.querySelector('.quiz-option.is-correct:not([disabled]), #claimSealBtn');
    if (active) active.focus({ preventScroll: true });
  }

  function claimSeal() {
    const r = state.reader;
    if (!r) return;
    const f = FIG_BY_ID[r.id];
    const before = state.seals.size;
    if (!state.seals.has(f.id)) {
      state.seals.add(f.id);
      saveSeals();
      updateHud();
      updateEntryProgress();
      if (hall) hall.setCollected(state.seals);
    }
    r.justEarned = before < state.seals.size;
    r.mode = 'done';
    r.quizSolved = true;
    if (audio) { audio.ensure(); audio.stamp(); }
    spawnPetals(30);
    if (state.seals.size >= ALL_COUNT) state.pendingComplete = true;
    renderReader();
    updateMapDots();
  }

  function renderDone(f) {
    const r = state.reader;
    const n = state.seals.size;
    const all = n >= ALL_COUNT;
    const just = r.justEarned;
    const sealText = f.sealText;
    const extra = Array.from(sealText).length <= 3 ? 'is-three' : '';
    let desc;
    if (just) {
      desc = all
        ? '这是你的第 ' + ALL_COUNT + ' 枚家风印。' + ALL_CN + '位先贤、' + TOTAL_PAGES + '则故事，你已经全部读完。'
        : '这是你的第 ' + n + ' 枚家风印。还差 ' + (ALL_COUNT - n) + ' 位先贤，继续到六坊寻访吧。';
    } else {
      desc = f.name + '的故事与这枚「' + sealText + '」印，已安放在你的印谱里。你可以随时回来重读，也可以再答一次小考。';
    }
    let html = '<div class="done-card">' + sealMarkup(sealText, extra) +
      '<p class="done-kicker">卷' + ROMAN[f.volume - 1] + (just ? ' · 家风印已收录' : ' · 重温旧卷') + '</p>' +
      '<h3 class="done-title">' + (just ? '“' + esc(sealText) + '”已收入印谱' : '此卷已收入印谱') + '</h3>' +
      '<p class="done-desc">' + esc(desc) + '</p>' +
      '<div class="done-actions">';
    if (all) {
      html += '<button id="doneCertBtn" class="btn-primary btn-primary--small" type="button">查看传承证书 <i aria-hidden="true">→</i></button>' +
        '<button id="doneCloseBtn" class="btn-quiet" type="button">合卷归堂</button>';
    } else {
      html += '<button id="doneCloseBtn" class="btn-primary btn-primary--small" type="button">' + (just ? '合卷归堂，继续寻访' : '合卷归堂') + ' <i aria-hidden="true">→</i></button>' +
        '<button id="retakeQuizBtn" class="btn-quiet" type="button">再答一次</button>';
    }
    html += '</div>';
    if (all) html += '<p class="done-allnote">' + ALL_CN + '印已齐 · 六坊清风</p>';
    html += '</div>';
    el.doneView.innerHTML = html;

    const close = $('doneCloseBtn');
    if (close) close.addEventListener('click', () => closePortrait());
    const retake = $('retakeQuizBtn');
    if (retake) retake.addEventListener('click', () => {
      r.mode = 'quiz';
      r.quizSolved = false;
      r.wrong.clear();
      r.justEarned = false;
      if (audio) audio.ui();
      renderReader();
      const first = el.quizView.querySelector('.quiz-option');
      if (first) first.focus({ preventScroll: true });
    });
    const cert = $('doneCertBtn');
    if (cert) cert.addEventListener('click', () => {
      closePortrait({ skipComplete: true });
      openComplete();
    });
  }

  function closePortrait(opts) {
    if (state.modal !== 'portrait') return;
    el.portraitModal.classList.add('is-hidden');
    state.modal = null;
    state.currentId = null;
    state.reader = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
    if (state.pendingComplete && !(opts && opts.skipComplete)) {
      state.pendingComplete = false;
      window.setTimeout(openComplete, 260);
    }
  }

  function handlePrev() {
    const r = state.reader;
    if (!r || r.mode !== 'read' || r.page <= 0) return;
    r.page -= 1;
    if (audio) audio.page();
    renderReader();
  }
  function handleNext() {
    const r = state.reader;
    if (!r || r.mode !== 'read') return;
    if (r.page < 2) {
      r.page += 1;
      if (audio) audio.page();
      renderReader();
      return;
    }
    if (state.seals.has(r.id)) {
      r.mode = 'done';
      r.justEarned = false;
      if (audio) audio.page();
      renderReader();
    } else {
      r.mode = 'quiz';
      if (audio) audio.page();
      renderReader();
      const first = el.quizView.querySelector('.quiz-option');
      if (first) first.focus({ preventScroll: true });
    }
  }

  /* =========================================================
   *  印谱抽屉
   * ========================================================= */
  function getThumb(f) {
    if (!state.thumbCache[f.id]) {
      const c = PA.renderPortraitThumb(f, 112);
      state.thumbCache[f.id] = c;
    }
    return state.thumbCache[f.id];
  }

  function renderBook() {
    const n = state.seals.size;
    const all = n >= ALL_COUNT;
    let sum = '<div class="book-progress-ring" style="--p:' + Math.round(n / ALL_COUNT * 100) + '"><span>' + n + '<small>/' + ALL_COUNT + '</small></span></div>' +
      '<div class="book-summary-copy"><strong>' +
      (all ? ALL_CN + '印已齐，六坊清风' : (n === 0 ? '印谱还是素页' : '已收 ' + n + ' 枚 · 还差 ' + (ALL_COUNT - n) + ' 枚')) +
      '</strong><p>' +
      (all
        ? '你已读完全部' + TOTAL_PAGES + '则故事。可以查看传承证书，也可以继续到六坊走走。'
        : (n === 0
          ? '走近本坊先贤画像，读完三页故事并答对“家风小考”，就会收下一枚主题印。'
          : '下一枚，也许就在另一坊的画像前。走近画像，点击翻阅吧。')) +
      '</p>' + (all ? '<button class="btn-quiet" data-action="cert" type="button">查看传承证书 →</button>' : '') + '</div>';
    el.bookSummary.innerHTML = sum;

    let html = '';
    ROOMS.forEach((room) => {
      const wf = roomFigures(room.id);
      const got = wf.filter((f) => state.seals.has(f.id)).length;
      html += '<section class="book-wall"><div class="book-wall-head"><span>' + esc(room.name) + ' · ' + esc(room.title) + '</span><i></i><small>' + got + ' / ' + wf.length + ' 枚</small></div>';
      wf.forEach((f) => {
        const found = state.seals.has(f.id);
        html += '<button class="book-item' + (found ? ' is-found' : '') + '" data-figure="' + f.id + '" type="button">' +
          '<span class="book-thumb" data-thumb="' + f.id + '"></span>' +
          '<span class="book-item-info"><strong>卷' + ROMAN[f.volume - 1] + ' · ' + esc(f.name) + '</strong><small>' + esc(f.era) + ' · ' + esc(f.region) + ' ／ ' + esc(f.theme) + '</small></span>' +
          '<span class="book-item-state">' + (found ? '已收录<small>点击重温</small>' : '待寻访<small>' + esc(room.name) + '</small>') + '</span>' +
          '</button>';
      });
      html += '</section>';
    });
    el.bookList.innerHTML = html;
    el.bookList.querySelectorAll('.book-thumb').forEach((host) => {
      const f = FIG_BY_ID[host.getAttribute('data-thumb')];
      const c = getThumb(f);
      host.appendChild(c);
    });
    el.bookList.scrollTop = 0;
    el.bookResetBtn.textContent = '重新开始';
    el.bookResetBtn.style.color = '';
    state.resetArmed = false;
    clearTimeout(state.resetTimer);
  }

  function openBook() {
    if (state.modal || state.drawer) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.drawer = true;
    renderBook();
    el.bookDrawer.classList.remove('is-hidden');
    syncInput();
    el.bookClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeBook(opts) {
    if (!state.drawer) return;
    el.bookDrawer.classList.add('is-hidden');
    state.drawer = false;
    popFocus();
    syncInput();
    if (audio && !(opts && opts.silent)) audio.closeScroll();
  }

  function handleBookItemClick(e) {
    const btn = e.target.closest('[data-figure]');
    if (!btn) return;
    const id = btn.getAttribute('data-figure');
    const f = FIG_BY_ID[id];
    if (!f) return;
    if (state.seals.has(id) || state.no3d) {
      if (audio) audio.ui();
      closeBook({ silent: true });
      openPortrait(id, state.no3d);
    } else {
      if (audio) audio.ui();
      showToast('这一卷在【' + figRoom(f).name + '】等你——走近画像后，点击卷轴或按 E 翻阅。');
    }
  }

  function resetProgress() {
    state.seals.clear();
    saveSeals();
    state.pendingComplete = false;
    if (hall) {
      hall.setCollected(state.seals);
      hall.refreshLocation();
      hall.cam.targetYaw = 0;
      hall.cam.targetPitch = 0.34;
      hall.cam.targetDist = hall.isMobileLayout ? 7.8 : 7.3;
    }
    updateHud();
    updateEntryProgress();
    updateMapDots();
    state.resetArmed = false;
    clearTimeout(state.resetTimer);
    renderBook();
    showToast('印谱已清空。' + ALL_CN + '位先贤还在六坊里，等你重新寻访。');
    if (audio) audio.ui();
  }

  function handleResetClick() {
    if (!state.resetArmed) {
      state.resetArmed = true;
      el.bookResetBtn.textContent = '再点一次，确认清空';
      el.bookResetBtn.style.color = '#a33d2e';
      clearTimeout(state.resetTimer);
      state.resetTimer = window.setTimeout(() => {
        state.resetArmed = false;
        el.bookResetBtn.textContent = '重新开始';
        el.bookResetBtn.style.color = '';
      }, 3200);
    } else {
      resetProgress();
    }
  }

  /* =========================================================
   *  史料与考据
   * ========================================================= */
  function renderSources(focusId) {
    const focused = focusId && FIG_BY_ID[focusId] ? FIG_BY_ID[focusId] : null;
    const list = focused ? [focused].concat(F.filter((f) => f.id !== focused.id)) : F;
    let html = '<div class="sources-method"><strong>我们怎样核对这些故事</strong><ol>' +
      D.methodology.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ol></div>';
    if (focused) {
      html += '<p class="sources-focus-note">当前展开：卷' + ROMAN[focused.volume - 1] + ' · ' + esc(focused.name) + '「' + esc(focused.theme) + '」　<button class="btn-quiet" data-sources-all type="button">查看全部' + ALL_CN + '位先贤 →</button></p>';
    }
    list.forEach((f, i) => {
      const room = figRoom(f);
      html += '<section class="source-group' + ((focused && i === 0) ? ' is-focused' : '') + '">' +
        '<div class="source-group-head"><span class="source-vol">卷' + ROMAN[f.volume - 1] + ' · ' + esc(room.name) + ' · ' + esc(room.title) + '</span>' +
        '<h3>' + esc(f.name) + '「' + esc(f.theme) + '」</h3><span class="source-meta">' + esc(f.lifespan) + ' · ' + esc(f.era) + ' · ' + esc(f.region) + '</span></div>' +
        '<p class="source-fact"><b>史实小注：</b>' + esc(f.factNote) + '</p><ol class="source-list">';
      f.sources.forEach((s) => {
        html += '<li><span class="src-org">' + esc(s.org) + '</span>：' +
          '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' +
          '<span class="src-date">' + esc(s.date) + '</span>' +
          '<span class="src-url">' + esc(s.url) + '</span></li>';
      });
      html += '</ol></section>';
    });
    if (!focused) {
      html += '<p class="sources-focus-note sources-court-note">榕荫庭院 · 七位来客家训来源</p>';
      COURTYARD_VISITORS.forEach((v) => {
        html += '<section class="source-group source-group--visitor">' +
          '<div class="source-group-head"><span class="source-vol">榕荫庭院 · ' + esc(v.era) + '</span>' +
          '<h3>' + esc(v.name) + '「' + esc(v.theme) + '」</h3><span class="source-meta">' + esc(v.lifespan) + ' · ' + esc(v.era) + ' · ' + esc(v.region) + '</span></div>' +
          '<p class="source-fact"><b>对话依据：</b>' + esc(v.topics.map((t) => t.source).join('；')) + '</p><ol class="source-list">';
        v.sources.forEach((s) => {
          html += '<li><span class="src-org">' + esc(s.org) + '</span>：' +
            '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' +
            '<span class="src-date">' + esc(s.date) + '</span>' +
            '<span class="src-url">' + esc(s.url) + '</span></li>';
        });
        html += '</ol></section>';
      });
    }
    html += '<p class="sources-footnote">资料最后核对：2026年12月27日。网络资料可能更新或迁移，如遇链接失效，可按篇名检索原文。本游戏为公益性文化科普作品，非官方发布；人物画像为原创风格化插画，并非历史肖像。</p>';
    el.sourcesBody.innerHTML = html;
    el.sourcesBody.scrollTop = 0;
    const allBtn = el.sourcesBody.querySelector('[data-sources-all]');
    if (allBtn) allBtn.addEventListener('click', () => { renderSources(null); el.sourcesBody.scrollTop = 0; });
  }

  function openSources(focusId, from) {
    hideGuide();
    if (audio) audio.ensure();
    if (state.modal === 'sources') return;
    if (!state.modal) {
      pushFocus();
      state.underModal = null;
    } else {
      pushFocus();
      state.underModal = state.modal;
    }
    state.modal = 'sources';
    renderSources(focusId || null);
    el.sourcesModal.classList.remove('is-hidden');
    syncInput();
    el.sourcesClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeSources() {
    if (state.modal !== 'sources') return;
    el.sourcesModal.classList.add('is-hidden');
    const prev = state.underModal;
    state.underModal = null;
    state.modal = prev || null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  /* =========================================================
   *  玩法说明 / 完成证书
   * ========================================================= */
  function openHelp() {
    if (state.modal || state.drawer) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'help';
    el.helpModal.classList.remove('is-hidden');
    syncInput();
    el.helpClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }
  function closeHelp() {
    if (state.modal !== 'help') return;
    el.helpModal.classList.add('is-hidden');
    state.modal = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function drawCert() {
    const name = (el.certificateName.value || '').trim() || '清风同行者';
    PA.drawCertificate(el.certificateCanvas, name, state.certDate);
  }

  function openComplete() {
    if (state.modal || state.drawer) return;
    if (state.seals.size < ALL_COUNT) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'complete';
    state.pendingComplete = false;
    el.certificateName.value = state.holderName || '';
    drawCert();
    el.completeModal.classList.remove('is-hidden');
    syncInput();
    el.completeClose.focus({ preventScroll: true });
    if (audio) audio.celebrate();
    spawnPetals(54, true);
  }

  function closeComplete() {
    if (state.modal !== 'complete') return;
    el.completeModal.classList.add('is-hidden');
    state.modal = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function handleNameInput() {
    state.holderName = el.certificateName.value.trim().slice(0, 12);
    storeSet(STORE.name, state.holderName);
    clearTimeout(state.certTimer);
    state.certTimer = window.setTimeout(drawCert, 120);
  }

  function downloadCertificate() {
    drawCert();
    const name = (el.certificateName.value || '').trim() || '清风同行者';
    const filename = '八闽家风录_' + name + '_家风传承证书.png';
    if (el.certificateCanvas.toBlob) {
      el.certificateCanvas.toBlob((blob) => {
        if (!blob) { showToast('证书生成失败，请再试一次。'); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 3000);
        showToast('证书已生成，请在浏览器的下载中查看。');
      }, 'image/png');
    } else {
      showToast('当前浏览器不支持直接下载，请对证书截图保存。');
    }
  }

  /* =========================================================
   *  八闽家风图：换坊
   * ========================================================= */
  function renderRooms() {
    let html = '';
    const typeOrder = { courtyard: 0, studio: 1 };
    const orderOf = (area) => (typeOrder[area.type] === undefined ? 2 : typeOrder[area.type]);
    const displayAreas = AREAS.slice().sort((a, b) => orderOf(a) - orderOf(b));
    displayAreas.forEach((room) => {
      const figs = roomFigures(room.id);
      const got = figs.filter((f) => state.seals.has(f.id)).length;
      const cur = room.id === state.roomId;
      if (room.type === 'courtyard') {
        html += '<button class="room-tile room-tile--courtyard' + (cur ? ' is-current' : '') + '" data-room="' + room.id + '" type="button" style="--room-accent:' + esc(room.color) + '">' +
          '<span class="room-tile-seal" aria-hidden="true">' + esc(room.name.replace('庭院', '')) + '</span>' +
          '<span class="room-tile-body"><span class="room-tile-meta">' + esc(room.place) + ' · 六坊之外' + (cur ? '<span class="room-now">· 当前所在</span>' : '') + '</span>' +
          '<strong>' + esc(room.name) + '</strong><em>' + esc(room.title) + '</em>' +
          '<span class="room-tile-names">榕树下 · 随机来客 · 聊聊家风</span>' +
          '<p>' + esc(room.blurb) + '</p></span>' +
          '<span class="room-tile-count">已遇 ' + state.courtyardMet.size + ' / ' + COURTYARD_VISITORS.length + '<small>' + (cur ? '已在此院' : '移步 →') + '</small></span></button>';
      } else if (room.type === 'studio') {
        html += '<button class="room-tile room-tile--studio' + (cur ? ' is-current' : '') + '" data-room="' + room.id + '" type="button" style="--room-accent:' + esc(room.color) + '">' +
          '<span class="room-tile-seal" aria-hidden="true">' + esc(room.name.replace('斋', '')) + '</span>' +
          '<span class="room-tile-body"><span class="room-tile-meta">' + esc(room.place) + ' · 六坊之外' + (cur ? '<span class="room-now">· 当前所在</span>' : '') + '</span>' +
          '<strong>' + esc(room.name) + '</strong><em>' + esc(room.title) + '</em>' +
          '<span class="room-tile-names">抽一支家风签 · 写一幅书法 · 坐上太师椅当家</span>' +
          '<p>' + esc(room.blurb) + '</p></span>' +
          '<span class="room-tile-count">抽签挥毫<small>' + (cur ? '已在此斋' : '移步 →') + '</small></span></button>';
      } else {
        html += '<button class="room-tile' + (cur ? ' is-current' : '') + '" data-room="' + room.id + '" type="button" style="--room-accent:' + esc(room.color) + '">' +
          '<span class="room-tile-seal" aria-hidden="true">' + esc(room.name.replace('坊', '')) + '</span>' +
          '<span class="room-tile-body"><span class="room-tile-meta">' + esc(room.place) + (cur ? '<span class="room-now">· 当前所在</span>' : '') + '</span>' +
          '<strong>' + esc(room.name) + '</strong><em>' + esc(room.title) + '</em>' +
          '<span class="room-tile-names">' + figs.map((f) => esc(f.name)).join(' · ') + '</span>' +
          '<p>' + esc(room.blurb) + '</p></span>' +
          '<span class="room-tile-count">' + got + ' / ' + figs.length + ' 枚<small>' + (cur ? '已在此坊' : '移步 →') + '</small></span></button>';
      }
    });
    el.roomGrid.innerHTML = html;
    if (el.rosterOpenBtn) el.rosterOpenBtn.textContent = '八闽家风人物谱 · 九市 ' + ROSTER_TOTAL + ' 位 →';
  }

  function openRooms() {
    if (state.modal || state.drawer || state.view !== 'play' || !state.started) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'rooms';
    renderRooms();
    el.roomModal.classList.remove('is-hidden');
    syncInput();
    el.roomClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeRooms() {
    if (state.modal !== 'rooms') return;
    el.roomModal.classList.add('is-hidden');
    state.modal = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function switchRoom(roomId, opts) {
    const room = AREA_BY_ID[roomId];
    if (!room) return;
    if (roomId === state.roomId) { closeRooms(); return; }
    const throughPortal = !!(opts && opts.throughPortal && opts.portalEntry);
    el.roomModal.classList.add('is-hidden');
    state.modal = null;
    state.roomId = roomId;
    storeSet(STORE.room, roomId);
    state.nearId = null;
    stopCourtyardTimer();
    if (hall) {
      hall.setRoom(roomId);
      hall.refreshLocation();
      hall.cam.targetYaw = 0;
      hall.cam.targetPitch = 0.34;
      hall.cam.targetDist = hall.isMobileLayout ? 7.8 : 7.3;
      hall.cam.yaw = 0;
      hall.cam.pitch = 0.34;
      if (throughPortal) {
        const entry = portalEntryPoint(opts.portalEntry);
        hall.teleport(entry.x, entry.z, entry.facing);
        hall.cam.targetYaw = entry.camYaw;
        hall.cam.yaw = entry.camYaw;
      }
    }
    if (room.type === 'courtyard' && hall && hall.isMobileLayout) { hall.cam.targetDist = 8.9; hall.cam.dist = 8.9; }
    handleNearChange(null);
    buildMiniMap();
    updateHud();
    popFocus();
    syncInput();
    updateMapDots();
    updateMapPlayer();
    if (room.type === 'courtyard') {
      refreshCourtyardVisitors({ silent: true });
      startCourtyardTimer();
    }
    if (audio) audio.page();
    if (throughPortal) {
      if (room.type === 'courtyard') showToast('沿坊门步入【榕荫庭院】——三位来客正在庭中散步。');
      else if (room.type === 'studio') showToast('沿坊门步入【翰墨斋】——案上笔墨已备，阁中还有太师椅。');
      else showToast('沿坊门步入【' + room.name + '】——' + room.line + '。先贤画像就在眼前。');
    } else if (room.type === 'studio') {
      showToast('已移步【翰墨斋】——抽一支家风签，写一幅书法；绕到案后坐上太师椅，还可当一日家长。');
    } else if (room.type === 'courtyard') {
      showToast('已移步【榕荫庭院】——榕影摇风，今日有三位来客在庭中散步；走近聊聊家风吧。');
    } else {
      showToast('已移步【' + room.name + '】——' + room.line + '。先贤画像就在眼前。');
    }
  }

  function portalEntryPoint(portal) {
    const inset = 4.6;
    if (portal.wall === 'north') return { x: portal.localX, z: -9.5 + inset, facing: 0, camYaw: Math.PI };
    if (portal.wall === 'south') return { x: -portal.localX, z: 9.5 - inset, facing: Math.PI, camYaw: 0 };
    if (portal.wall === 'east') return { x: 9.5 - inset, z: portal.localX, facing: -Math.PI / 2, camYaw: Math.PI / 2 };
    return { x: -9.5 + inset, z: -portal.localX, facing: Math.PI / 2, camYaw: -Math.PI / 2 };
  }

  function walkThroughPortal(toId) {
    if (state.modal || state.drawer) return;
    const fromId = state.roomId;
    const entry = AREA_PORTALS.find((p) => p.from === toId && p.to === fromId);
    if (!entry) return;
    switchRoom(toId, { throughPortal: true, portalEntry: entry });
  }

  /* =========================================================
   *  家书
   * ========================================================= */
  function openLetter(figureId, from) {
    const f = FIG_BY_ID[figureId];
    if (!f || !f.letters || !f.letters.length || state.modal === 'letter') return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.underModal = state.modal || null;
    state.modal = 'letter';
    state.letterFigureId = figureId;
    state.letterIndex = 0;
    renderLetter();
    el.letterModal.classList.remove('is-hidden');
    syncInput();
    el.letterClose.focus({ preventScroll: true });
    if (audio) audio.openScroll();
  }

  function renderLetter() {
    const f = FIG_BY_ID[state.letterFigureId];
    if (!f || !f.letters || !f.letters.length) return;
    const list = f.letters;
    const i = Math.max(0, Math.min(state.letterIndex, list.length - 1));
    state.letterIndex = i;
    const L = list[i];
    el.letterModalTitle.textContent = f.name + ' · 家书';
    el.letterModalLede.textContent = list.length > 1
      ? '这里收着' + f.name + '的 ' + list.length + ' 封（或节录）家书，见字如面。引文与出处均列在信末。'
      : '这里收着' + f.name + '的一封家书（节录），见字如面。引文与出处均列在信末。';
    const sources = (L.sources || []).map((s) =>
      '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.org) + ' · ' + esc(s.title) + '</a>'
    ).join('　');
    el.letterBody.innerHTML = '<article class="letter-sheet">' +
      '<div class="letter-sheet-head"><div><h3>' + esc(L.title) + '</h3>' +
      '<p class="letter-sheet-sub">' + esc(L.subtitle || '') + '</p></div>' +
      '<div class="letter-sheet-meta">' + esc(L.to || '') + '<br>' + esc(L.date || '') + '<br>' + esc(L.place || '') + '</div></div>' +
      (L.intro ? '<p class="letter-intro">' + esc(L.intro) + '</p>' : '') +
      (L.excerpts || []).map((e) =>
        '<div class="letter-excerpt"><span class="letter-excerpt-label">' + esc(e.label || '节选') + '</span><p>' + esc(e.text) + '</p></div>'
      ).join('') +
      (L.note ? '<p class="letter-note">' + esc(L.note) + '</p>' : '') +
      (sources ? '<p class="letter-source-line">原文据：' + sources + '</p>' : '') +
      '</article>';
    el.letterBody.scrollTop = 0;
    el.letterPrev.disabled = i === 0;
    el.letterNext.disabled = i === list.length - 1;
    el.letterCount.textContent = list.length > 1 ? '第 ' + (i + 1) + ' / ' + list.length + ' 封' : '共 1 封';
    el.letterNext.innerHTML = i < list.length - 1 ? '下一封 <i aria-hidden="true">→</i>' : '已是末封';
  }

  function moveLetter(delta) {
    const f = FIG_BY_ID[state.letterFigureId];
    if (!f || !f.letters) return;
    const next = state.letterIndex + delta;
    if (next < 0 || next >= f.letters.length) return;
    state.letterIndex = next;
    if (audio) audio.page();
    renderLetter();
  }

  function closeLetter() {
    if (state.modal !== 'letter') return;
    el.letterModal.classList.add('is-hidden');
    const prev = state.underModal;
    state.underModal = null;
    state.modal = prev || null;
    state.letterFigureId = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  /* =========================================================
   *  与先贤合影
   * ========================================================= */
  async function openSelfie(figureId) {
    const f = FIG_BY_ID[figureId];
    if (!f || !hall || state.modal || state.drawer) return;
    hideGuide();
    if (audio) audio.ensure();
    let data = null;
    try { data = hall.captureSelfie(figureId); } catch (err) { console.warn('自拍渲染失败：', err); }
    if (!data) { showToast('镜头没有准备好，请靠近画像再试一次。'); return; }
    pushFocus();
    state.selfieFigureId = figureId;
    state.modal = 'selfie';
    syncInput();
    try {
      const room = figRoom(f);
      await PA.composeSelfie(el.selfieCanvas, data, f, state.certDate, room.name, room.place);
      state.lastSelfie = { figureId: figureId, dataUrl: el.selfieCanvas.toDataURL('image/jpeg', 0.92) };
      el.selfieTitle.textContent = '与' + f.name + '同框';
      el.selfieLede.textContent = '把这张相片留作巡堂纪念。画像为原创风格化插画，合影由你的浏览器现场合成。';
      el.selfieModal.classList.remove('is-hidden');
      el.selfieClose.focus({ preventScroll: true });
      if (audio) audio.page();
    } catch (err) {
      console.warn('合影合成失败：', err);
      state.modal = null;
      state.selfieFigureId = null;
      popFocus();
      syncInput();
      showToast('合影合成失败，请再试一次。');
    }
  }

  function closeSelfie() {
    if (state.modal !== 'selfie') return;
    el.selfieModal.classList.add('is-hidden');
    state.modal = null;
    state.selfieFigureId = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function downloadSelfie() {
    const f = FIG_BY_ID[state.selfieFigureId];
    if (!f) return;
    if (el.selfieCanvas.toBlob) {
      el.selfieCanvas.toBlob((blob) => {
        if (!blob) { showToast('合影生成失败，请再试一次。'); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '八闽家风录_与' + f.name + '合影.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 3000);
        showToast('合影已保存，请在浏览器的下载中查看。');
      }, 'image/png');
    } else {
      showToast('当前浏览器不支持直接下载，请对合影截图保存。');
    }
  }

  /* =========================================================
   *  翰墨斋 · 家风签筒与书法分享
   * ========================================================= */
  function saveDrawSeen() {
    storeSet(STORE.drawSeen, JSON.stringify(Array.from(state.drawSeen)));
  }

  function updateDrawSeenText() {
    if (!el.drawSeenText) return;
    const n = state.drawSeen.size;
    el.drawSeenText.textContent = n === 0
      ? '签筒里藏着 ' + CALLI_QUOTES.length + ' 支家风签，等你来抽。'
      : '签筒里藏着 ' + CALLI_QUOTES.length + ' 支家风签 · 已抽过 ' + n + ' 支。';
  }

  function resetDrawStage() {
    const d = state.draw;
    clearTimeout(d.timer);
    d.timer = 0;
    d.stage = 'idle';
    d.quote = null;
    if (el.tubeArt) el.tubeArt.classList.remove('is-shaking');
    if (el.drawIdle) el.drawIdle.classList.remove('is-hidden');
    if (el.drawReveal) el.drawReveal.classList.add('is-hidden');
    if (el.drawArt) el.drawArt.classList.add('is-hidden');
    if (el.drawBtn) el.drawBtn.disabled = false;
    if (el.drawTitle) el.drawTitle.textContent = '抽一支家风签，写一幅家风。';
    updateDrawSeenText();
  }

  function openDrawModal() {
    if (state.modal || state.drawer || state.view !== 'play' || !state.started) return;
    if (state.stationId !== 'studio-tube' || !hall) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'draw';
    resetDrawStage();
    el.drawModal.classList.remove('is-hidden');
    syncInput();
    el.drawClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeDraw() {
    if (state.modal !== 'draw') return;
    clearTimeout(state.draw.timer);
    el.drawModal.classList.add('is-hidden');
    state.modal = null;
    resetDrawStage();
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function pickDrawQuote() {
    if (!CALLI_QUOTES.length) return null;
    let pool = CALLI_QUOTES.filter((q) => !state.drawSeen.has(q.id));
    if (!pool.length) {
      state.drawSeen.clear();
      pool = CALLI_QUOTES.slice();
    }
    if (pool.length > 1 && state.lastQuoteId) {
      const fresh = pool.filter((q) => q.id !== state.lastQuoteId);
      if (fresh.length) pool = fresh;
    }
    const q = pool[Math.floor(Math.random() * pool.length)];
    state.drawSeen.add(q.id);
    state.lastQuoteId = q.id;
    saveDrawSeen();
    return q;
  }

  function startDraw() {
    const d = state.draw;
    if (!d || d.stage === 'shaking') return;
    clearTimeout(d.timer);
    d.stage = 'shaking';
    d.quote = null;
    el.drawIdle.classList.remove('is-hidden');
    el.drawReveal.classList.add('is-hidden');
    el.drawArt.classList.add('is-hidden');
    el.tubeArt.classList.remove('is-shaking');
    void el.tubeArt.offsetWidth;
    el.tubeArt.classList.add('is-shaking');
    el.drawBtn.disabled = true;
    if (audio) { audio.ensure(); audio.ui(); }
    d.timer = window.setTimeout(() => {
      if (state.modal !== 'draw' || d.stage !== 'shaking') return;
      el.tubeArt.classList.remove('is-shaking');
      const q = pickDrawQuote();
      if (!q) return;
      d.quote = q;
      d.stage = 'drawn';
      renderDrawReveal();
      if (audio) audio.correct();
      el.composeBtn.focus({ preventScroll: true });
    }, 780);
  }

  function beginDrawFromScratch() {
    const d = state.draw;
    clearTimeout(d.timer);
    d.stage = 'idle';
    d.quote = null;
    el.drawReveal.classList.add('is-hidden');
    el.drawArt.classList.add('is-hidden');
    el.drawIdle.classList.remove('is-hidden');
    el.drawBtn.disabled = false;
    el.tubeArt.classList.remove('is-shaking');
    el.drawTitle.textContent = '抽一支家风签，写一幅家风。';
    updateDrawSeenText();
    startDraw();
  }

  function renderDrawReveal() {
    const q = state.draw.quote;
    if (!q) return;
    el.drawIdle.classList.add('is-hidden');
    el.drawReveal.classList.remove('is-hidden');
    el.drawArt.classList.add('is-hidden');
    el.drawTitle.textContent = '第 ' + q.signNo + ' 签已落在你手中';
    el.drawSignNo.textContent = '第 ' + q.signNo + ' 签';
    el.drawQuoteText.textContent = q.text;
    el.drawQuoteBy.textContent = '—— ' + q.author + (q.source ? '　' + q.source : '');
    el.drawQuoteNote.textContent = q.note || '原文从公开史料中摘出；点开出处，可以回到原卷读完整的故事。';
    el.drawSourceLink.href = q.url || '#';
    el.drawSourceLink.textContent = '回看原文出处 →';
    updateDrawSeenText();
  }

  function updateArtworkUI() {
    el.drawModal.querySelectorAll('[data-style]').forEach((b) => {
      const on = b.getAttribute('data-style') === state.draw.style;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el.drawModal.querySelectorAll('[data-font]').forEach((b) => {
      const on = b.getAttribute('data-font') === state.draw.font;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function renderArtwork() {
    const q = state.draw.quote;
    if (!q) return;
    PA.renderCalligraphy(el.calligraphyCanvas, q, { style: state.draw.style, font: state.draw.font }, state.certDate);
    el.artCaption.textContent = '第 ' + q.signNo + ' 签 · ' + q.author + (q.source ? '　' + q.source : '');
    el.calligraphyCanvas.setAttribute('aria-label', '家风书法作品：' + q.text + '。作者：' + q.author);
    updateArtworkUI();
  }

  function composeCalligraphy() {
    if (!state.draw.quote) return;
    state.draw.stage = 'art';
    el.drawIdle.classList.add('is-hidden');
    el.drawReveal.classList.add('is-hidden');
    el.drawArt.classList.remove('is-hidden');
    el.drawTitle.textContent = '你的家风书法';
    renderArtwork();
    if (audio) audio.page();
    el.saveArtBtn.focus({ preventScroll: true });
  }

  function artworkFilename(q) {
    return '八闽家风录_家风签' + q.signNo + '_' + q.author + '.png';
  }

  function artShareText(q) {
    return '我在《八闽家风录》的翰墨斋抽到第 ' + q.signNo + ' 支家风签：\n“' + q.text + '”\n—— ' + q.author + (q.source ? ' · ' + q.source : '') + '\n抽一支家风签，写一幅自己的家风书法。';
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve) => {
      if (!canvas.toBlob) { resolve(null); return; }
      canvas.toBlob(resolve, 'image/png');
    });
  }

  function downloadArtwork() {
    const q = state.draw.quote;
    if (!q) return;
    el.calligraphyCanvas.toBlob((blob) => {
      if (!blob) { showToast('书法图片生成失败，请再试一次。'); return; }
      triggerBlobDownload(blob, artworkFilename(q));
      showToast('书法作品已保存，请在浏览器下载中查看。');
    }, 'image/png');
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* 使用下面的降级方式 */ }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.focus();
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  async function copyArtCaption() {
    const q = state.draw.quote;
    if (!q) return;
    const ok = await copyText(artShareText(q));
    showToast(ok ? '题跋与签文已复制，可以直接粘贴分享。' : '当前浏览器不允许自动复制，请手动选取签文。');
  }

  async function shareArtwork() {
    const q = state.draw.quote;
    if (!q) return;
    const blob = await canvasToPngBlob(el.calligraphyCanvas);
    if (!blob) { showToast('当前浏览器不支持生成分享图片，请使用“保存图片”。'); return; }
    const text = artShareText(q);
    try {
      const file = new File([blob], artworkFilename(q), { type: 'image/png' });
      const touchDevice = window.matchMedia('(pointer: coarse)').matches;
      if (touchDevice && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '八闽家风录 · 家风签', text: text });
        showToast('已打开系统分享面板。');
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    triggerBlobDownload(blob, artworkFilename(q));
    const copied = await copyText(text);
    showToast(copied ? '已保存图片，并复制了分享文案。' : '已保存图片，可在浏览器下载中查看。');
  }

  /* =========================================================
   *  太师椅 · 当家五十年
   * ========================================================= */
  const FAMILY_OPTION_MARKS = ['甲', '乙', '丙'];

  function saveFamilySeen() {
    storeSet(STORE.familyEndings, JSON.stringify(Array.from(state.familySeen)));
  }

  function resetFamilyRun() {
    if (!FAMSIM) return;
    state.family = {
      stage: 'intro',
      era: state.avatar && state.avatar.era === 'modern' ? 'modern' : 'ancient',
      span: familySpanPreference || '50',
      backgroundId: null, round: 0, stats: Object.assign({}, FAMSIM.startStats),
      chosen: [], flags: {}, endingId: null, lastDeltas: null,
      sideQueue: [], sideCursor: 0, sideAt: FAMILY_SIDE_POSITIONS.slice()
    };
  }

  function updateFamilyIntroSeen() {
    if (!el.familySeen || !FAMSIM) return;
    const n = state.familySeen.size;
    const names = FAMILY_ENDINGS.filter((e) => state.familySeen.has(e.id)).map((e) => e.title);
    el.familySeen.textContent = n === 0
      ? '太师椅上，还没有留下你的抉择。'
      : '已见结局 ' + n + ' / ' + FAMILY_ENDINGS.length + '：' + names.join('、');
  }

  function scrollFamilyTop() {
    const card = el.familyModal && el.familyModal.querySelector('.family-card');
    if (card) card.scrollTop = 0;
  }

  function openFamilySim() {
    if (!FAMSIM || state.modal || state.drawer || state.view !== 'play' || !state.started) return;
    if (state.stationId !== 'studio-chair' || !hall) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'family';
    resetFamilyRun();
    el.familyIntro.classList.remove('is-hidden');
    el.familyBackground.classList.add('is-hidden');
    el.familyPlay.classList.add('is-hidden');
    el.familyEnding.classList.add('is-hidden');
    el.familyStats.classList.add('is-hidden');
    el.familyTitle.textContent = FAMSIM.title;
    el.familyLede.textContent = FAMSIM.lede;
    el.familyIntroCopy.textContent = FAMSIM.intro;
    el.familyNote.textContent = FAMSIM.note;
    updateFamilyIntroSeen();
    el.familyModal.classList.remove('is-hidden');
    syncInput();
    scrollFamilyTop();
    el.familyStartBtn.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeFamilySim() {
    if (state.modal !== 'family') return;
    el.familyModal.classList.add('is-hidden');
    state.modal = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function renderFamilyBackgrounds() {
    if (!FAMSIM || !el.familyBackgroundCards) return;
    const era = state.family && state.family.era === 'modern' ? 'modern' : 'ancient';
    el.familyEraSwitch.querySelectorAll('[data-family-era]').forEach((b) => {
      const on = b.getAttribute('data-family-era') === era;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    el.familyBackgroundCards.innerHTML = familyBackgroundsFor(era).map((bg) => {
      const lines = bg.chapterIds.slice(2, 5).map((id) => FAMILY_CHAPTER_BY_ID[id]).filter(Boolean).map((c) => c.kicker).join(' · ');
      const stats = '<span>专属支线：' + esc(lines) + '</span>';
      return '<button type="button" class="family-bg-card" data-bg="' + bg.id + '" style="--bg-accent:' + esc(bg.color) + '">' +
        '<span class="family-bg-seal" aria-hidden="true">' + esc(bg.seal) + '</span>' +
        '<span class="family-bg-copy"><small>' + esc(bg.kicker) + '</small><strong>' + esc(bg.name) + '</strong>' +
        '<span class="family-bg-blurb">' + esc(bg.blurb) + '</span>' +
        '<span class="family-bg-stats">' + stats + '</span></span>' +
        '<span class="family-bg-go">选这一家 <i aria-hidden="true">→</i></span></button>';
    }).join('');
  }

  function showFamilyBackgrounds() {
    if (!FAMSIM || state.modal !== 'family') return;
    const previousEra = state.family && (state.family.era === 'modern' ? 'modern' : 'ancient');
    const fallbackEra = state.avatar && state.avatar.era === 'modern' ? 'modern' : 'ancient';
    const previousSpan = state.family && state.family.span ? state.family.span : familySpanPreference;
    state.family = {
      stage: 'background', era: previousEra || fallbackEra, span: previousSpan, backgroundId: null, round: 0,
      stats: Object.assign({}, FAMSIM.startStats),
      chosen: [], flags: {}, endingId: null, lastDeltas: null,
      sideQueue: [], sideCursor: 0, sideAt: FAMILY_SIDE_POSITIONS.slice()
    };
    el.familyIntro.classList.add('is-hidden');
    el.familyBackground.classList.remove('is-hidden');
    el.familyPlay.classList.add('is-hidden');
    el.familyEnding.classList.add('is-hidden');
    el.familyStats.classList.add('is-hidden');
    el.familyTitle.textContent = FAMSIM.title;
    el.familyLede.textContent = FAMSIM.lede;
    renderFamilyBackgrounds();
    scrollFamilyTop();
    const first = el.familyBackgroundCards.querySelector('button');
    if (first) first.focus({ preventScroll: true });
    if (audio) audio.page();
  }

  function backToFamilyIntro() {
    if (!FAMSIM || state.modal !== 'family') return;
    resetFamilyRun();
    el.familyBackground.classList.add('is-hidden');
    el.familyIntro.classList.remove('is-hidden');
    el.familyPlay.classList.add('is-hidden');
    el.familyEnding.classList.add('is-hidden');
    el.familyStats.classList.add('is-hidden');
    el.familyTitle.textContent = FAMSIM.title;
    el.familyLede.textContent = FAMSIM.lede;
    updateFamilyIntroSeen();
    scrollFamilyTop();
    el.familyStartBtn.focus({ preventScroll: true });
  }

  function startFamilySim(backgroundId, eraArg) {
    if (!FAMSIM || state.modal !== 'family') return;
    let era = eraArg === 'modern' || eraArg === 'ancient'
      ? eraArg : (state.family && state.family.era === 'modern' ? 'modern' : 'ancient');
    let bg = FAMILY_BG_BY_ID[backgroundId];
    if (bg) era = familyBackgroundEra(bg);
    if (!bg) {
      const pool = familyBackgroundsFor(era);
      bg = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!bg) return;
    familySpanPreference = String((state.family && state.family.span) || familySpanPreference || '50');
    state.family = {
      stage: 'play', era: era, span: familySpanPreference, backgroundId: bg.id, round: 0,
      stats: Object.assign({}, bg.startStats), chosen: [], flags: {}, endingId: null, lastDeltas: null,
      sideQueue: buildFamilySideQueue(), sideCursor: 0, sideAt: FAMILY_SIDE_POSITIONS.slice()
    };
    el.familyIntro.classList.add('is-hidden');
    el.familyBackground.classList.add('is-hidden');
    el.familyPlay.classList.remove('is-hidden');
    el.familyEnding.classList.add('is-hidden');
    el.familyStats.classList.remove('is-hidden');
    const spanCfg = familySpanConfig(state.family.span);
    el.familyTitle.textContent = bg.name + ' · 当家' + spanCfg.label;
    el.familyLede.textContent = (era === 'modern' ? '现代' : '古代') + ' · ' + bg.kicker + ' · ' + bg.blurb + ' · ' + spanCfg.stepLabel;
    renderFamilyRound();
    if (audio) audio.page();
  }

  function renderFamilyStats(deltas) {
    if (!FAMSIM || !state.family) return;
    el.familyStats.innerHTML = FAMSIM.stats.map((s) => {
      const v = state.family.stats[s.key];
      const d = deltas ? (deltas[s.key] || 0) : null;
      const deltaHtml = d === null || d === 0 ? '' :
        '<span class="fstat-delta ' + (d > 0 ? 'is-up' : 'is-down') + '">' + (d > 0 ? '+' : '') + d + '</span>';
      return '<div class="fstat fstat--' + s.key + '"><div class="fstat-top"><span class="fstat-label">' + esc(s.label) +
        '</span><span class="fstat-val">' + v + '</span></div><div class="fstat-bar"><i style="width:' + v + '%"></i></div>' +
        '<span class="fstat-note">' + esc(s.note) + '</span>' + deltaHtml + '</div>';
    }).join('');
  }

  function familyChapters() {
    if (!FAMSIM) return [];
    const f = state.family;
    const bg = f && FAMILY_BG_BY_ID[f.backgroundId];
    if (!bg) return FAMSIM.chapters || [];
    return bg.chapterIds.map((id) => FAMILY_CHAPTER_BY_ID[id]).filter(Boolean);
  }

  function familyBackgroundsFor(era) {
    return era === 'modern' ? FAMILY_MODERN_BACKGROUNDS : FAMILY_BACKGROUNDS;
  }

  function familyBackgroundEra(bg) {
    return bg && (bg.era === 'modern' || FAMILY_MODERN_BACKGROUNDS.indexOf(bg) >= 0) ? 'modern' : 'ancient';
  }

  function familySpanConfig(span) {
    const spans = FAMSIM && FAMSIM.spans ? FAMSIM.spans : null;
    const id = String(span || familySpanPreference || '50');
    if (spans && spans[id]) return spans[id];
    if (spans && spans['50']) return spans['50'];
    return { id: '50', label: '五十年', stepLabel: '五年一策', afterLabel: '五十年后', years: [1, 6, 11, 16, 21, 26, 31, 36, 41, 46], endOffset: 50 };
  }

  function familyCurrentYear() {
    const f = state.family;
    const cfg = familySpanConfig(f && f.span);
    const i = Math.max(0, Math.min(cfg.years.length - 1, (f && f.round) || 0));
    return cfg.years[i];
  }

  function familyYearText() {
    return '第 ' + familyCurrentYear() + ' 年';
  }


  function familyParentWord() {
    const era = state.family && state.family.era === 'modern' ? 'modern' : 'ancient';
    const girl = state.avatar && state.avatar.gender === 'girl';
    if (era === 'modern') return girl ? '妈妈' : '爸爸';
    return girl ? '母亲' : '父亲';
  }

  function familyGenderText(text) {
    if (!text) return text;
    const f = state.family;
    const bg = f && FAMILY_BG_BY_ID[f.backgroundId];
    return String(text).replace(/父亲/g, familyParentWord()).replace(/\{child\}/g, (bg && bg.childName) || '孩子');
  }

  function buildFamilySideQueue() {
    if (!FAMILY_SIDE_EVENTS.length) return [];
    return shuffleList(FAMILY_SIDE_EVENTS.map((e) => e.id)).slice(0, Math.min(5, FAMILY_SIDE_EVENTS.length));
  }

  function familyFigureSvg(x, scale, o) {
    const age = o.age || (o.child ? 8 : 32);
    const baseHair = o.hair || '#241a16';
    let hair = baseHair;
    if (!o.child) {
      if (age >= 72) hair = '#e9e4d8';
      else if (age >= 55) hair = '#b9b2a6';
      else if (age >= 42) hair = '#817a73';
      else if (age >= 37) hair = '#5c5751';
      else if (age >= 35) hair = '#403933';
    }
    const browColor = age >= 60 ? '#c8c1b2' : '#2b1c17';
    const skin = o.skin || '#f1c39d';
    const robe = o.robe || '#756b58';
    const robeDark = o.robeDark || '#544031';
    const trim = o.trim || '#efdcb9';
    const accent = o.accent || '#d5ae70';
    let top = '';
    if (o.child) {
      if (o.age <= 7 && o.gender === 'girl') {
        top = '<circle cx="-17" cy="-121" r="8.5" fill="' + hair + '"/><circle cx="17" cy="-121" r="8.5" fill="' + hair + '"/>';
      } else if (o.age <= 9) {
        top = '<circle cx="0" cy="-122" r="8.5" fill="' + hair + '"/>';
      } else if (o.hairLong) {
        top = '<circle cx="0" cy="-127" r="11.5" fill="' + hair + '"/><path d="M-10 -119 Q0 -112 10 -119" fill="none" stroke="' + accent + '" stroke-width="4"/>';
      }
    } else if (o.hairLong) {
      top = '<circle cx="0" cy="-126" r="12.5" fill="' + hair + '"/><path d="M-10 -119 Q0 -112 10 -119" fill="none" stroke="' + (o.female ? '#b83b2e' : accent) + '" stroke-width="4"/>';
      if (o.female) top += '<path d="M-14 -114 L-18 -92 M14 -114 L18 -92" stroke="#b83b2e" stroke-width="4.2" stroke-linecap="round"/>';
    }
    const mouth = o.mood === 'sad'
      ? '<path d="M-8 -78 Q0 -84 8 -78" fill="none" stroke="#774032" stroke-width="2.2" stroke-linecap="round"/>'
      : (o.mood === 'worried'
        ? '<path d="M-7 -80 H7" fill="none" stroke="#774032" stroke-width="2.2" stroke-linecap="round"/>'
        : '<path d="M-8 -81 Q0 -75 8 -81" fill="none" stroke="#774032" stroke-width="2.2" stroke-linecap="round"/>');
    const glasses = o.glasses
      ? '<circle cx="-10.5" cy="-95" r="11" fill="none" stroke="#3a2518" stroke-width="2.3"/><circle cx="10.5" cy="-95" r="11" fill="none" stroke="#3a2518" stroke-width="2.3"/><path d="M-22 -95 Q0 -100 22 -95" fill="none" stroke="#3a2518" stroke-width="2.2"/>'
      : '';
    const book = o.book
      ? '<rect x="25" y="-48" width="17" height="23" rx="2" fill="#f4e5c8" stroke="#85613e" stroke-width="1.5"/><path d="M29 -42 H39 M29 -37 H39" stroke="#b18f63" stroke-width="1.2"/>'
      : '';
    const patch = o.patch
      ? '<rect x="-19" y="-34" width="11" height="10" fill="#d6bf98" stroke="#a48658" stroke-width="0.8" transform="rotate(-8 -19 -34)"/>'
      : '';
    const coin = o.coin ? '<circle cx="0" cy="-24" r="3.7" fill="#d8b061"/>' : '';
    const outfit = o.modern
      ? '<path d="M0 -47 L0 -3" fill="none" stroke="' + accent + '" stroke-width="1.5" opacity=".75"/>' +
        '<circle cx="0" cy="-33" r="2" fill="' + accent + '"/><circle cx="0" cy="-20" r="2" fill="' + accent + '"/>'
      : '<path d="M-31 -24 Q0 -17 31 -24" fill="none" stroke="' + accent + '" stroke-width="6"/>';
    const ageMarks = (!o.child && age >= 35)
      ? '<path d="M-27 -97 l-4 -2 M-27 -94 l-4 2 M27 -97 l4 -2 M27 -94 l4 2" fill="none" stroke="#7d5a40" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>' +
        '<path d="M-12 -113 Q0 -110 12 -113" fill="none" stroke="#8b6548" stroke-width="1" opacity=".32"/>' +
        (age >= 55 ? '<path d="M-21 -82 q3 2 6 0 M21 -82 q-3 2 -6 0 M-15 -78 q3 2 6 0 M15 -78 q-3 2 -6 0" fill="none" stroke="#8b6548" stroke-width="1" stroke-linecap="round" opacity=".5"/>' : '')
      : '';
    const cane = (!o.child && age >= 65)
      ? '<path d="M38 -32 Q46 -39 43 -65" fill="none" stroke="#6e4f36" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M43 -65 q-7 -4 -11 1" fill="none" stroke="#6e4f36" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M42 -32 L46 1" fill="none" stroke="#6e4f36" stroke-width="3.2" stroke-linecap="round"/>'
      : '';
    return '<g transform="translate(' + x + ' 228) scale(' + scale + ')">' +
      '<ellipse cx="0" cy="1" rx="44" ry="5.5" fill="rgba(45,27,14,.16)"/>' +
      '<path d="M-31 0 C-35 -25 -28 -44 -20 -55 L20 -55 C28 -44 35 -25 31 0 Z" fill="' + robe + '"/>' +
      '<path d="M-4 -55 L0 -36 L4 -55 L1 -57 L0 -48 L-1 -57 Z" fill="' + trim + '"/>' +
      '<path d="M-25 -47 Q-40 -37 -38 -13" fill="none" stroke="' + robeDark + '" stroke-width="13" stroke-linecap="round"/>' +
      '<path d="M25 -47 Q40 -37 38 -13" fill="none" stroke="' + robeDark + '" stroke-width="13" stroke-linecap="round"/>' +
      '<circle cx="-38" cy="-11" r="6" fill="' + skin + '"/><circle cx="38" cy="-11" r="6" fill="' + skin + '"/>' +
      outfit +
      '<rect x="-7" y="-71" width="14" height="18" rx="5" fill="' + skin + '"/>' +
      '<ellipse cx="0" cy="-96" rx="31" ry="31" fill="' + hair + '"/>' +
      '<circle cx="0" cy="-94" r="27" fill="' + skin + '"/>' +
      '<path d="M-26 -100 Q-22 -122 0 -123 Q22 -122 26 -100 Q15 -111 0 -110 Q-15 -111 -26 -100 Z" fill="' + hair + '"/>' +
      '<path d="M-27 -103 Q-31 -86 -26 -74" fill="none" stroke="' + hair + '" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M27 -103 Q31 -86 26 -74" fill="none" stroke="' + hair + '" stroke-width="7" stroke-linecap="round"/>' +
      top +
      '<circle cx="-10" cy="-95" r="2.8" fill="#221713"/><circle cx="10" cy="-95" r="2.8" fill="#221713"/>' +
      '<path d="M-16 -104 Q-10 -108 -4 -104 M4 -104 Q10 -108 16 -104" fill="none" stroke="' + browColor + '" stroke-width="1.8" stroke-linecap="round"/>' +
      '<ellipse cx="-18" cy="-86" rx="6" ry="3.3" fill="#e7a18c" opacity=".45"/><ellipse cx="18" cy="-86" rx="6" ry="3.3" fill="#e7a18c" opacity=".45"/>' +
      mouth + glasses + patch + coin + book + cane + ageMarks +
      '</g>';
  }

  function familyPortraitOutfit(era, av, isPlayer, spouseFemale) {
    const list = avatarOutfitsFor(era);
    if (!list.length) return { robe: '#756b58', robeDark: '#544031', trim: '#efdcb9', accent: '#d5ae70', id: '' };
    if (isPlayer && av.era === era) {
      return list.find((o) => o.id === av.outfit) || list[0];
    }
    const preferred = era === 'modern'
      ? (spouseFemale ? ['coral', 'cream', 'navy', 'olive'] : ['navy', 'olive', 'cream', 'coral'])
      : (spouseFemale ? ['cinnabar', 'moon', 'bamboo', 'ink'] : ['moon', 'ink', 'bamboo', 'cinnabar']);
    for (let i = 0; i < preferred.length; i++) {
      const hit = list.find((o) => o.id === preferred[i]);
      if (hit) return hit;
    }
    return list[0];
  }

  function renderFamilyPortrait(container, asEnding) {
    if (!container || !FAMSIM || !state.family) return;
    const f = state.family;
    const bg = FAMILY_BG_BY_ID[f.backgroundId] || familyBackgroundsFor(f.era)[0] || FAMILY_BACKGROUNDS[0];
    if (!bg) return;
    const stats = f.stats || FAMSIM.startStats;
    const spanCfg = familySpanConfig(f.span);
    const elapsed = asEnding ? spanCfg.endOffset : familyCurrentYear() - 1;
    const age = 6 + elapsed;
    const playerAge = 31 + elapsed;
    const spouseAge = 32 + elapsed;
    const childAdult = age >= 18;
    const childScale = childAdult ? 0.86 : 0.52 + (age - 6) * 0.052;
    const av = state.avatar || AVATAR_DEFAULT;
    const girl = av.gender === 'girl';
    const storyEra = f.era === 'modern' ? 'modern' : 'ancient';
    const modern = storyEra === 'modern';
    const playerStyle = familyPortraitOutfit(storyEra, av, true, false);
    const spouseStyle = familyPortraitOutfit(storyEra, av, false, !girl);
    const childRobe = stats.learning >= 64 ? '#456b63'
      : (stats.wealth >= 64 ? '#926238'
        : (stats.harmony >= 64 ? '#9f3d32'
          : (stats.integrity >= 64 ? '#5e647b' : '#756b58')));
    const childDark = stats.learning >= 64 ? '#2d4c46'
      : (stats.wealth >= 64 ? '#654226'
        : (stats.harmony >= 64 ? '#702820'
          : (stats.integrity >= 64 ? '#3e4258' : '#544736')));
    const mood = stats.harmony < 46 ? 'sad' : (stats.integrity < 46 ? 'worried' : 'happy');
    const inSide = !asEnding && (f.stage === 'side' || f.stage === 'sideOutcome');
    const yearLabel = asEnding ? spanCfg.afterLabel : familyYearText() + (inSide ? ' · 支线' : '');
    const caption = bg.name + ' · ' + yearLabel + ' · 你 ' + playerAge + ' 岁 · 孩子 ' + age + ' 岁';
    const parent = familyFigureSvg(184, 0.95, {
      robe: playerStyle.robe, robeDark: playerStyle.robeDark, trim: playerStyle.trim, accent: playerStyle.accent,
      hairLong: av.hair === 'long', female: girl, glasses: modern && av.glasses, mood: 'happy',
      age: playerAge, modern: modern
    });
    const child = familyFigureSvg(450, childScale, {
      robe: childRobe, robeDark: childDark, child: !childAdult, gender: bg.childGender,
      female: childAdult && bg.childGender === 'girl', age,
      hairLong: childAdult ? bg.childGender === 'girl' : age >= 9,
      hairLongEligible: age >= 9, mood, book: stats.learning >= 64, patch: stats.wealth < 40,
      coin: stats.wealth >= 64, modern: modern, trim: modern ? '#f1e4cd' : '#efdcb9',
      accent: modern ? '#c7aa6f' : '#d5ae70'
    });
    const spouse = familyFigureSvg(716, 0.95, {
      robe: spouseStyle.robe, robeDark: spouseStyle.robeDark, trim: spouseStyle.trim, accent: spouseStyle.accent,
      hairLong: !girl, female: !girl, mood: 'happy', age: spouseAge, modern: modern
    });
    container.innerHTML = '<svg viewBox="0 0 900 284" role="img" aria-label="' + esc(caption) + '">' +
      '<rect x="2" y="2" width="896" height="280" rx="16" fill="#efe1c7"/>' +
      '<rect x="2" y="2" width="896" height="280" rx="16" fill="none" stroke="rgba(106,75,45,.26)" stroke-width="2"/>' +
      '<circle cx="790" cy="50" r="22" fill="rgba(204,165,99,.25)"/>' +
      '<path d="M0 229 Q150 201 295 229 T600 229 T900 229 L900 282 L0 282 Z" fill="#d7c4a1"/>' +
      '<path d="M40 109 Q88 91 136 109 M760 106 Q800 91 840 106" fill="none" stroke="rgba(131,97,57,.2)" stroke-width="3" stroke-linecap="round"/>' +
      '<text x="26" y="36" fill="#71563d" font-family="Kaiti SC,STKaiti,KaiTi,serif" font-size="20" letter-spacing="2">' + esc(caption) + '</text>' +
      parent + child + spouse +
      '<text x="184" y="265" text-anchor="middle" fill="#5c402a" font-family="Kaiti SC,STKaiti,KaiTi,serif" font-size="18">你 · ' + playerAge + ' 岁</text>' +
      '<text x="450" y="265" text-anchor="middle" fill="#5c402a" font-family="Kaiti SC,STKaiti,KaiTi,serif" font-size="20">' + esc(bg.childName) + ' · ' + age + ' 岁</text>' +
      '<text x="716" y="265" text-anchor="middle" fill="#5c402a" font-family="Kaiti SC,STKaiti,KaiTi,serif" font-size="18">伴侣 · ' + spouseAge + ' 岁</text>' +
      '</svg>';
  }

  function renderFamilyRound() {
    if (!FAMSIM || !state.family) return;
    const f = state.family;
    const list = familyChapters();
    const ch = list[f.round];
    if (!ch) return;
    f.stage = 'play';
    el.familyProgress.textContent = familyYearText() + ' · ' + ch.kicker + ' · ' + (f.round + 1) + ' / ' + list.length + ' · ' + familySpanConfig(f.span).stepLabel;
    el.familyEventTitle.textContent = familyGenderText(ch.title);
    el.familyScene.textContent = familyGenderText(ch.scene);
    const q = ch.quoteId ? QUOTE_BY_ID[ch.quoteId] : null;
    if (q) {
      el.familyQuote.classList.remove('is-hidden');
      el.familyQuoteText.textContent = q.text;
      el.familyQuoteBy.textContent = '—— ' + q.author + (q.source ? '　' + q.source : '');
    } else {
      el.familyQuote.classList.add('is-hidden');
    }
    el.familyOptions.innerHTML = ch.options.map((o, i) =>
      '<button type="button" class="family-option" data-option="' + i + '">' +
        '<span class="family-option-no">' + (FAMILY_OPTION_MARKS[i] || (i + 1)) + '</span>' +
        '<span>' + esc(familyGenderText(o.text)) + '</span></button>'
    ).join('');
    el.familyEvent.classList.remove('is-hidden');
    el.familyOutcome.classList.add('is-hidden');
    renderFamilyStats();
    renderFamilyPortrait(el.familyPortrait, false);
    scrollFamilyTop();
    const first = el.familyOptions.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }

  function renderFamilySide(side) {
    if (!FAMSIM || !state.family || !side) return;
    const f = state.family;
    f.stage = 'side';
    el.familyProgress.textContent = familyYearText() + ' · 支线 · ' + side.kicker + ' · ' + (f.sideCursor + 1) + ' / ' + f.sideQueue.length;
    el.familyEventTitle.textContent = familyGenderText(side.title);
    el.familyScene.textContent = familyGenderText(side.scene);
    const q = side.quoteId ? QUOTE_BY_ID[side.quoteId] : null;
    if (q) {
      el.familyQuote.classList.remove('is-hidden');
      el.familyQuoteText.textContent = q.text;
      el.familyQuoteBy.textContent = '—— ' + q.author + (q.source ? '　' + q.source : '');
    } else {
      el.familyQuote.classList.add('is-hidden');
    }
    el.familyOptions.innerHTML = side.options.map((o, i) =>
      '<button type="button" class="family-option" data-option="' + i + '">' +
        '<span class="family-option-no">' + (FAMILY_OPTION_MARKS[i] || (i + 1)) + '</span>' +
        '<span>' + esc(familyGenderText(o.text)) + '</span></button>'
    ).join('');
    el.familyEvent.classList.remove('is-hidden');
    el.familyOutcome.classList.add('is-hidden');
    renderFamilyStats();
    renderFamilyPortrait(el.familyPortrait, false);
    scrollFamilyTop();
    const first = el.familyOptions.querySelector('button');
    if (first) first.focus({ preventScroll: true });
    if (audio) audio.page();
  }

  function chooseFamilyOption(index) {
    if (!FAMSIM || !state.family || state.modal !== 'family') return;
    const f = state.family;
    const isSide = f.stage === 'side';
    if (f.stage !== 'play' && !isSide) return;
    const list = familyChapters();
    const ch = isSide ? FAMILY_SIDE_BY_ID[f.sideQueue[f.sideCursor]] : list[f.round];
    const o = ch && ch.options[index];
    if (!o) return;
    const deltas = {};
    const effectScale = Number(FAMSIM.effectScale) || 1;
    FAMSIM.stats.forEach((s) => {
      const before = f.stats[s.key];
      const after = Math.max(0, Math.min(100, before + Math.round((o.effects[s.key] || 0) * effectScale)));
      f.stats[s.key] = after;
      const d = after - before;
      if (d) deltas[s.key] = d;
    });
    f.chosen.push({ year: isSide ? '支线' : familyYearText(), kicker: ch.kicker, text: o.text });
    if (o.flag) f.flags[o.flag] = true;
    f.stage = isSide ? 'sideOutcome' : 'outcome';
    f.lastDeltas = deltas;
    el.familyEvent.classList.add('is-hidden');
    el.familyOutcome.classList.remove('is-hidden');
    el.familyOutcomeProgress.textContent = (isSide ? '支线 · ' + ch.kicker : familyYearText() + ' · ' + ch.kicker) + ' · 后果';
    el.familyChoiceMade.textContent = '你选择了 · ' + familyGenderText(o.text);
    el.familyOutcomeText.textContent = familyGenderText(o.outcome);
    el.familyOutcomeVoice.textContent = familyGenderText(o.voice) + '：';
    el.familyOutcomeReply.textContent = '“' + familyGenderText(o.reply) + '”';
    el.familyOutcomeDelta.innerHTML = FAMSIM.stats.filter((s) => deltas[s.key]).map((s) => {
      const d = deltas[s.key];
      return '<span class="' + (d > 0 ? 'is-up' : 'is-down') + '">' + esc(s.label) + ' ' + (d > 0 ? '+' : '') + d + '</span>';
    }).join('');
    const sideDue = !isSide && f.sideCursor < f.sideQueue.length && f.round === FAMILY_SIDE_POSITIONS[f.sideCursor];
    const lastRound = f.round >= list.length - 1;
    let continueLabel;
    if (isSide) continueLabel = lastRound ? '看看家族的结局' : '继续 · 下一个节点';
    else if (sideDue) continueLabel = '继续 · 家中还有一件小事';
    else continueLabel = lastRound ? '看看家族的结局' : '继续 · 下一个节点';
    el.familyContinueBtn.innerHTML = continueLabel + ' <i aria-hidden="true">→</i>';
    renderFamilyStats(deltas);
    renderFamilyPortrait(el.familyPortrait, false);
    scrollFamilyTop();
    el.familyContinueBtn.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function resolveFamilyEnding(stats) {
    if (stats.harmony < 55 && stats.integrity < 55) return 'fengyu';
    if (stats.integrity >= 99 && stats.learning >= 83) return 'qingfeng';
    if (stats.harmony >= 90) return 'renli';
    if (stats.learning >= 86) return 'shuxiang';
    if (stats.wealth >= 78 && stats.integrity < 50) return 'fuershi';
    if (stats.wealth >= 62) return 'qinye';
    return 'shoucheng';
  }

  function familyIntegrityWarning(endingId, stats) {
    const scoreRaw = stats && Number(stats.integrity);
    const score = Number.isFinite(scoreRaw) ? Math.round(scoreRaw) : 50;
    const limits = (FAMSIM && FAMSIM.integrityWarningThresholds) || { remind: 60, danger: 55 };
    if (score >= limits.remind) return '';
    const warnings = (FAMSIM && FAMSIM.integrityWarnings) || {};
    const tail = warnings[endingId] || (FAMSIM && FAMSIM.integrityWarningFallback) || '请先把“清正仁义”重新立起来，再谈书香、和顺与家业。';
    const head = score < limits.danger
      ? '家风告急：家风（清正仁义）只有 ' + score + ' 分，低于 ' + limits.danger + ' 分的底线。'
      : '家风提醒：家风（清正仁义）只有 ' + score + ' 分，低于 ' + limits.remind + ' 分的提醒线。';
    return head + tail;
  }

  function continueFamily() {
    if (!FAMSIM || !state.family || state.modal !== 'family') return;
    const f = state.family;
    if (f.stage === 'sideOutcome') {
      f.sideCursor += 1;
      f.round += 1;
      const list = familyChapters();
      if (f.round >= list.length) {
        finishFamilySim();
        return;
      }
      renderFamilyRound();
      if (audio) audio.page();
      return;
    }
    if (f.stage !== 'outcome') return;
    const list = familyChapters();
    if (f.sideCursor < f.sideQueue.length && f.round === FAMILY_SIDE_POSITIONS[f.sideCursor]) {
      const side = FAMILY_SIDE_BY_ID[f.sideQueue[f.sideCursor]];
      if (side) {
        renderFamilySide(side);
        return;
      }
    }
    if (f.round >= list.length - 1) {
      finishFamilySim();
      return;
    }
    f.round += 1;
    renderFamilyRound();
    if (audio) audio.page();
  }

  function finishFamilySim() {
    if (!FAMSIM || !state.family) return;
    const f = state.family;
    const bg = FAMILY_BG_BY_ID[f.backgroundId] || familyBackgroundsFor(f.era)[0] || FAMILY_BACKGROUNDS[0] || { name: '', kicker: '' };
    const endingId = resolveFamilyEnding(f.stats);
    const e = FAMILY_ENDINGS_BY_ID[endingId] || FAMILY_ENDINGS[0];
    f.stage = 'ending';
    f.endingId = e.id;
    state.familySeen.add(e.id);
    saveFamilySeen();
    el.familyIntro.classList.add('is-hidden');
    el.familyPlay.classList.add('is-hidden');
    el.familyEnding.classList.remove('is-hidden');
    el.familyStats.classList.remove('is-hidden');
    el.familyTitle.textContent = '你的家族结局';
    el.familyEndingSeal.innerHTML = Array.from(e.seal).map((ch) => '<span>' + esc(ch) + '</span>').join('');
    el.familyEndingKicker.textContent = (bg.name ? bg.name + ' · ' : '') + e.kicker;
    el.familyEndingTitle.textContent = e.title;
    el.familyEndingSub.textContent = e.sub;
    el.familyEndingDesc.textContent = familyGenderText(e.desc);
    el.familyEndingLetter.textContent = familyGenderText(e.letter);
    const judgment = (FAMSIM.playerTitles && FAMSIM.playerTitles[e.id]) || { title: '当家家长', review: '这一回，你用自己的选择撑起了这个家。' };
    el.familyPlayerTitle.textContent = judgment.title;
    const reviewText = (bg.name ? '这一世，你是' + bg.name + '的家长。' : '') + familyGenderText(judgment.review);
    el.familyPlayerReview.textContent = reviewText;
    const integrityWarning = familyIntegrityWarning(e.id, f.stats);
    el.familyIntegrityWarning.textContent = integrityWarning;
    el.familyIntegrityWarning.hidden = !integrityWarning;
    state.lastEnding = {
      endingId: e.id, endingTitle: e.title, endingKicker: e.kicker, endingSub: e.sub,
      backgroundName: bg.name || '', playerTitle: judgment.title, review: reviewText,
      integrityWarning: integrityWarning,
      stats: Object.assign({}, f.stats), era: f.era === 'modern' ? 'modern' : 'ancient',
      span: f.span, spanLabel: familySpanConfig(f.span).label
    };
    renderFamilyPortrait(el.familyEndingPortrait, true);
    el.familyChoiceLog.innerHTML = f.chosen.map((c) =>
      '<li><b>' + esc(c.year + ' · ' + c.kicker) + '</b>　' + esc(familyGenderText(c.text)) + '</li>'
    ).join('');
    el.familyCollectionTitle.textContent = '家族结局图鉴 · 已见 ' + state.familySeen.size + ' / ' + FAMILY_ENDINGS.length;
    el.familyCollection.innerHTML = FAMILY_ENDINGS.map((it) => {
      const unlocked = state.familySeen.has(it.id);
      const current = it.id === e.id;
      return '<span class="' + (unlocked ? 'is-unlocked' : 'is-locked') + (current ? ' is-current' : '') + '">' +
        esc(unlocked ? it.title : '？？？') + '</span>';
    }).join('');
    renderFamilyStats();
    scrollFamilyTop();
    el.familyAgainBtn.focus({ preventScroll: true });
    if (audio) { audio.ensure(); audio.celebrate(); }
    spawnPetals(26, false);
    try { window.dispatchEvent(new CustomEvent('bamin:family-ended')); } catch (err) {}
  }

  /* =========================================================
   *  榕荫庭院 · 随机来客与家训对话
   * ========================================================= */
  function shuffleList(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function saveCourtyardMet() {
    storeSet(STORE.courtyardMet, JSON.stringify(Array.from(state.courtyardMet)));
  }

  function pickCourtyardVisitors(prevIds) {
    const all = COURTYARD_VISITORS.map((v) => v.id);
    if (!all.length) return [];
    const prev = new Set(prevIds || []);
    let base = all.filter((id) => !prev.has(id));
    if (base.length < 3) base = all.slice();
    let unseen = base.filter((id) => !state.courtyardMet.has(id));
    const pool = unseen.length >= 3 ? unseen : base;
    let chosen = shuffleList(pool).slice(0, 3);
    if (chosen.length < 3) {
      shuffleList(all.filter((id) => chosen.indexOf(id) === -1)).forEach((id) => {
        if (chosen.length < 3) chosen.push(id);
      });
    }
    return chosen;
  }

  function refreshCourtyardVisitors(opts) {
    if (!hall || !COURTYARD_VISITORS.length) return;
    const ids = pickCourtyardVisitors(state.courtyardIds);
    if (!ids.length) return;
    state.courtyardIds = ids;
    hall.setCourtyardVisitors(ids);
    buildMiniMap();
    updateHud();
    if (!(opts && opts.silent)) {
      showToast('风过榕荫，庭中来客换了一批。走近聊聊吧。');
      if (audio) audio.page();
    }
  }

  function stopCourtyardTimer() {
    if (state.courtyardTimer) clearInterval(state.courtyardTimer);
    state.courtyardTimer = null;
  }

  function startCourtyardTimer() {
    stopCourtyardTimer();
    state.courtyardTimer = window.setInterval(() => {
      if (!state.started || state.view !== 'play' || state.roomId !== 'courtyard') return;
      if (state.modal || state.drawer) return;
      if (state.stationId && state.stationId.indexOf('visitor:') === 0) return;
      refreshCourtyardVisitors();
    }, 48000);
  }

  function openVisitor(id) {
    const v = VISITOR_BY_ID[id];
    if (!v || state.modal || state.drawer) return;
    if (state.roomId !== 'courtyard') return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'visitor';
    state.visitorId = id;
    state.visitorRead = new Set();
    if (!state.courtyardMet.has(id)) {
      state.courtyardMet.add(id);
      saveCourtyardMet();
    }
    renderVisitor();
    el.visitorModal.classList.remove('is-hidden');
    syncInput();
    updateHud();
    el.visitorClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeVisitor() {
    if (state.modal !== 'visitor') return;
    el.visitorModal.classList.add('is-hidden');
    state.modal = null;
    state.visitorId = null;
    state.visitorRead = new Set();
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function visitorExchangeHtml(v, t, i) {
    return '<div class="visitor-exchange">' +
      '<p class="visitor-question"><span>你</span>' + esc(t.ask) + '</p>' +
      '<div class="visitor-answer">' +
        '<p class="visitor-reply">' + esc(t.reply) + '</p>' +
        '<blockquote>' + esc(t.quote) + '</blockquote>' +
        '<p class="visitor-note">' + esc(t.note) + '</p>' +
        '<p class="visitor-source">—— ' + esc(t.source) + '　<a href="' + esc(t.url) + '" target="_blank" rel="noopener noreferrer">原文出处</a></p>' +
      '</div></div>';
  }

  function renderVisitor() {
    const v = VISITOR_BY_ID[state.visitorId];
    if (!v) return;
    el.visitorCrest.textContent = Array.from(v.name)[0] || '贤';
    el.visitorName.textContent = v.name;
    el.visitorMeta.textContent = v.lifespan + ' · ' + v.era + ' · ' + v.region;
    el.visitorTheme.textContent = v.courtesy + ' ／ 家风主题：' + v.theme;
    el.visitorGreeting.textContent = v.greeting;
    const remaining = v.topics.map((t, i) => ({ t, i })).filter((x) => !state.visitorRead.has(x.i));
    if (remaining.length) {
      el.visitorTopics.innerHTML = remaining.map((x) =>
        '<button type="button" class="visitor-topic" data-topic="' + x.i + '"><span class="visitor-topic-mark">问</span><span>' + esc(x.t.ask) + '</span></button>'
      ).join('');
    } else {
      el.visitorTopics.innerHTML = '<p class="visitor-done">' + esc(v.farewell) + '</p>';
    }
    el.visitorLog.innerHTML = v.topics.map((t, i) =>
      state.visitorRead.has(i) ? visitorExchangeHtml(v, t, i) : ''
    ).join('');
    el.visitorSources.innerHTML = '<details class="visitor-sources-box"><summary>史料出处</summary><ul>' +
      v.sources.map((s) => '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.org) + '：' + esc(s.title) + '</a><span>' + esc(s.date) + '</span></li>').join('') +
      '</ul></details>';
    el.visitorMetCount.textContent = '今日庭院 ' + state.courtyardIds.length + ' 位来客 · 已遇 ' + state.courtyardMet.size + ' / ' + COURTYARD_VISITORS.length + ' 位';
  }

  function chooseVisitorTopic(index) {
    const v = VISITOR_BY_ID[state.visitorId];
    if (!v || state.modal !== 'visitor' || !v.topics[index]) return;
    state.visitorRead.add(index);
    renderVisitor();
    if (audio) audio.page();
    const next = el.visitorTopics.querySelector('button');
    if (next) next.focus({ preventScroll: true });
    const last = el.visitorLog.lastElementChild;
    if (last) last.scrollIntoView({ block: 'nearest' });
  }

  /* =========================================================
   *  庭院访客簿：自己挑一位，或随机遇见
   * ========================================================= */
  function renderVisitorPick() {
    const current = state.courtyardIds.map((id) => (VISITOR_BY_ID[id] || {}).name).filter(Boolean).join('、');
    el.visitorPickCurrent.textContent = '此刻庭中：' + (current || '暂无来客') +
      '　·　已遇 ' + state.courtyardMet.size + ' / ' + COURTYARD_VISITORS.length + ' 位';
    const groups = [
      { label: '古代来客', note: '长衫 · 冠帽 · 发髻', list: COURTYARD_VISITORS.filter((v) => !visitorModernLook(v)) },
      { label: '近现代来客', note: '外套 · 长裤 · 衬衫领', list: COURTYARD_VISITORS.filter((v) => visitorModernLook(v)) }
    ];
    const card = (v) => {
      const here = state.courtyardIds.indexOf(v.id) >= 0;
      const met = state.courtyardMet.has(v.id);
      return '<button type="button" class="visitor-pick-card' + (met ? ' is-met' : '') + (here ? ' is-here' : '') +
        '" data-visitor-pick="' + esc(v.id) + '" style="--visitor-pick-color:' + esc(v.robeColor || '#5a6a5d') +
        '" aria-label="遇见' + esc(v.name) + '，' + esc(v.era) + '，' + esc(v.theme) + '">' +
        '<span class="visitor-pick-seal" aria-hidden="true">' + esc(Array.from(v.name)[0] || '贤') + '</span>' +
        '<span class="visitor-pick-copy"><strong>' + esc(v.name) + '</strong><small>' + esc(v.era + ' · ' + v.region) +
        '</small><em>' + esc(v.theme) + '</em></span>' +
        '<span class="visitor-pick-state">' + (here ? '在庭中' : (met ? '已遇' : '待遇')) + '</span></button>';
    };
    el.visitorPickGrid.innerHTML = groups.map((g) =>
      '<section class="visitor-pick-group"><div class="visitor-pick-group-head"><h3>' + esc(g.label) + '</h3><span>' +
      esc(g.note + ' · ' + g.list.length + ' 位') + '</span></div><div class="visitor-pick-list">' +
      g.list.map(card).join('') + '</div></section>'
    ).join('');
  }

  function openVisitorPick() {
    if (!state.started || state.view !== 'play' || state.roomId !== 'courtyard' || state.modal || state.drawer) return;
    hideGuide();
    if (audio) audio.ensure();
    pushFocus();
    state.modal = 'visitorPick';
    renderVisitorPick();
    el.visitorPickModal.classList.remove('is-hidden');
    const card = el.visitorPickModal.querySelector('.visitor-pick-panel');
    if (card) card.scrollTop = 0;
    syncInput();
    el.visitorPickClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeVisitorPick() {
    if (state.modal !== 'visitorPick') return;
    el.visitorPickModal.classList.add('is-hidden');
    state.modal = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function bringVisitorToCourtyard(id) {
    if (!hall || state.roomId !== 'courtyard' || !VISITOR_BY_ID[id]) return false;
    if (state.courtyardIds.indexOf(id) >= 0) return false;
    const ids = state.courtyardIds.slice(0, 3);
    if (ids.length < 3) ids.push(id);
    else ids[0] = id;
    state.courtyardIds = ids;
    hall.setCourtyardVisitors(ids);
    buildMiniMap();
    updateHud();
    startCourtyardTimer();
    return true;
  }

  function pickVisitorNow(id) {
    const v = VISITOR_BY_ID[id];
    if (!v) return;
    if (state.modal === 'visitorPick') closeVisitorPick();
    if (state.modal || state.roomId !== 'courtyard') return;
    bringVisitorToCourtyard(id);
    openVisitor(id);
  }

  function randomVisitorNow() {
    if (!COURTYARD_VISITORS.length) return;
    const v = COURTYARD_VISITORS[Math.floor(Math.random() * COURTYARD_VISITORS.length)];
    if (v) pickVisitorNow(v.id);
  }

  /* =========================================================
   *  八闽家风人物谱：九市 30 位人物
   * ========================================================= */
  function rosterModern(era) {
    return /近|现|当代|民国|清末/.test(era || '');
  }

  function visitorModernLook(v) {
    if (!v) return false;
    if (v.hat === 'modern') return true;
    if (v.hat === 'qing' || v.hat === 'wings' || v.hat === 'scholar') return false;
    return /近现代|现当代|当代/.test(v.era || '');
  }

  function rosterPerson(id) {
    const f = FIG_BY_ID[id];
    if (f) {
      const s = (f.sources && f.sources[0]) || null;
      return {
        id, name: f.name, era: f.era, lifespan: f.lifespan, region: f.region, theme: f.theme,
        quote: f.motto, quoteBy: f.mottoBy, modern: rosterModern(f.era), kind: 'scroll',
        kindLabel: VISITOR_BY_ID[id] ? '六坊卷轴 · 庭院来客' : '六坊卷轴',
        sourceOrg: s ? s.org : '', sourceTitle: s ? s.title : '', sourceUrl: s ? s.url : ''
      };
    }
    const v = VISITOR_BY_ID[id];
    if (!v) return null;
    const t = v.topics && v.topics[0];
    const s = (v.sources && v.sources[0]) || null;
    return {
      id, name: v.name, era: v.era, lifespan: v.lifespan, region: v.region, theme: v.theme,
      quote: t ? t.quote : '', quoteBy: t ? t.source : '', modern: rosterModern(v.era), kind: 'visitor', kindLabel: '庭院来客',
      sourceOrg: s ? s.org : '', sourceTitle: s ? s.title : '', sourceUrl: s ? s.url : ''
    };
  }

  function renderRoster() {
    if (!ROSTER_CITIES.length) return;
    let city = ROSTER_CITIES.find((c) => c.id === state.rosterRegion) || ROSTER_CITIES[0];
    state.rosterRegion = city.id;
    const everyone = [];
    ROSTER_CITIES.forEach((c) => c.people.forEach((id) => {
      const p = rosterPerson(id);
      if (p) everyone.push(p);
    }));
    const modernCount = everyone.filter((p) => p.modern).length;
    const scrollCount = everyone.filter((p) => !!FIG_BY_ID[p.id]).length;
    const visitorCount = everyone.filter((p) => !!VISITOR_BY_ID[p.id]).length;
    const bothCount = everyone.filter((p) => !!FIG_BY_ID[p.id] && !!VISITOR_BY_ID[p.id]).length;
    el.rosterSummary.innerHTML = '<span>九市 · <strong>' + everyone.length + '</strong> 位</span>' +
      '<span>古代 ' + (everyone.length - modernCount) + ' · 近现代 ' + modernCount + '</span>' +
      '<span>六坊卷轴 ' + scrollCount + ' · 庭院来客 ' + visitorCount + ' · 两处都有 ' + bothCount + '</span>';
    el.rosterTabs.innerHTML = ROSTER_CITIES.map((c) =>
      '<button type="button" class="roster-tab' + (c.id === city.id ? ' is-active' : '') + '" data-region="' + c.id + '" aria-pressed="' + (c.id === city.id) + '">' +
      esc(c.name) + '<small>' + c.people.length + '</small></button>'
    ).join('');
    const people = city.people.map(rosterPerson).filter(Boolean);
    el.rosterBody.innerHTML = '<div class="roster-city-head"><div><p class="roster-city-kicker">八闽九市 · 第 ' + (ROSTER_CITIES.indexOf(city) + 1) + ' 市</p>' +
      '<h3>' + esc(city.name) + ' <small>' + people.length + ' 位</small></h3></div><p>' + esc(city.blurb) + '</p></div>' +
      '<div class="roster-grid">' + people.map((p) =>
        '<article class="roster-person roster-person--' + p.kind + '">' +
          '<div class="roster-person-head"><span class="roster-initial" aria-hidden="true">' + esc(Array.from(p.name)[0] || '贤') + '</span>' +
          '<div class="roster-person-name"><h4>' + esc(p.name) + '</h4><p>' + esc(p.era) + ' · ' + esc(p.lifespan) + ' · ' + esc(p.region) + '</p></div>' +
          (p.modern ? '<span class="roster-badge">近现代</span>' : '') + '</div>' +
          '<p class="roster-tags"><span class="roster-theme">' + esc(p.theme) + '</span><span class="roster-kind">' + esc(p.kindLabel) + '</span></p>' +
          '<blockquote>' + esc(p.quote) + '</blockquote>' +
          '<p class="roster-quote-by">' + esc(p.quoteBy || '') + '</p>' +
          (p.sourceUrl ? '<p class="roster-source"><a href="' + esc(p.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' +
            esc(p.sourceOrg ? p.sourceOrg + '：' : '') + esc(p.sourceTitle || '查看来源') + '</a></p>' : '') +
        '</article>'
      ).join('') + '</div>';
  }

  function openRoster() {
    if (!ROSTER_CITIES.length || state.modal === 'roster') return;
    hideGuide();
    if (audio) audio.ensure();
    if (!state.modal) {
      pushFocus();
      state.underModal = null;
    } else {
      state.underModal = state.modal;
      pushFocus();
    }
    state.modal = 'roster';
    renderRoster();
    el.rosterModal.classList.remove('is-hidden');
    syncInput();
    el.rosterClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeRoster() {
    if (state.modal !== 'roster') return;
    el.rosterModal.classList.add('is-hidden');
    const prev = state.underModal;
    state.underModal = null;
    state.modal = prev || null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  /* =========================================================
   *  截图 · 分享
   * ========================================================= */
  function gameShareUrl() {
    try {
      const meta = document.querySelector('meta[name="bamin-share-url"]');
      const override = meta ? String(meta.getAttribute('content') || '').trim() : '';
      if (/^https?:\/\//i.test(override)) return override;
      if (/^https?:$/i.test(window.location.protocol)) return window.location.href.split('#')[0];
    } catch (err) { /* 分享链接不是必需项 */ }
    return '';
  }

  function shareStoryContext() {
    const last = state.lastStory;
    const id = last && FIG_BY_ID[last.figureId] ? last.figureId : 'linzexu';
    const f = FIG_BY_ID[id];
    if (!f) return null;
    let page = last && last.figureId === id ? last.page : 0;
    if (!f.pages || !f.pages[page]) page = 0;
    return { figureId: id, figure: f, page: page, pageData: f.pages[page] || null };
  }

  function shareModeList() {
    const st = shareStoryContext();
    return [
      { id: 'scene', label: '此刻巡堂', hint: '3D 实景截图', enabled: !!(hall && state.started && state.view === 'play') },
      { id: 'story', label: '人物故事', hint: st ? st.figure.name + ' · ' + (st.pageData ? st.pageData.title : '') : '先读一卷', enabled: !!st },
      { id: 'selfie', label: '最近合影', hint: state.lastSelfie ? '与' + (FIG_BY_ID[state.lastSelfie.figureId] || {}).name + '同框' : '先与先贤合个影', enabled: !!state.lastSelfie },
      { id: 'ending', label: '家族结局', hint: state.lastEnding ? state.lastEnding.endingTitle : '当完一任家长', enabled: !!state.lastEnding },
      { id: 'certificate', label: '传承证书', hint: state.seals.size >= ALL_COUNT ? ALL_CN + '印已齐' : '集齐' + ALL_CN + '印后可用', enabled: state.seals.size >= ALL_COUNT }
    ];
  }

  function loadShareImage(src) {
    return new Promise((resolve) => {
      if (!src) { resolve(null); return; }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function renderShareModes() {
    const modes = shareModeList();
    if (!modes.some((m) => m.id === state.shareMode && m.enabled)) {
      const first = modes.find((m) => m.enabled);
      if (first) state.shareMode = first.id;
    }
    el.shareSources.innerHTML = modes.map((m) =>
      '<button type="button" class="share-mode' + (m.id === state.shareMode ? ' is-active' : '') + '" data-share-mode="' + m.id + '" aria-pressed="' + (m.id === state.shareMode) + '"' + (m.enabled ? '' : ' disabled') + '>' +
      '<strong>' + esc(m.label) + '</strong><small>' + esc(m.hint) + '</small></button>'
    ).join('');
    el.shareReshootBtn.classList.toggle('is-hidden', !(hall && state.started && state.view === 'play'));
  }

  function updateShareLinkLine() {
    const url = gameShareUrl();
    el.shareLinkLine.textContent = url
      ? '分享链接：' + url
      : '本地文件模式：把整个游戏文件夹发给朋友即可；托管到网页后，此处会自动生成分享链接与二维码。';
  }

  function openSharePanel(preferredMode) {
    if (state.modal === 'share') return;
    if (!state.started && !state.no3d) return;
    hideGuide();
    if (audio) audio.ensure();
    const modes = shareModeList();
    let chosen = preferredMode && modes.find((m) => m.id === preferredMode && m.enabled);
    if (!chosen) chosen = modes.find((m) => m.enabled);
    if (!chosen) return;
    state.shareMode = chosen.id;
    state.shareReturnModal = state.modal || null;
    state.shareReturnUnder = state.underModal || null;
    pushFocus();
    state.modal = 'share';
    el.shareModal.classList.remove('is-hidden');
    renderShareModes();
    updateShareLinkLine();
    composeSharePreview();
    syncInput();
    el.shareClose.focus({ preventScroll: true });
    if (audio) audio.ui();
  }

  function closeShare() {
    if (state.modal !== 'share') return;
    el.shareModal.classList.add('is-hidden');
    state.modal = state.shareReturnModal || null;
    state.underModal = state.shareReturnUnder || null;
    state.shareReturnModal = null;
    state.shareReturnUnder = null;
    popFocus();
    syncInput();
    if (audio) audio.closeScroll();
  }

  function selectShareMode(mode) {
    const m = shareModeList().find((x) => x.id === mode && x.enabled);
    if (!m) return;
    state.shareMode = mode;
    if (mode === 'scene' && hall) state.shareShot = hall.captureViewShot();
    if (mode === 'certificate') drawCert();
    renderShareModes();
    composeSharePreview();
    if (audio) audio.ui();
  }

  function shareReshoot() {
    if (!hall) return;
    state.shareShot = hall.captureViewShot();
    if (!state.shareShot) { showToast('镜头没有准备好，请稍后再试。'); return; }
    state.shareMode = 'scene';
    renderShareModes();
    composeSharePreview();
    showToast('已重拍此刻的巡堂。');
  }

  async function buildShareModel(mode) {
    const common = {
      mode: mode,
      date: state.certDate || new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }),
      url: gameShareUrl()
    };
    if (mode === 'scene') {
      const area = currentArea();
      return Object.assign(common, {
        title: '巡堂留影', subtitle: area.name + ' · ' + area.title,
        image: state.shareShot ? await loadShareImage(state.shareShot) : null,
        imageFit: 'cover', imageH: 500,
        headline: area.name + ' · ' + area.title,
        quote: area.line, quoteBy: area.place + ' · 巡堂留影'
      });
    }
    if (mode === 'story') {
      const sc = shareStoryContext();
      if (!sc) throw new Error('no story');
      const f = sc.figure, p = sc.pageData || {};
      return Object.assign(common, {
        title: f.name + ' · ' + f.theme,
        subtitle: f.lifespan + ' · ' + f.era + ' · ' + f.region,
        figure: f, page: p, image: PA.renderPortrait(f, 600, 900), imageFit: 'contain',
        volumeLabel: '卷' + ROMAN[f.volume - 1] + ' · ' + figRoom(f).name + ' · ' + figRoom(f).title,
        storyTitle: p.title || f.theme,
        quote: p.quote || f.motto,
        quoteBy: p.quoteBy || f.mottoBy
      });
    }
    if (mode === 'selfie') {
      if (!state.lastSelfie) throw new Error('no selfie');
      const s = state.lastSelfie;
      const f = FIG_BY_ID[s.figureId];
      if (!f) throw new Error('no figure');
      return Object.assign(common, {
        title: '同框留念', subtitle: '与' + f.name + '同框 · ' + f.theme,
        image: await loadShareImage(s.dataUrl), imageFit: 'contain', imageH: 520,
        headline: '与' + f.name + '同框', quote: f.motto, quoteBy: f.mottoBy
      });
    }
    if (mode === 'ending') {
      if (!state.lastEnding) throw new Error('no ending');
      const e = state.lastEnding;
      const spanCfg = familySpanConfig(e.span);
      return Object.assign(common, {
        title: '我的' + spanCfg.label + '家风',
        subtitle: (e.era === 'modern' ? '现代' : '古代') + ' · ' + spanCfg.stepLabel + ' · 八种家世 · 一份玩家称号',
        endingKicker: (e.backgroundName ? e.backgroundName + ' · ' : '') + e.endingKicker,
        endingTitle: e.endingTitle, endingSub: e.endingSub,
        playerTitle: e.playerTitle, review: e.review,
        integrityWarning: e.integrityWarning || '',
        spanLabel: spanCfg.label,
        stats: FAMSIM.stats.map((s) => ({ label: s.label, value: e.stats[s.key] }))
      });
    }
    if (mode === 'certificate') {
      if (state.seals.size < ALL_COUNT) throw new Error('no certificate');
      drawCert();
      return Object.assign(common, {
        title: '家风传承人证书', subtitle: ALL_CN + '印已齐 · 诗书传家',
        image: el.certificateCanvas, imageFit: 'contain', imageH: 500,
        headline: ALL_CN + '卷家风，集于一纸',
        quote: '家风，是一封写在日常里的长信。',
        quoteBy: '八闽家风录 · 家风传承人证书'
      });
    }
    throw new Error('unknown share mode');
  }

  async function composeSharePreview() {
    const token = ++state.shareRenderToken;
    try {
      const model = await buildShareModel(state.shareMode);
      if (token !== state.shareRenderToken) return;
      if (window.BaminShare) window.BaminShare.compose(el.shareCanvas, model);
    } catch (err) {
      if (token === state.shareRenderToken) console.warn('分享图生成失败：', err);
    }
  }

  function shareFilename(mode) {
    const name = {
      scene: '巡堂留影', story: '人物故事', selfie: '同框留念',
      ending: '家族结局', certificate: '传承证书'
    }[mode] || '分享图';
    return '八闽家风录_分享图_' + name + '.png';
  }

  function shareCaption(mode) {
    const url = gameShareUrl();
    const tail = url ? ' 一起读八闽家风：' + url : '';
    if (mode === 'story') {
      const sc = shareStoryContext();
      if (sc) {
        const p = sc.pageData || {};
        return '我在《八闽家风录》读到' + sc.figure.name + '的家风故事“' + (p.title || sc.figure.theme) + '”：' + (p.quote || sc.figure.motto) + '。' + tail + ' 喜欢这个游戏的话，欢迎也分享给朋友。';
      }
    }
    if (mode === 'selfie') {
      const f = state.lastSelfie ? FIG_BY_ID[state.lastSelfie.figureId] : null;
      return '我在《八闽家风录》与' + (f ? f.name : '先贤') + '同框留念。' + tail + ' 喜欢这个游戏的话，欢迎也分享给朋友。';
    }
    if (mode === 'ending') {
      const e = state.lastEnding;
      return '我在《八闽家风录》的' + (e && e.era === 'modern' ? '现代' : '古代') + '家族故事里当了' + (e && e.span ? familySpanConfig(e.span).label : '多年') + '家长，家族结局是“' + (e ? e.endingTitle : '守成之家') + '”，玩家称号“' + (e ? e.playerTitle : '守成家长') + '”。' + tail + ' 喜欢这个游戏的话，欢迎也分享给朋友。';
    }
    if (mode === 'certificate') {
      return '我集齐了《八闽家风录》的' + ALL_CN + '枚家风印。' + tail + ' 喜欢这个游戏的话，欢迎也分享给朋友。';
    }
    const area = currentArea();
    return '我在《八闽家风录》的' + area.name + '巡堂，读八闽家风。' + tail + ' 喜欢这个游戏的话，欢迎也分享给朋友。';
  }

  async function downloadShareImage() {
    const blob = await canvasToPngBlob(el.shareCanvas);
    if (!blob) { showToast('当前浏览器不支持生成分享图片，请直接截屏保存。'); return; }
    triggerBlobDownload(blob, shareFilename(state.shareMode));
    showToast('分享图已保存，请在浏览器的下载中查看。');
  }

  async function sendShareCard() {
    const blob = await canvasToPngBlob(el.shareCanvas);
    if (!blob) { showToast('当前浏览器不支持生成分享图片，请使用“保存分享图”。'); return; }
    const text = shareCaption(state.shareMode);
    try {
      const file = new File([blob], shareFilename(state.shareMode), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '八闽家风录 · 一堂清风', text: text });
        showToast('已打开系统分享面板。');
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    triggerBlobDownload(blob, shareFilename(state.shareMode));
    const copied = await copyText(text);
    showToast(copied ? '已保存分享图，并复制了分享文案。' : '已保存分享图，可在浏览器下载中查看。');
  }

  async function copyShareCaption() {
    const ok = await copyText(shareCaption(state.shareMode));
    showToast(ok ? '分享链接与文案已复制。' : '当前浏览器不允许自动复制，请手动选取分享链接。');
  }

  function shareFromHud() {
    if (state.modal || state.drawer || !state.started || state.view !== 'play' || !hall) return;
    state.shareShot = hall.captureViewShot();
    openSharePanel('scene');
  }

  /* =========================================================
   *  提示与粒子
   * ========================================================= */
  function showToast(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add('is-show');
    clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => { el.toast.classList.remove('is-show'); }, 3600);
  }

  function spawnPetals(count, fromTop) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const host = el.fx;
    const w = window.innerWidth, h = window.innerHeight;
    const n = count || 24;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'fx-petal';
      const startX = fromTop ? 10 + Math.random() * 80 : 38 + Math.random() * 24;
      const startY = fromTop ? -8 - Math.random() * 18 : 36 + Math.random() * 28;
      const dx = (Math.random() - 0.5) * (fromTop ? 380 : 520);
      const dy = fromTop ? 110 + Math.random() * 48 : 100 + Math.random() * 340;
      p.style.left = startX + 'vw';
      p.style.top = startY + 'vh';
      p.style.setProperty('--dx', dx.toFixed(0) + 'px');
      p.style.setProperty('--dy', dy.toFixed(0) + 'vh');
      p.style.setProperty('--rot', (Math.random() * 920 - 460).toFixed(0) + 'deg');
      p.style.setProperty('--dur', (1.25 + Math.random() * 1.15).toFixed(2) + 's');
      p.style.setProperty('--delay', (Math.random() * 0.25).toFixed(2) + 's');
      p.style.width = (6 + Math.random() * 6).toFixed(1) + 'px';
      p.style.height = (10 + Math.random() * 8).toFixed(1) + 'px';
      host.appendChild(p);
      window.setTimeout(() => p.remove(), 3000);
    }
  }

  /* =========================================================
   *  声音
   * ========================================================= */
  function updateSoundUI() {
    el.soundBtn.classList.toggle('is-off', !state.sound);
    el.soundBtn.setAttribute('aria-pressed', String(state.sound));
    el.soundBtn.title = (state.sound ? '关闭声音' : '打开声音') + '（M）';
    el.soundGlyph.textContent = state.sound ? '音' : '静';
    el.soundLabel.textContent = state.sound ? '声开' : '声关';
    el.entrySoundBtn.textContent = '声音：' + (state.sound ? '开' : '关');
  }

  function toggleSound() {
    state.sound = !state.sound;
    storeSet(STORE.sound, state.sound ? 'on' : 'off');
    if (audio) {
      if (state.sound) { audio.ensure(); audio.setEnabled(true); audio.ui(); }
      else audio.setEnabled(false);
    }
    updateSoundUI();
    showToast(state.sound ? '声音已打开：古筝拨弦伴着你在厅中行走。' : '声音已关闭。');
  }

  /* =========================================================
   *  事件绑定
   * ========================================================= */
  function bindStaticEvents() {
    el.enterBtn.addEventListener('click', enterHall);
    el.roomPill.addEventListener('click', openRooms);
    el.brandBtn.addEventListener('click', () => {
      if (state.modal || state.drawer || !hall || state.view !== 'play') return;
      hideGuide();
      hall.teleport(0, hall.isMobileLayout ? 1.25 : 2.0, Math.PI);
      hall.cam.targetYaw = 0;
      hall.cam.targetPitch = 0.34;
      hall.cam.targetDist = currentArea().type === 'courtyard' && hall.isMobileLayout ? 8.9 : (hall.isMobileLayout ? 7.8 : 7.3);
      if (audio) audio.ui();
      const room = currentArea();
      showToast(room.type === 'studio' ? '已回到【翰墨斋】的书案前。家风签筒就在案上。' : '已回到【' + room.name + '】的厅中。先贤画像就在眼前。');
    });
    el.interactBtn.addEventListener('click', () => {
      if (state.modal || state.drawer) return;
      if (state.nearId) openPortrait(state.nearId);
      else if (state.stationNear && state.stationId) openCurrentStation();
    });
    el.selfieBtn.addEventListener('click', () => {
      if (state.nearId && !state.modal && !state.drawer) openSelfie(state.nearId);
    });
    el.letterBtn.addEventListener('click', () => {
      const id = el.letterBtn.getAttribute('data-figure') || state.nearId;
      if (id && state.nearId === id && !state.modal && !state.drawer) openLetter(id, 'hall');
    });
    el.guideClose.addEventListener('click', hideGuide);
    el.bookBtn.addEventListener('click', openBook);
    el.sourcesBtn.addEventListener('click', () => openSources(null, 'hud'));
    el.soundBtn.addEventListener('click', toggleSound);
    el.entrySoundBtn.addEventListener('click', toggleSound);
    el.helpBtn.addEventListener('click', openHelp);
    el.entryHelpBtn.addEventListener('click', openHelp);
    el.entrySourcesBtn.addEventListener('click', () => openSources(null, 'entry'));
    el.entryRosterBtn.addEventListener('click', openRoster);
    el.entryAvatarBtn.addEventListener('click', openAvatarModal);
    el.rosterOpenBtn.addEventListener('click', openRoster);
    el.rosterClose.addEventListener('click', closeRoster);
    el.rosterTabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-region]');
      if (!b) return;
      const id = b.getAttribute('data-region');
      if (!ROSTER_CITIES.some((c) => c.id === id)) return;
      state.rosterRegion = id;
      renderRoster();
      const next = el.rosterTabs.querySelector('[data-region="' + id + '"]');
      if (next) next.focus({ preventScroll: true });
      if (audio) audio.ui();
    });

    el.shareBtn.addEventListener('click', shareFromHud);
    el.shareClose.addEventListener('click', closeShare);
    el.portraitShareBtn.addEventListener('click', () => openSharePanel('story'));
    el.selfieShareBtn.addEventListener('click', () => openSharePanel('selfie'));
    el.completeShareBtn.addEventListener('click', () => openSharePanel('certificate'));
    el.familyShareBtn.addEventListener('click', () => openSharePanel('ending'));
    el.shareSources.addEventListener('click', (e) => {
      const b = e.target.closest('[data-share-mode]');
      if (b && !b.disabled) selectShareMode(b.getAttribute('data-share-mode'));
    });
    el.shareReshootBtn.addEventListener('click', shareReshoot);
    el.saveShareBtn.addEventListener('click', downloadShareImage);
    el.sendShareBtn.addEventListener('click', sendShareCard);
    el.copyShareBtn.addEventListener('click', copyShareCaption);

    el.portraitClose.addEventListener('click', () => closePortrait());
    el.prevBtn.addEventListener('click', handlePrev);
    el.nextBtn.addEventListener('click', handleNext);
    el.portraitSourcesBtn.addEventListener('click', () => {
      const id = el.portraitSourcesBtn.getAttribute('data-figure');
      if (id) openSources(id, 'portrait');
    });
    el.portraitLetterBtn.addEventListener('click', () => {
      const id = state.currentId;
      if (id && state.modal === 'portrait') openLetter(id, 'portrait');
    });

    el.bookClose.addEventListener('click', () => closeBook());
    el.bookList.addEventListener('click', handleBookItemClick);
    el.bookSummary.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action="cert"]');
      if (b) { closeBook({ silent: true }); openComplete(); }
    });
    el.bookSourcesBtn.addEventListener('click', () => openSources(null, 'drawer'));
    el.bookResetBtn.addEventListener('click', handleResetClick);

    el.sourcesClose.addEventListener('click', closeSources);
    el.roomClose.addEventListener('click', closeRooms);
    el.roomGrid.addEventListener('click', (e) => {
      const tile = e.target.closest('[data-room]');
      if (tile) switchRoom(tile.getAttribute('data-room'));
    });
    el.letterClose.addEventListener('click', closeLetter);
    el.letterPrev.addEventListener('click', () => moveLetter(-1));
    el.letterNext.addEventListener('click', () => moveLetter(1));
    el.helpClose.addEventListener('click', closeHelp);
    el.helpOkBtn.addEventListener('click', closeHelp);
    el.completeClose.addEventListener('click', closeComplete);
    el.completeContinueBtn.addEventListener('click', closeComplete);
    el.certificateName.addEventListener('input', handleNameInput);
    el.downloadCertBtn.addEventListener('click', downloadCertificate);
    el.selfieClose.addEventListener('click', closeSelfie);
    el.selfieContinueBtn.addEventListener('click', closeSelfie);
    el.downloadSelfieBtn.addEventListener('click', downloadSelfie);
    el.drawClose.addEventListener('click', closeDraw);
    el.drawBtn.addEventListener('click', startDraw);
    el.drawAgainBtn.addEventListener('click', beginDrawFromScratch);
    el.artAgainBtn.addEventListener('click', beginDrawFromScratch);
    el.composeBtn.addEventListener('click', composeCalligraphy);
    el.saveArtBtn.addEventListener('click', downloadArtwork);
    el.shareArtBtn.addEventListener('click', shareArtwork);
    el.copyCaptionBtn.addEventListener('click', copyArtCaption);
    el.familyClose.addEventListener('click', closeFamilySim);
    el.familyStartBtn.addEventListener('click', showFamilyBackgrounds);
    el.familyEraSwitch.addEventListener('click', (e) => {
      const b = e.target.closest('[data-family-era]');
      if (!b || !state.family || state.family.stage !== 'background') return;
      const era = b.getAttribute('data-family-era') === 'modern' ? 'modern' : 'ancient';
      if (state.family.era === era) return;
      state.family.era = era;
      renderFamilyBackgrounds();
      const next = el.familyEraSwitch.querySelector('[data-family-era="' + era + '"]');
      if (next) next.focus({ preventScroll: true });
      if (audio) audio.ui();
    });
    el.familyContinueBtn.addEventListener('click', continueFamily);
    el.familyAgainBtn.addEventListener('click', showFamilyBackgrounds);
    el.familyBackgroundCards.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bg]');
      if (b) startFamilySim(b.getAttribute('data-bg'));
    });
    el.familyRandomBtn.addEventListener('click', () => {
      const pool = familyBackgroundsFor(state.family && state.family.era === 'modern' ? 'modern' : 'ancient').slice();
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      if (pick) startFamilySim(pick.id);
    });
    el.familyBackBtn.addEventListener('click', backToFamilyIntro);
    el.familyLeaveBtn.addEventListener('click', closeFamilySim);
    el.familyOptions.addEventListener('click', (e) => {
      const b = e.target.closest('[data-option]');
      if (!b) return;
      chooseFamilyOption(Number(b.getAttribute('data-option')));
    });
    el.avatarClose.addEventListener('click', closeAvatarModal);
    el.avatarConfirmBtn.addEventListener('click', confirmAvatar);
    el.avatarModal.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-avatar-group]');
      if (!chip) return;
      const group = chip.getAttribute('data-avatar-group');
      const value = chip.getAttribute('data-avatar-value');
      if (group === 'gender') state.avatarDraft.gender = value === 'boy' ? 'boy' : 'girl';
      else if (group === 'hair') state.avatarDraft.hair = value === 'short' ? 'short' : 'long';
      else if (group === 'glasses') state.avatarDraft.glasses = value === '1';
      else if (group === 'era') {
        const next = value === 'modern' ? 'modern' : 'ancient';
        if (state.avatarDraft.era !== next) {
          state.avatarDraft.era = next;
          if (next === 'ancient') state.avatarDraft.glasses = false;
          const nextList = avatarOutfitsFor(next);
          if (!nextList.some((o) => o.id === state.avatarDraft.outfit)) {
            state.avatarDraft.outfit = next === 'modern' ? 'navy' : 'cinnabar';
            if (!nextList.some((o) => o.id === state.avatarDraft.outfit)) state.avatarDraft.outfit = nextList[0] ? nextList[0].id : state.avatarDraft.outfit;
          }
        }
      } else if (group === 'outfit') state.avatarDraft.outfit = value;
      renderAvatarDraft();
      if (audio) audio.ui();
    });
    el.visitorClose.addEventListener('click', closeVisitor);
    el.visitorLeaveBtn.addEventListener('click', closeVisitor);
    el.visitorSwapBtn.addEventListener('click', () => {
      closeVisitor();
      openVisitorPick();
    });
    el.visitorPickBtn.addEventListener('click', openVisitorPick);
    el.visitorPickClose.addEventListener('click', closeVisitorPick);
    el.visitorPickRandomBtn.addEventListener('click', randomVisitorNow);
    el.visitorPickGrid.addEventListener('click', (e) => {
      const b = e.target.closest('[data-visitor-pick]');
      if (b) pickVisitorNow(b.getAttribute('data-visitor-pick'));
    });
    el.visitorTopics.addEventListener('click', (e) => {
      const b = e.target.closest('[data-topic]');
      if (b) chooseVisitorTopic(Number(b.getAttribute('data-topic')));
    });
    el.drawModal.addEventListener('click', (e) => {
      const styleBtn = e.target.closest('[data-style]');
      if (styleBtn) {
        const style = styleBtn.getAttribute('data-style');
        if (style && style !== state.draw.style) {
          state.draw.style = style;
          renderArtwork();
          if (audio) audio.ui();
        }
        return;
      }
      const fontBtn = e.target.closest('[data-font]');
      if (fontBtn) {
        const font = fontBtn.getAttribute('data-font');
        if (font && font !== state.draw.font) {
          state.draw.font = font;
          renderArtwork();
          if (audio) audio.ui();
        }
      }
    });

    // 点击遮罩关闭
    document.querySelectorAll('[data-close]').forEach((mask) => {
      mask.addEventListener('click', () => {
        const which = mask.getAttribute('data-close');
        if (which === 'portrait') closePortrait();
        else if (which === 'book') closeBook();
        else if (which === 'sources') closeSources();
        else if (which === 'rooms') closeRooms();
        else if (which === 'letter') closeLetter();
        else if (which === 'selfie') closeSelfie();
        else if (which === 'draw') closeDraw();
        else if (which === 'family') closeFamilySim();
        else if (which === 'avatar') closeAvatarModal();
        else if (which === 'visitor') closeVisitor();
        else if (which === 'visitorPick') closeVisitorPick();
        else if (which === 'roster') closeRoster();
        else if (which === 'share') closeShare();
        else if (which === 'help') closeHelp();
        else if (which === 'complete') closeComplete();
      });
    });

    bindJoystick();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearMovement);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearMovement();
    });
    window.addEventListener('resize', updateTouchClass);
  }

  function clearMovement() {
    if (hall) hall.clearKeys();
    if (hall) hall.setJoystick(0, 0);
    const knob = $('joystickKnob');
    if (knob) knob.style.transform = 'translate(-50%, -50%)';
  }

  function handleKeyDown(e) {
    if (e.key === 'Tab') {
      const top = getTopOverlay();
      if (top) trapFocus(e, top);
      return;
    }
    if (e.key === 'Escape') {
      if (state.modal === 'sources') { e.preventDefault(); closeSources(); }
      else if (state.modal === 'rooms') { e.preventDefault(); closeRooms(); }
      else if (state.modal === 'letter') { e.preventDefault(); closeLetter(); }
      else if (state.modal === 'selfie') { e.preventDefault(); closeSelfie(); }
      else if (state.modal === 'draw') { e.preventDefault(); closeDraw(); }
      else if (state.modal === 'family') { e.preventDefault(); closeFamilySim(); }
      else if (state.modal === 'avatar') { e.preventDefault(); closeAvatarModal(); }
      else if (state.modal === 'visitor') { e.preventDefault(); closeVisitor(); }
      else if (state.modal === 'visitorPick') { e.preventDefault(); closeVisitorPick(); }
      else if (state.modal === 'roster') { e.preventDefault(); closeRoster(); }
      else if (state.modal === 'share') { e.preventDefault(); closeShare(); }
      else if (state.modal === 'help') { e.preventDefault(); closeHelp(); }
      else if (state.modal === 'complete') { e.preventDefault(); closeComplete(); }
      else if (state.modal === 'portrait') { e.preventDefault(); closePortrait(); }
      else if (state.drawer) { e.preventDefault(); closeBook(); }
      else if (!el.guideBar.classList.contains('is-hidden')) hideGuide();
      return;
    }
    if (state.modal || state.drawer) {
      if (state.modal === 'portrait' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if ((e.key === 'ArrowRight' || e.key === 'PageDown') && state.reader && state.reader.mode === 'read') { e.preventDefault(); handleNext(); }
        else if ((e.key === 'ArrowLeft' || e.key === 'PageUp') && state.reader && state.reader.mode === 'read') { e.preventDefault(); handlePrev(); }
      } else if (state.modal === 'letter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); moveLetter(1); }
        else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); moveLetter(-1); }
      }
      return;
    }
    if (state.view !== 'play' || !state.started) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;

    const moveCodes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
    if (moveCodes.indexOf(e.code) !== -1) {
      if (hall) hall.setKey(e.code, true);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyE') {
      if (state.nearId) { e.preventDefault(); openPortrait(state.nearId); }
      else if (state.stationNear && state.stationId) { e.preventDefault(); openCurrentStation(); }
    } else if (e.code === 'KeyR') {
      e.preventDefault(); openRooms();
    } else if (e.code === 'KeyP') {
      if (state.nearId) { e.preventDefault(); openSelfie(state.nearId); }
    } else if (e.code === 'KeyL') {
      if (state.nearId) {
        const f = FIG_BY_ID[state.nearId];
        if (f && f.letters && f.letters.length) { e.preventDefault(); openLetter(state.nearId, 'hall'); }
      }
    } else if (e.code === 'KeyB') {
      e.preventDefault(); openBook();
    } else if (e.code === 'KeyM') {
      e.preventDefault(); toggleSound();
    } else if (e.code === 'KeyH' || e.key === '?') {
      e.preventDefault(); openHelp();
    }
  }

  function handleKeyUp(e) {
    if (hall) hall.setKey(e.code, false);
  }

  function getTopOverlay() {
    if (state.modal === 'sources') return el.sourcesModal;
    if (state.modal === 'rooms') return el.roomModal;
    if (state.modal === 'letter') return el.letterModal;
    if (state.modal === 'selfie') return el.selfieModal;
    if (state.modal === 'draw') return el.drawModal;
    if (state.modal === 'family') return el.familyModal;
    if (state.modal === 'avatar') return el.avatarModal;
    if (state.modal === 'visitor') return el.visitorModal;
    if (state.modal === 'visitorPick') return el.visitorPickModal;
    if (state.modal === 'roster') return el.rosterModal;
    if (state.modal === 'share') return el.shareModal;
    if (state.modal === 'help') return el.helpModal;
    if (state.modal === 'complete') return el.completeModal;
    if (state.modal === 'portrait') return el.portraitModal;
    if (state.drawer) return el.bookDrawer;
    return null;
  }

  function trapFocus(e, container) {
    const nodes = Array.from(container.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter((n) => n.getClientRects().length > 0 && !n.closest('.is-hidden'));
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !container.contains(active)) { e.preventDefault(); last.focus(); }
    } else {
      if (active === last || !container.contains(active)) { e.preventDefault(); first.focus(); }
    }
  }

  /* 启动 */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 调试接口：仅用于本地测试，不参与游戏逻辑 */
  window.__bamin = {
    state,
    get hall() { return hall; },
    get audio() { return audio; },
    openPortrait,
    openBook,
    closeBook,
    openSources,
    openComplete,
    openDrawModal,
    switchRoom,
    startDraw,
    composeCalligraphy,
    openFamilySim,
    startFamilySim,
    showFamilyBackgrounds,
    openVisitor,
    openVisitorPick,
    pickVisitorNow,
    openRoster,
    openSharePanel,
    selectShareMode,
    refreshCourtyardVisitors,
    chooseFamilyOption,
    continueFamily,
    updateHud,
    buildMiniMap
  };
})();
