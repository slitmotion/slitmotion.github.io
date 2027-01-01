/*!
 * 슬릿 모션 — 미니 음악 플레이어 (slitmotion.com 공용)
 * 모든 페이지에서 <script src="assets/js/player.js" defer></script> 한 줄로 붙습니다.
 *
 * ▶ 곡 추가하는 법
 *   1) mp3 파일을 assets/audio/ 폴더에 넣습니다.
 *   2) 아래 TRACKS 배열에 한 줄 더합니다.  예) { title: '새 곡', file: 'new-song.mp3' }
 *      - credit를 비우면 '별이 작가 · AI 생성 연주곡'이 기본으로 표시됩니다.
 *      - duration(초)은 선택 사항이고, 없으면 음원에서 자동으로 읽습니다.
 *   3) 곡이 2개 이상이면 이전/다음 곡 버튼이 자동으로 켜집니다. (1개일 때는 꺼지고 반복 재생)
 */
(function () {
  'use strict';
  if (window.__smpLoaded) return;
  window.__smpLoaded = true;

  var DEFAULT_CREDIT = '별이 작가 · AI 생성 연주곡';
  var TRACKS = [
    { title: '달빛 자장가', file: 'moonlight-lullaby.mp3', duration: 208 },
    { title: '햇살 아침', file: 'sunlight-morning.mp3', duration: 200 },
    { title: '나른한 오후', file: 'lazy-afternoon.mp3', duration: 187 },
    { title: '오후 햇살', file: 'afternoon-sunlight.mp3', duration: 185 }
  ];

  var STORE_KEY = 'smp:v1:prefs';
  var POS_KEY = 'smp:v1:pos';

  if (!document.body) {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    var script = document.currentScript || document.querySelector('script[src*="player.js"]');
    var audioBase = new URL('../audio/', (script && script.src) || location.href).href;

    /* ---------- 아이콘 ---------- */
    var ICONS = {
      play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
      pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.8" y="5.5" width="3.8" height="13" rx="1"/><rect x="13.4" y="5.5" width="3.8" height="13" rx="1"/></svg>',
      prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 6h2.2v12H6.5z"/><path d="M18.5 6v12l-8.4-6z"/></svg>',
      next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.3 6h2.2v12h-2.2z"/><path d="M5.5 6l8.4 6-8.4 6z"/></svg>',
      note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/></svg>',
      list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
      down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>',
      volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.3h3.4L11.6 6v12l-4.2-3.3H4z" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.7 6.8a7.5 7.5 0 0 1 0 10.4"/></g></svg>',
      muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.3h3.4L11.6 6v12l-4.2-3.3H4z" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15.2 9.4l5 5.2M20.2 9.4l-5 5.2"/></g></svg>'
    };

    /* ---------- 상태 ---------- */
    var prefs = loadPrefs() || {};
    var state = {
      index: 0,
      playing: false,
      playlistOpen: false,
      collapsed: prefs.collapsed === true,
      volume: typeof prefs.volume === 'number' ? clamp(prefs.volume, 0, 1) : 0.8,
      muted: !!prefs.muted,
      seeking: false,
      pendingSeek: 0
    };

    var lastPosSave = 0;

    var audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = state.volume;
    audio.muted = state.muted;
    if (TRACKS.length === 1) audio.loop = true;

    /* ---------- 화면 뼈대 ---------- */
    var wrap = document.createElement('div');
    wrap.className = 'smp';
    wrap.id = 'smp';
    wrap.innerHTML =
      '<section class="smp-panel" id="smp-panel" role="region" aria-label="미니 음악 플레이어">' +
        '<div class="smp-head">' +
          '<span class="smp-disc" aria-hidden="true">' + ICONS.note + '</span>' +
          '<div class="smp-meta">' +
            '<p class="smp-title"></p>' +
            '<p class="smp-credit"></p>' +
          '</div>' +
          '<button type="button" class="smp-icon-btn smp-list-btn" aria-label="플레이리스트 열기" aria-expanded="false" aria-controls="smp-list" title="플레이리스트">' + ICONS.list + '</button>' +
          '<button type="button" class="smp-icon-btn smp-min-btn" aria-label="플레이어 접기" title="접기">' + ICONS.down + '</button>' +
        '</div>' +
        '<div class="smp-progress">' +
          '<input type="range" class="smp-seek" min="0" max="208" step="0.1" value="0" aria-label="재생 위치">' +
        '</div>' +
        '<div class="smp-times"><span class="smp-cur">0:00</span><span class="smp-dur">0:00</span></div>' +
        '<div class="smp-controls">' +
          '<div class="smp-vol">' +
            '<button type="button" class="smp-icon-btn smp-mute" aria-label="음소거" aria-pressed="false" title="음소거">' + ICONS.volume + '</button>' +
            '<input type="range" class="smp-volume" min="0" max="100" step="1" value="80" aria-label="볼륨">' +
          '</div>' +
          '<div class="smp-transport">' +
            '<button type="button" class="smp-icon-btn smp-prev" aria-label="이전 곡" title="이전 곡">' + ICONS.prev + '</button>' +
            '<button type="button" class="smp-play" aria-label="재생" title="재생">' + ICONS.play + '</button>' +
            '<button type="button" class="smp-icon-btn smp-next" aria-label="다음 곡" title="다음 곡">' + ICONS.next + '</button>' +
          '</div>' +
          '<div class="smp-balance" aria-hidden="true"></div>' +
        '</div>' +
        '<div class="smp-list" id="smp-list" hidden>' +
          '<ol class="smp-tracks"></ol>' +
          '<p class="smp-note">이 플레이어의 연주곡은 AI가 생성한 음악입니다.</p>' +
        '</div>' +
      '</section>' +
      '<button type="button" class="smp-fab" aria-label="음악 플레이어 열기" aria-expanded="true" aria-controls="smp-panel" title="음악 플레이어">' + ICONS.note + '</button>';
    document.body.appendChild(wrap);

    var $ = function (sel) { return wrap.querySelector(sel); };
    var panel = $('#smp-panel');
    var fab = $('.smp-fab');
    var titleEl = $('.smp-title');
    var creditEl = $('.smp-credit');
    var listBtn = $('.smp-list-btn');
    var minBtn = $('.smp-min-btn');
    var seek = $('.smp-seek');
    var curEl = $('.smp-cur');
    var durEl = $('.smp-dur');
    var muteBtn = $('.smp-mute');
    var volSlider = $('.smp-volume');
    var prevBtn = $('.smp-prev');
    var nextBtn = $('.smp-next');
    var playBtn = $('.smp-play');
    var listEl = $('#smp-list');
    var tracksEl = $('.smp-tracks');

    /* ---------- 곡 목록 만들기 ---------- */
    TRACKS.forEach(function (t, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'smp-track';
      b.innerHTML =
        '<span class="smp-no">' + (i + 1) + '</span>' +
        '<span class="smp-track-meta">' +
          '<span class="smp-track-title"></span>' +
          '<span class="smp-track-credit"></span>' +
        '</span>';
      b.querySelector('.smp-track-title').textContent = t.title || '제목 없음';
      b.querySelector('.smp-track-credit').textContent = t.credit || DEFAULT_CREDIT;
      b.addEventListener('click', function () {
        if (i === state.index) {
          if (audio.paused) playAudio(); else audio.pause();
        } else {
          loadTrack(i, true);
        }
      });
      li.appendChild(b);
      tracksEl.appendChild(li);
    });

    /* ---------- 도우미 ---------- */
    function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }

    function fmt(sec) {
      if (!isFinite(sec) || sec < 0) sec = 0;
      sec = Math.floor(sec);
      var m = Math.floor(sec / 60);
      var s = sec % 60;
      return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function getDuration() {
      if (isFinite(audio.duration) && audio.duration > 0) return audio.duration;
      var t = TRACKS[state.index];
      return t && t.duration ? Number(t.duration) : 0;
    }

    function trackSrc(i) { return audioBase + TRACKS[i].file; }

    /* ---------- 그리기 ---------- */
    function updatePlayUI() {
      playBtn.innerHTML = state.playing ? ICONS.pause : ICONS.play;
      playBtn.setAttribute('aria-label', state.playing ? '일시정지' : '재생');
      playBtn.title = state.playing ? '일시정지' : '재생';
      wrap.classList.toggle('is-playing', state.playing);
      fab.classList.toggle('is-playing', state.playing);
      fab.setAttribute('aria-label', state.playing ? '음악 플레이어 열기 (재생 중)' : '음악 플레이어 열기');
    }

    function updateMuteUI() {
      var silent = state.muted || state.volume === 0;
      muteBtn.innerHTML = silent ? ICONS.muted : ICONS.volume;
      muteBtn.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      muteBtn.setAttribute('aria-label', state.muted ? '음소거 해제' : '음소거');
      muteBtn.title = state.muted ? '음소거 해제' : '음소거';
      muteBtn.classList.toggle('is-on', silent);
      volSlider.style.setProperty('--vfill', (state.volume * 100).toFixed(1) + '%');
      volSlider.value = String(Math.round(state.volume * 100));
    }

    function updateTrackUI() {
      var t = TRACKS[state.index];
      titleEl.textContent = t.title || '제목 없음';
      creditEl.textContent = t.credit || DEFAULT_CREDIT;

      var items = tracksEl.querySelectorAll('.smp-track');
      for (var n = 0; n < items.length; n++) {
        var on = n === state.index;
        items[n].classList.toggle('is-active', on);
        if (on) items[n].setAttribute('aria-current', 'true');
        else items[n].removeAttribute('aria-current');
      }

      var dur = getDuration();
      durEl.textContent = fmt(dur);
      seek.max = String(dur || 100);

      var single = TRACKS.length < 2;
      prevBtn.disabled = single;
      nextBtn.disabled = single;
    }

    function updateTimeUI(t) {
      var dur = getDuration();
      if (!state.seeking) {
        seek.value = String(Math.min(t, dur || t));
        seek.style.setProperty('--fill', dur ? (100 * Math.min(t, dur) / dur).toFixed(3) + '%' : '0%');
      }
      curEl.textContent = fmt(t);
    }

    /* ---------- 저장 ---------- */
    function loadPrefs() {
      try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
    }
    function savePrefs() {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({
          collapsed: state.collapsed,
          volume: state.volume,
          muted: state.muted
        }));
      } catch (e) {}
    }
    function loadPos() {
      try { return JSON.parse(sessionStorage.getItem(POS_KEY) || 'null'); } catch (e) { return null; }
    }
    function savePos() {
      try {
        sessionStorage.setItem(POS_KEY, JSON.stringify({ i: state.index, t: audio.currentTime || 0 }));
      } catch (e) {}
    }

    /* ---------- 동작 ---------- */
    function playAudio() {
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () { updatePlayUI(); });
      }
    }

    function loadTrack(i, autoplay) {
      state.index = clamp(i, 0, TRACKS.length - 1);
      state.pendingSeek = 0;
      audio.src = trackSrc(state.index);
      audio.load();
      updateTrackUI();
      updateTimeUI(0);
      if (autoplay) playAudio();
    }

    function skip(dir) {
      if (TRACKS.length < 2) return;
      var wasPlaying = !audio.paused;
      loadTrack((state.index + dir + TRACKS.length) % TRACKS.length, wasPlaying);
    }

    function applyVolume(v) {
      v = clamp(v, 0, 1);
      state.volume = v;
      audio.volume = v;
      if (v > 0 && state.muted) {
        state.muted = false;
        audio.muted = false;
      }
      updateMuteUI();
      savePrefs();
    }

    function setCollapsed(c) {
      state.collapsed = c;
      panel.hidden = c;
      fab.hidden = !c;
      fab.setAttribute('aria-expanded', c ? 'false' : 'true');
      savePrefs();
    }

    function setPlaylistOpen(open) {
      state.playlistOpen = open;
      listEl.hidden = !open;
      listBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      listBtn.classList.toggle('is-on', open);
    }

    /* ---------- 이벤트 ---------- */
    playBtn.addEventListener('click', function () {
      if (audio.paused) playAudio(); else audio.pause();
    });
    prevBtn.addEventListener('click', function () { skip(-1); });
    nextBtn.addEventListener('click', function () { skip(1); });

    seek.addEventListener('input', function () {
      state.seeking = true;
      var v = Number(seek.value);
      var dur = getDuration();
      seek.style.setProperty('--fill', dur ? (100 * v / dur).toFixed(3) + '%' : '0%');
      curEl.textContent = fmt(v);
      try { if (audio.readyState >= 1) audio.currentTime = v; } catch (e) {}
    });
    seek.addEventListener('change', function () {
      state.seeking = false;
      updateTimeUI(audio.currentTime);
    });

    volSlider.addEventListener('input', function () {
      applyVolume(Number(volSlider.value) / 100);
    });
    muteBtn.addEventListener('click', function () {
      state.muted = !state.muted;
      audio.muted = state.muted;
      if (!state.muted && state.volume === 0) applyVolume(0.6);
      updateMuteUI();
      savePrefs();
    });

    listBtn.addEventListener('click', function () { setPlaylistOpen(!state.playlistOpen); });
    minBtn.addEventListener('click', function () { setCollapsed(true); });
    fab.addEventListener('click', function () { setCollapsed(false); });
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.playlistOpen) setPlaylistOpen(false);
    });

    audio.addEventListener('play', function () {
      state.playing = true;
      updatePlayUI();
    });
    audio.addEventListener('pause', function () {
      state.playing = false;
      updatePlayUI();
      savePos();
    });
    audio.addEventListener('timeupdate', function () {
      if (!state.seeking) updateTimeUI(audio.currentTime);
      var now = Date.now();
      if (now - lastPosSave > 2000) { lastPosSave = now; savePos(); }
    });
    audio.addEventListener('loadedmetadata', function () {
      applyPendingSeek();
      updateTrackUI();
      updateTimeUI(audio.currentTime || state.pendingSeek || 0);
    });
    audio.addEventListener('durationchange', function () {
      if (audio.readyState >= 1) { updateTrackUI(); }
    });
    audio.addEventListener('ended', function () {
      if (TRACKS.length > 1) loadTrack((state.index + 1) % TRACKS.length, true);
    });
    audio.addEventListener('error', function () {
      creditEl.textContent = '음원을 불러오지 못했어요';
    });
    window.addEventListener('pagehide', savePos);

    function applyPendingSeek() {
      var t = state.pendingSeek;
      state.pendingSeek = 0;
      if (!(t > 0)) return;
      if (isFinite(audio.duration) && audio.duration > 0 && t < audio.duration - 1) {
        try { audio.currentTime = t; } catch (e) {}
      } else {
        try { audio.currentTime = 0; } catch (e) {}
        updateTimeUI(0);
      }
    }

    /* ---------- 시작 ---------- */
    var saved = loadPos();
    var startIndex = 0;
    var startTime = 0;
    if (saved && typeof saved.i === 'number' && saved.i >= 0 && saved.i < TRACKS.length) {
      startIndex = saved.i;
      if (typeof saved.t === 'number' && isFinite(saved.t) && saved.t > 1) startTime = saved.t;
    }

    state.index = startIndex;
    state.pendingSeek = startTime;
    audio.src = trackSrc(startIndex);

    setCollapsed(state.collapsed);
    setPlaylistOpen(false);
    updatePlayUI();
    updateMuteUI();
    updateTrackUI();
    updateTimeUI(startTime);
    if (audio.readyState >= 1) applyPendingSeek();
  }
})();
