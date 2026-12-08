(function (global) {
  'use strict';

  const XmasStudio = (global.XmasStudio = global.XmasStudio || {});
  const { catalog, sound, TreeRenderer } = XmasStudio;

  const STORAGE_KEY = 'xmas_tree_studio_draft_v3';

  function encodeStateToHash(state) {
    const compact = {
      t: state.treeStyle,
      p: state.topper,
      sc: state.snowCoat,
      st: state.stand,
      gf: state.showGifts ? 1 : 0,
      sw: state.sway ? 1 : 0,
      lc: state.lightColor,
      lp: state.lightPattern,
      ga: state.garland,
      bg: state.background,
      sl: state.snowLevel,
      wl: typeof state.windLevel === 'number' ? state.windLevel : 0,
      ff: state.fireflies ? 1 : 0,
      sg: state.showGreeting ? 1 : 0,
      gt: state.greetingTitle,
      gb: state.greetingBody,
      gn: state.greetingFrom,
      o: state.ornaments.map((o) => [
        o.type,
        Math.round(o.nx * 1000) / 1000,
        Math.round(o.ny * 1000) / 1000,
        Math.round((o.scale || 1) * 100) / 100,
        Math.round(o.angle || 0)
      ])
    };
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeStateFromHash(encoded) {
    try {
      let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const json = new TextDecoder().decode(bytes);
      const c = JSON.parse(json);
      if (!c || typeof c !== 'object') return null;
      return {
        treeStyle: c.t || 'classic',
        topper: c.p || 'star',
        snowCoat: typeof c.sc === 'number' ? c.sc : 1,
        stand: c.st || 'pot',
        showGifts: c.gf !== 0,
        sway: c.sw !== 0,
        lightColor: c.lc || 'warm',
        lightPattern: c.lp || 'twinkle',
        garland: c.ga || 'gold_ribbon',
        background: c.bg || 'starry',
        snowLevel: typeof c.sl === 'number' ? c.sl : 2,
        windLevel: typeof c.wl === 'number' ? c.wl : 0,
        fireflies: c.ff !== 0,
        showGreeting: c.sg !== 0,
        greetingTitle: typeof c.gt === 'string' ? c.gt : 'Merry Christmas',
        greetingBody: typeof c.gb === 'string' ? c.gb : '',
        greetingFrom: typeof c.gn === 'string' ? c.gn : '',
        ornaments: Array.isArray(c.o)
          ? c.o.map((arr, idx) => ({
              id: 'o_' + idx + '_' + Math.random().toString(36).slice(2, 6),
              type: arr[0] || 'bauble_red',
              nx: Number(arr[1]) || 0,
              ny: Number(arr[2]) || 0.5,
              scale: Number(arr[3]) || 1,
              angle: Number(arr[4]) || 0
            }))
          : []
      };
    } catch (err) {
      return null;
    }
  }

  function createDefaultState() {
    const preset = catalog.PRESETS[0].config;
    return {
      treeStyle: preset.treeStyle,
      topper: preset.topper,
      snowCoat: preset.snowCoat,
      stand: preset.stand,
      showGifts: preset.showGifts,
      sway: true,
      lightColor: preset.lightColor,
      lightPattern: preset.lightPattern,
      garland: preset.garland,
      background: preset.background,
      snowLevel: preset.snowLevel,
      windLevel: 0,
      fireflies: preset.fireflies,
      showGreeting: true,
      greetingTitle: 'Merry Christmas',
      greetingBody: '愿星光与初雪都落在你身旁，冬日温暖，平安喜乐 ✨',
      greetingFrom: '来自你的朋友',
      ornaments: catalog.generateBalancedOrnaments(preset.ornamentPool, preset.treeStyle, 20)
    };
  }

  class AppController {
    constructor() {
      this.renderer = new TreeRenderer();
      this.canvas = document.getElementById('treeCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.stageArea = document.getElementById('stageArea');
      this.appShell = document.getElementById('app');

      this.state = createDefaultState();
      this.history = [];
      this.redoStack = [];
      this.activeOrnamentType = 'snowglobe';
      this.defaultOrnScale = 1.0;
      this.selectedOrnamentId = null;
      this.hoveredOrnamentId = null;
      this.cardMode = false;
      this.panelCollapsed = false;
      this.lightsMasterOn = true;

      // Dragging & brushing state
      this.draggingOrn = null;
      this.dragMoved = false;
      this.dragOffsetX = 0;
      this.dragOffsetY = 0;
      this.lastPointerX = null;
      this.lastPointerY = null;
      this.lastPointerTime = 0;
      this.pointerDownPos = null;
      this.pointerSwiped = false;
      this.isRecordingVideo = false;
      this.lastMetrics = null;
      this.lastRenderTime = 0;

      this.toastTimer = null;
      this.lastFrameTime = performance.now();

      this.init();
    }

    init() {
      const openedFromShare = this.loadInitialState();
      this.buildDynamicUI();
      this.bindEvents();
      this.syncUIFromState();
      this.resizeCanvas();

      if (openedFromShare) {
        this.setCardMode(true);
        this.showToast('🎁 收到一份来自朋友的动态圣诞树贺卡！');
      }

      requestAnimationFrame((t) => this.loop(t));
    }

    loadInitialState() {
      const hash = global.location.hash || '';
      const match = hash.match(/tree=([A-Za-z0-9\-_]+)/);
      if (match && match[1]) {
        const decoded = decodeStateFromHash(match[1]);
        if (decoded) {
          this.state = decoded;
          return true;
        }
      }
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.treeStyle && Array.isArray(parsed.ornaments)) {
            this.state = Object.assign(createDefaultState(), parsed);
          }
        }
      } catch (e) {}
      return false;
    }

    saveDraft() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (e) {}
    }

    pushHistory() {
      this.history.push(JSON.stringify(this.state));
      if (this.history.length > 40) this.history.shift();
      this.redoStack.length = 0;
      this.updateHistoryButtons();
      this.saveDraft();
    }

    undo() {
      if (!this.history.length) return;
      this.redoStack.push(JSON.stringify(this.state));
      this.state = JSON.parse(this.history.pop());
      this.selectedOrnamentId = null;
      this.syncUIFromState();
      this.updateHistoryButtons();
      this.saveDraft();
      sound.playSoftPop();
    }

    redo() {
      if (!this.redoStack.length) return;
      this.history.push(JSON.stringify(this.state));
      this.state = JSON.parse(this.redoStack.pop());
      this.selectedOrnamentId = null;
      this.syncUIFromState();
      this.updateHistoryButtons();
      this.saveDraft();
      sound.playSoftPop();
    }

    updateHistoryButtons() {
      document.getElementById('btnUndo').disabled = this.history.length === 0;
      document.getElementById('btnRedo').disabled = this.redoStack.length === 0;
    }

    buildDynamicUI() {
      // 1. Presets
      const presetGrid = document.getElementById('presetGrid');
      presetGrid.innerHTML = '';
      for (const p of catalog.PRESETS) {
        const btn = document.createElement('button');
        btn.className = 'preset-card';
        btn.innerHTML = `
          <div class="preset-swatch" style="background:${p.swatch}">${p.emoji}</div>
          <div class="preset-info">
            <strong>${p.name}</strong>
            <small>${p.desc}</small>
          </div>
        `;
        btn.addEventListener('click', () => this.applyPreset(p));
        presetGrid.appendChild(btn);
      }

      // 2. Tree Styles
      const treeStyleGrid = document.getElementById('treeStyleGrid');
      treeStyleGrid.innerHTML = '';
      for (const t of catalog.TREE_STYLES) {
        const btn = document.createElement('button');
        btn.className = 'opt-card';
        btn.dataset.treeStyle = t.id;
        btn.innerHTML = `
          <div class="opt-swatch" style="background:${t.swatch}">${t.emoji}</div>
          <div class="opt-title">${t.name}</div>
          <div class="opt-sub">${t.sub}</div>
        `;
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.treeStyle = t.id;
          this.syncUIFromState();
          sound.playPlaceChime();
        });
        treeStyleGrid.appendChild(btn);
      }

      // 3. Toppers
      const topperGrid = document.getElementById('topperGrid');
      topperGrid.innerHTML = '';
      for (const tp of catalog.TOPPERS) {
        const btn = document.createElement('button');
        btn.className = 'opt-card';
        btn.dataset.topper = tp.id;
        btn.innerHTML = `
          <div style="font-size:22px;line-height:1">${tp.emoji}</div>
          <div class="opt-title">${tp.name}</div>
        `;
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.topper = tp.id;
          this.syncUIFromState();
          if (this.lastMetrics) {
            this.renderer.spawnSparkles(this.lastMetrics.cx, this.lastMetrics.topY, 18);
          }
          sound.playPlaceChime();
        });
        topperGrid.appendChild(btn);
      }

      // 4. 22 Ornament Thumbnails
      const ornPalette = document.getElementById('ornamentPalette');
      ornPalette.innerHTML = '';
      for (const orn of catalog.ORNAMENTS) {
        const btn = document.createElement('button');
        btn.className = 'orn-item';
        btn.dataset.ornType = orn.id;

        const thumb = document.createElement('canvas');
        thumb.className = 'orn-preview-canvas';
        thumb.width = 76;
        thumb.height = 76;
        const tctx = thumb.getContext('2d');
        tctx.save();
        tctx.translate(38, 42);
        this.renderer.drawOrnament(tctx, orn.id, 23, 0.4, null);
        tctx.restore();

        const lbl = document.createElement('span');
        lbl.className = 'orn-label';
        lbl.textContent = orn.name;

        btn.appendChild(thumb);
        btn.appendChild(lbl);
        btn.addEventListener('click', () => {
          this.activeOrnamentType = orn.id;
          this.syncOrnamentPaletteSelection();
          this.showToast(`已选择「${orn.name}」，点击树身即可挂上`);
        });
        ornPalette.appendChild(btn);
      }
      this.syncOrnamentPaletteSelection();

      // 5. Light Colors
      const lightColorGrid = document.getElementById('lightColorGrid');
      lightColorGrid.innerHTML = '';
      for (const lc of catalog.LIGHT_COLORS) {
        const btn = document.createElement('button');
        btn.className = 'opt-card row-card';
        btn.dataset.lightColor = lc.id;
        btn.innerHTML = `
          <div class="opt-swatch" style="background:${lc.swatch}"></div>
          <div>
            <div class="opt-title">${lc.name}</div>
            <div class="opt-sub">${lc.sub}</div>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.lightColor = lc.id;
          if (lc.id !== 'off' && !this.lightsMasterOn) {
            this.toggleMasterLights(true);
          }
          this.syncUIFromState();
          sound.playPlaceChime();
        });
        lightColorGrid.appendChild(btn);
      }

      // 6. Light Patterns
      const lightPatternGrid = document.getElementById('lightPatternGrid');
      lightPatternGrid.innerHTML = '';
      for (const lp of catalog.LIGHT_PATTERNS) {
        const btn = document.createElement('button');
        btn.className = 'opt-card';
        btn.dataset.lightPattern = lp.id;
        btn.innerHTML = `
          <div class="opt-title">${lp.name}</div>
          <div class="opt-sub">${lp.sub}</div>
        `;
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.lightPattern = lp.id;
          this.syncUIFromState();
          sound.playSoftPop();
        });
        lightPatternGrid.appendChild(btn);
      }

      // 7. Garlands
      const garlandGrid = document.getElementById('garlandGrid');
      garlandGrid.innerHTML = '';
      for (const ga of catalog.GARLANDS) {
        const btn = document.createElement('button');
        btn.className = 'opt-card row-card';
        btn.dataset.garland = ga.id;
        btn.innerHTML = `
          <div class="opt-swatch" style="background:${ga.swatch};width:26px;height:26px;border-radius:8px;"></div>
          <div class="opt-title">${ga.name}</div>
        `;
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.garland = ga.id;
          this.syncUIFromState();
          sound.playPlaceChime();
        });
        garlandGrid.appendChild(btn);
      }

      // 8. Backgrounds
      const bgGrid = document.getElementById('bgGrid');
      bgGrid.innerHTML = '';
      for (const bg of catalog.BACKGROUNDS) {
        const btn = document.createElement('button');
        btn.className = 'opt-card row-card';
        btn.dataset.bg = bg.id;
        btn.innerHTML = `
          <div class="opt-swatch" style="background:${bg.swatch}">${bg.emoji}</div>
          <div>
            <div class="opt-title">${bg.name}</div>
            <div class="opt-sub">${bg.sub}</div>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.background = bg.id;
          this.syncUIFromState();
          sound.playPlaceChime();
        });
        bgGrid.appendChild(btn);
      }
    }

    applyPreset(preset) {
      this.pushHistory();
      const cfg = preset.config;
      this.state.treeStyle = cfg.treeStyle;
      this.state.topper = cfg.topper;
      this.state.snowCoat = cfg.snowCoat;
      this.state.stand = cfg.stand;
      this.state.showGifts = cfg.showGifts;
      this.state.lightColor = cfg.lightColor;
      this.state.lightPattern = cfg.lightPattern;
      this.state.garland = cfg.garland;
      this.state.background = cfg.background;
      this.state.snowLevel = cfg.snowLevel;
      this.state.fireflies = cfg.fireflies;
      this.state.ornaments = catalog.generateBalancedOrnaments(cfg.ornamentPool, cfg.treeStyle, 20);
      this.selectedOrnamentId = null;
      if (!this.lightsMasterOn) this.toggleMasterLights(true);
      this.syncUIFromState();
      this.saveDraft();
      this.renderer.spawnSnowburst(this.stageArea.clientWidth, this.stageArea.clientHeight);
      for (const o of this.state.ornaments) {
        this.renderer.triggerOrnamentSwing(o.id, (Math.random() - 0.5) * 3.2);
      }
      sound.playMagicShimmer();
      this.showToast(`✨ 已应用「${preset.name}」主题`);
    }

    autoDecorate() {
      this.pushHistory();
      const pools = {
        classic: ['bauble_red', 'bauble_gold', 'candle', 'reindeer', 'snowglobe', 'bell', 'gingerbread', 'candy_cane', 'bow_red', 'teddy', 'holly', 'gift'],
        frosted: ['snowglobe', 'bauble_blue', 'snowflake', 'angel', 'locket', 'snowman', 'star_mini', 'bauble_gold', 'bell'],
        blush: ['bauble_pink', 'snowglobe', 'angel', 'teddy', 'bauble_gold', 'candy_cane', 'snowflake', 'bow_red', 'gift'],
        nordic: ['candle', 'teddy', 'pinecone', 'gingerbread', 'reindeer', 'bauble_red', 'bell', 'stocking', 'holly'],
        goldwire: ['locket', 'angel', 'bauble_gold', 'candle', 'star_mini', 'bell', 'bauble_emerald', 'snowglobe']
      };
      const pool = pools[this.state.treeStyle] || pools.classic;
      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      this.state.ornaments = catalog.generateBalancedOrnaments(shuffled, this.state.treeStyle, 20);
      this.selectedOrnamentId = null;
      this.syncUIFromState();
      this.saveDraft();
      for (const o of this.state.ornaments) {
        this.renderer.triggerOrnamentSwing(o.id, (Math.random() - 0.5) * 3.5);
      }
      if (this.lastMetrics) {
        this.renderer.spawnSparkles(this.lastMetrics.cx, this.lastMetrics.topY + this.lastMetrics.treeH * 0.45, 28);
      }
      sound.playMagicShimmer();
      this.showToast('✨ 已为你智能搭配全新立体挂饰！');
    }

    toggleMasterLights(forceState) {
      this.lightsMasterOn = typeof forceState === 'boolean' ? forceState : !this.lightsMasterOn;
      this.renderer.setMasterLights(this.lightsMasterOn);
      const btn = document.getElementById('btnToggleLights');
      btn.classList.toggle('active', this.lightsMasterOn);
      btn.innerHTML = this.lightsMasterOn ? '<span>💡</span><span>熄灯</span>' : '<span>✨</span><span>点亮全树</span>';
      if (this.lastMetrics && this.lightsMasterOn) {
        this.renderer.spawnSparkles(this.lastMetrics.cx, this.lastMetrics.topY, 22);
      }
      sound.playLightCascade(this.lightsMasterOn);
      this.showToast(this.lightsMasterOn ? '✨ 圣诞树灯光已逐层点亮！' : '🌙 已关闭全树灯光，享受静谧雪夜');
    }

    toggleSidebarCollapse() {
      this.panelCollapsed = !this.panelCollapsed;
      this.appShell.classList.toggle('panel-collapsed', this.panelCollapsed);
      document.getElementById('collapseGlyph').textContent = this.panelCollapsed ? '◨' : '◧';
      document.getElementById('collapseLabel').textContent = this.panelCollapsed ? '展开工坊' : '收起面板';
      requestAnimationFrame(() => this.resizeCanvas());
    }

    syncOrnamentPaletteSelection() {
      document.querySelectorAll('.orn-item').forEach((el) => {
        el.classList.toggle('active', el.dataset.ornType === this.activeOrnamentType);
      });
    }

    syncUIFromState() {
      document.querySelectorAll('[data-tree-style]').forEach((el) => {
        el.classList.toggle('active', el.dataset.treeStyle === this.state.treeStyle);
      });
      document.querySelectorAll('[data-topper]').forEach((el) => {
        el.classList.toggle('active', el.dataset.topper === this.state.topper);
      });
      document.querySelectorAll('[data-light-color]').forEach((el) => {
        el.classList.toggle('active', el.dataset.lightColor === this.state.lightColor);
      });
      document.querySelectorAll('[data-light-pattern]').forEach((el) => {
        el.classList.toggle('active', el.dataset.lightPattern === this.state.lightPattern);
      });
      document.querySelectorAll('[data-garland]').forEach((el) => {
        el.classList.toggle('active', el.dataset.garland === this.state.garland);
      });
      document.querySelectorAll('[data-bg]').forEach((el) => {
        el.classList.toggle('active', el.dataset.bg === this.state.background);
      });

      document.querySelectorAll('#snowCoatControl button').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.val) === this.state.snowCoat);
      });
      document.querySelectorAll('#standControl button').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.val === this.state.stand);
      });
      document.querySelectorAll('#snowLevelControl button').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.val) === this.state.snowLevel);
      });
      document.querySelectorAll('#windLevelControl button').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.val) === (this.state.windLevel ?? 0));
      });
      this.renderer.setWindLevel(this.state.windLevel ?? 0);

      document.getElementById('toggleGifts').checked = this.state.showGifts;
      document.getElementById('toggleSway').checked = this.state.sway;
      document.getElementById('toggleFireflies').checked = this.state.fireflies;
      document.getElementById('toggleGreeting').checked = this.state.showGreeting;
      document.getElementById('inputGreetingTitle').value = this.state.greetingTitle;
      document.getElementById('inputGreetingBody').value = this.state.greetingBody;
      document.getElementById('inputGreetingFrom').value = this.state.greetingFrom;
      document.getElementById('ornamentCount').textContent = String(this.state.ornaments.length);

      this.syncInspector();
    }

    syncInspector() {
      const inspector = document.getElementById('ornamentInspector');
      const orn = this.state.ornaments.find((o) => o.id === this.selectedOrnamentId);
      if (!orn || this.cardMode) {
        inspector.classList.add('hidden');
        return;
      }
      inspector.classList.remove('hidden');
      const meta = catalog.ORNAMENTS.find((item) => item.id === orn.type);
      document.getElementById('selectedOrnamentName').textContent = meta ? `已选中：${meta.name}` : '已选中挂饰';
      document.getElementById('ornScaleSlider').value = String(orn.scale || 1);
      document.getElementById('ornAngleSlider').value = String(orn.angle || 0);
    }

    bindEvents() {
      // Tab switching
      document.querySelectorAll('.tab-btn').forEach((tab) => {
        tab.addEventListener('click', () => {
          const target = tab.dataset.tab;
          document.querySelectorAll('.tab-btn').forEach((t) => {
            t.classList.toggle('active', t === tab);
            t.setAttribute('aria-selected', String(t === tab));
          });
          document.querySelectorAll('.tab-pane').forEach((pane) => {
            pane.classList.toggle('active', pane.id === 'tab-' + target);
          });
        });
      });

      // Top bar & Easter Egg controls
      document.getElementById('btnUndo').addEventListener('click', () => this.undo());
      document.getElementById('btnRedo').addEventListener('click', () => this.redo());
      document.getElementById('btnAutoDecorate').addEventListener('click', () => this.autoDecorate());
      document.getElementById('btnQuickMagic').addEventListener('click', () => this.autoDecorate());
      document.getElementById('btnQuickSnowburst').addEventListener('click', () => {
        this.renderer.spawnSnowburst(this.stageArea.clientWidth, this.stageArea.clientHeight);
        sound.playMagicShimmer();
      });

      document.getElementById('btnTogglePanel').addEventListener('click', () => this.toggleSidebarCollapse());
      document.getElementById('btnToggleLights').addEventListener('click', () => this.toggleMasterLights());
      document.getElementById('btnShakeTree').addEventListener('click', () => {
        this.renderer.triggerTreeShake(
          this.stageArea.clientWidth,
          this.stageArea.clientHeight,
          this.lastMetrics,
          this.state.ornaments,
          this.lastRenderTime
        );
        sound.playShakeBells();
        this.showToast('❄️ 轻轻摇晃圣诞树，枝头积雪与彩带随物理弹性律动！');
      });
      document.getElementById('btnGustWind').addEventListener('click', () => {
        this.renderer.triggerGust(this.state.ornaments);
        sound.playMagicShimmer();
        this.showToast('🌬️ 一阵冬日强风吹过，雪花、炊烟与彩带随风飞扬！');
      });
      document.getElementById('btnWishStar').addEventListener('click', () => {
        this.renderer.spawnShootingStar(this.stageArea.clientWidth, this.stageArea.clientHeight);
        sound.playWishStar();
        this.showToast('🌠 许下心愿吧，一颗冬夜流星正划过天际！');
      });

      document.getElementById('btnClearOrnaments').addEventListener('click', () => {
        if (!this.state.ornaments.length) return;
        this.pushHistory();
        this.state.ornaments = [];
        this.selectedOrnamentId = null;
        this.syncUIFromState();
        this.saveDraft();
        sound.playSoftPop();
        this.showToast('已清空所有挂饰，可以自由重新装扮');
      });

      // Multi-track music box controls
      const toggleMusicHandler = () => {
        const playing = sound.toggleMusic();
        document.getElementById('musicIcon').textContent = playing ? '🎵' : '🔇';
        document.getElementById('btnMusic').classList.toggle('active', playing);
        document.getElementById('cardMusicIcon').textContent = playing ? '⏸️' : '🎵';
        const trackName = sound.getCurrentTrack().name;
        this.showToast(playing ? `🎵 正在播放八音盒：《${trackName}》` : '🔇 音乐已暂停');
      };
      document.getElementById('btnMusic').addEventListener('click', toggleMusicHandler);
      document.getElementById('btnCardMusic').addEventListener('click', toggleMusicHandler);

      document.getElementById('musicTrackSelect').addEventListener('change', (e) => {
        sound.setTrack(e.target.value);
        if (!sound.musicPlaying) {
          toggleMusicHandler();
        } else {
          this.showToast(`🎵 已切换曲目：《${sound.getCurrentTrack().name}》`);
        }
      });

      document.getElementById('btnPreviewCard').addEventListener('click', () => this.setCardMode(true));
      document.getElementById('btnCardEdit').addEventListener('click', () => {
        this.setCardMode(false);
        this.showToast('✨ 已进入工坊模式，尽情创作你的圣诞树吧！');
      });

      document.getElementById('btnShare').addEventListener('click', () => this.openShareModal());
      document.getElementById('btnExport').addEventListener('click', () => this.openShareModal());
      document.getElementById('btnCardSave').addEventListener('click', () => this.openShareModal());

      // Share Modal buttons & live temporary claim link generation
      document.getElementById('btnCloseShareModal').addEventListener('click', () => {
        document.getElementById('shareModal').classList.add('hidden');
      });
      document.getElementById('shareModal').addEventListener('click', (e) => {
        if (e.target.id === 'shareModal') {
          document.getElementById('shareModal').classList.add('hidden');
        }
      });
      document.getElementById('btnCopyShareUrl').addEventListener('click', () => this.copyShareUrl());
      document.getElementById('btnCopyLanUrl').addEventListener('click', () => this.copyLanUrl());
      document.getElementById('btnRegenerateLink').addEventListener('click', () => this.generateTemporaryCardLink(true));
      document.getElementById('btnModalExport').addEventListener('click', () => {
        this.exportGreetingCardPng();
      });
      document.getElementById('btnDownloadDynamicHtml').addEventListener('click', () => {
        this.exportStandaloneDynamicHtml();
      });

      let syncDebounce = null;
      const syncModalGreeting = () => {
        this.state.greetingTitle = document.getElementById('modalGreetingTitle').value;
        this.state.greetingFrom = document.getElementById('modalGreetingFrom').value;
        this.state.greetingBody = document.getElementById('modalGreetingBody').value;
        this.state.showGreeting = true;
        document.getElementById('inputGreetingTitle').value = this.state.greetingTitle;
        document.getElementById('inputGreetingFrom').value = this.state.greetingFrom;
        document.getElementById('inputGreetingBody').value = this.state.greetingBody;
        document.getElementById('toggleGreeting').checked = true;
        this.saveDraft();
        if (syncDebounce) clearTimeout(syncDebounce);
        syncDebounce = setTimeout(() => this.generateTemporaryCardLink(false), 380);
      };
      document.getElementById('modalGreetingTitle').addEventListener('input', syncModalGreeting);
      document.getElementById('modalGreetingFrom').addEventListener('input', syncModalGreeting);
      document.getElementById('modalGreetingBody').addEventListener('input', syncModalGreeting);

      // Segmented controls & toggles
      document.querySelectorAll('#snowCoatControl button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.snowCoat = Number(btn.dataset.val);
          this.syncUIFromState();
          sound.playSoftPop();
        });
      });

      document.querySelectorAll('#standControl button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.stand = btn.dataset.val;
          this.syncUIFromState();
          sound.playSoftPop();
        });
      });

      document.querySelectorAll('#snowLevelControl button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.snowLevel = Number(btn.dataset.val);
          this.syncUIFromState();
          sound.playSoftPop();
        });
      });

      document.querySelectorAll('#windLevelControl button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.pushHistory();
          this.state.windLevel = Number(btn.dataset.val);
          this.syncUIFromState();
          sound.playSoftPop();
        });
      });

      document.getElementById('toggleGifts').addEventListener('change', (e) => {
        this.pushHistory();
        this.state.showGifts = e.target.checked;
        this.saveDraft();
      });
      document.getElementById('toggleSway').addEventListener('change', (e) => {
        this.state.sway = e.target.checked;
        this.saveDraft();
      });
      document.getElementById('toggleFireflies').addEventListener('change', (e) => {
        this.state.fireflies = e.target.checked;
        this.saveDraft();
      });
      document.getElementById('toggleSfx').addEventListener('change', (e) => {
        sound.sfxEnabled = e.target.checked;
      });
      document.getElementById('defaultOrnScale').addEventListener('input', (e) => {
        this.defaultOrnScale = Number(e.target.value);
      });

      // Greeting inputs
      document.getElementById('toggleGreeting').addEventListener('change', (e) => {
        this.state.showGreeting = e.target.checked;
        this.saveDraft();
      });
      document.getElementById('inputGreetingTitle').addEventListener('input', (e) => {
        this.state.greetingTitle = e.target.value;
        this.saveDraft();
      });
      document.getElementById('inputGreetingBody').addEventListener('input', (e) => {
        this.state.greetingBody = e.target.value;
        this.saveDraft();
      });
      document.getElementById('inputGreetingFrom').addEventListener('input', (e) => {
        this.state.greetingFrom = e.target.value;
        this.saveDraft();
      });
      document.querySelectorAll('.chip-btn').forEach((chip) => {
        chip.addEventListener('click', () => {
          this.state.greetingTitle = chip.dataset.title;
          this.state.greetingBody = chip.dataset.body;
          this.state.showGreeting = true;
          this.syncUIFromState();
          this.saveDraft();
          sound.playSoftPop();
        });
      });

      // Floating Ornament Inspector controls
      document.getElementById('btnDeselect').addEventListener('click', () => {
        this.selectedOrnamentId = null;
        this.syncInspector();
      });
      document.getElementById('ornScaleSlider').addEventListener('input', (e) => {
        const orn = this.state.ornaments.find((o) => o.id === this.selectedOrnamentId);
        if (orn) {
          orn.scale = Number(e.target.value);
          this.saveDraft();
        }
      });
      document.getElementById('ornAngleSlider').addEventListener('input', (e) => {
        const orn = this.state.ornaments.find((o) => o.id === this.selectedOrnamentId);
        if (orn) {
          orn.angle = Number(e.target.value);
          this.saveDraft();
        }
      });
      document.getElementById('btnDuplicateOrn').addEventListener('click', () => {
        const orn = this.state.ornaments.find((o) => o.id === this.selectedOrnamentId);
        if (!orn) return;
        this.pushHistory();
        const copy = Object.assign({}, orn, {
          id: 'o_' + Math.random().toString(36).slice(2, 9),
          nx: Math.min(0.4, orn.nx + 0.05),
          ny: Math.min(0.95, orn.ny + 0.04)
        });
        this.state.ornaments.push(copy);
        this.selectedOrnamentId = copy.id;
        this.renderer.triggerOrnamentSwing(copy.id, 3.0);
        this.syncUIFromState();
        sound.playPlaceChime();
      });
      document.getElementById('btnDeleteOrn').addEventListener('click', () => this.deleteSelectedOrnament());

      // Canvas pointer interactions + 2.5D parallax
      this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
      this.canvas.addEventListener('pointerleave', () => {
        this.renderer.setParallax(0, 0);
        this.lastPointerX = null;
        this.lastPointerY = null;
      });
      global.addEventListener('pointerup', (e) => this.onPointerUp(e));

      global.addEventListener('resize', () => this.resizeCanvas());
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => this.resizeCanvas()).observe(this.stageArea);
      }

      // Keyboard shortcuts
      global.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.redo();
          else this.undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          this.redo();
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          if (this.selectedOrnamentId && !this.cardMode) {
            e.preventDefault();
            this.deleteSelectedOrnament();
          }
        } else if (e.key === 'Escape') {
          if (this.cardMode) {
            this.setCardMode(false);
          } else {
            this.selectedOrnamentId = null;
            this.syncInspector();
          }
        }
      });
    }

    deleteSelectedOrnament() {
      if (!this.selectedOrnamentId) return;
      this.pushHistory();
      this.state.ornaments = this.state.ornaments.filter((o) => o.id !== this.selectedOrnamentId);
      this.selectedOrnamentId = null;
      this.syncUIFromState();
      this.saveDraft();
      sound.playSoftPop();
    }

    getCanvasCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        w: rect.width || 1,
        h: rect.height || 1
      };
    }

    hitTestTopper(x, y) {
      if (!this.lastMetrics) return false;
      const m = this.lastMetrics;
      const swayX = this.renderer.getTreeSwayAt(0, this.lastRenderTime);
      const tx = m.cx + swayX;
      const ty = m.topY - m.treeH * 0.015;
      const hitR = Math.max(28, m.treeH * 0.09);
      return Math.hypot(x - tx, y - ty) <= hitR;
    }

    hitTestOrnament(x, y) {
      if (!this.lastMetrics) return null;
      const m = this.lastMetrics;
      const baseR = m.treeH * 0.036;
      for (let i = this.state.ornaments.length - 1; i >= 0; i--) {
        const o = this.state.ornaments[i];
        const swayX = this.renderer.getTreeSwayAt(o.ny, this.lastRenderTime);
        const ox = m.cx + swayX + o.nx * m.treeH;
        const oy = m.topY + o.ny * m.treeH;
        const hitR = Math.max(20, baseR * (o.scale || 1) * 1.45);
        const dx = x - ox;
        const dy = y - oy;
        if (dx * dx + dy * dy <= hitR * hitR) {
          return { orn: o, ox, oy };
        }
      }
      return null;
    }

    isPointInsideTree(x, y) {
      if (!this.lastMetrics) return false;
      const m = this.lastMetrics;
      const ny = (y - m.topY) / m.treeH;
      if (ny < 0.06 || ny > 0.98) return false;
      const swayX = this.renderer.getTreeSwayAt(ny, this.lastRenderTime);
      const halfW = catalog.getTreeHalfWidth(ny, this.state.treeStyle) * m.treeH * 1.1;
      return Math.abs(x - (m.cx + swayX)) <= halfW;
    }

    onPointerDown(e) {
      const { x, y, w, h } = this.getCanvasCoords(e);
      this.pointerDownPos = { x, y };
      this.pointerSwiped = false;
      this.lastPointerX = x;
      this.lastPointerY = y;
      this.lastPointerTime = performance.now();

      // Clicking the Tree Topper toggles full-tree lights cascade!
      if (this.hitTestTopper(x, y)) {
        this.toggleMasterLights();
        return;
      }

      if (this.cardMode) {
        if (this.isPointInsideTree(x, y)) {
          this.renderer.triggerTreeShake(w, h, this.lastMetrics, this.state.ornaments, this.lastRenderTime);
          sound.playShakeBells();
        } else {
          this.renderer.spawnShootingStar(w, h, x, y);
          this.renderer.spawnSparkles(x, y, 16);
          sound.playWishStar();
        }
        return;
      }

      const hit = this.hitTestOrnament(x, y);
      if (hit) {
        this.pushHistory();
        this.selectedOrnamentId = hit.orn.id;
        this.draggingOrn = hit.orn;
        this.dragMoved = false;
        this.dragOffsetX = x - hit.ox;
        this.dragOffsetY = y - hit.oy;
        this.renderer.triggerOrnamentSwing(hit.orn.id, (Math.random() > 0.5 ? 1 : -1) * 2.2);
        this.canvas.classList.add('grabbing');
        this.syncInspector();
        return;
      }
      // Defer placing / wishing until pointerup so finger swipe-to-blow-wind on mobile doesn't accidentally place ornaments!
    }

    onPointerMove(e) {
      const { x, y, w, h } = this.getCanvasCoords(e);

      // Update gentle 2.5D parallax
      this.renderer.setParallax(((x / w) - 0.5) * 2, ((y / h) - 0.5) * 2);

      const nowMs = performance.now();
      const dtPtr = Math.max(0.008, (nowMs - this.lastPointerTime) / 1000);
      const moveDx = this.lastPointerX !== null ? x - this.lastPointerX : 0;
      const moveDy = this.lastPointerY !== null ? y - this.lastPointerY : 0;

      if (this.pointerDownPos && Math.hypot(x - this.pointerDownPos.x, y - this.pointerDownPos.y) > 12) {
        this.pointerSwiped = true;
      }

      // Mobile-first wind injection: touch drag OR mouse move injects smooth wind vortex wake!
      const isTouch = e.pointerType === 'touch';
      if (this.lastPointerX !== null && !this.draggingOrn && (!isTouch || this.pointerDownPos)) {
        const boost = isTouch ? 1.45 : 1.0;
        this.renderer.injectMouseWind(x, y, (moveDx / dtPtr) * boost, (moveDy / dtPtr) * boost);
      }
      this.lastPointerX = x;
      this.lastPointerY = y;
      this.lastPointerTime = nowMs;

      if (this.draggingOrn && this.lastMetrics) {
        const m = this.lastMetrics;
        const targetY = y - this.dragOffsetY;
        const ny = Number(((targetY - m.topY) / m.treeH).toFixed(4));
        const swayX = this.renderer.getTreeSwayAt(ny, this.lastRenderTime);
        const targetX = x - this.dragOffsetX;
        this.draggingOrn.nx = Number(((targetX - (m.cx + swayX)) / m.treeH).toFixed(4));
        this.draggingOrn.ny = ny;
        this.dragMoved = true;
        if (Math.abs(moveDx) > 1.5) {
          this.renderer.triggerOrnamentSwing(this.draggingOrn.id, -moveDx * 0.08);
        }
        return;
      }

      const hit = this.hitTestOrnament(x, y);
      if (hit && Math.abs(moveDx) > 1.5) {
        this.renderer.triggerOrnamentSwing(hit.orn.id, moveDx * 0.14);
      }

      if (!this.cardMode) {
        this.hoveredOrnamentId = hit ? hit.orn.id : null;
        this.canvas.classList.toggle('hover-orn', Boolean(hit) || this.hitTestTopper(x, y));
      }
    }

    onPointerUp(e) {
      if (this.draggingOrn) {
        if (!this.dragMoved) {
          this.history.pop();
          this.updateHistoryButtons();
        } else {
          this.saveDraft();
        }
        this.draggingOrn = null;
        this.pointerDownPos = null;
        this.canvas.classList.remove('grabbing');
        return;
      }

      // Tap (non-swipe) inside tree places ornament; tap in open sky launches wish star!
      if (this.pointerDownPos && !this.pointerSwiped && !this.cardMode) {
        const { x, y, w, h } = this.getCanvasCoords(e);
        if (this.isPointInsideTree(x, y) && this.lastMetrics) {
          this.pushHistory();
          const m = this.lastMetrics;
          const ny = Number(((y - m.topY) / m.treeH).toFixed(4));
          const swayX = this.renderer.getTreeSwayAt(ny, this.lastRenderTime);
          const newOrn = {
            id: 'o_' + Math.random().toString(36).slice(2, 9),
            type: this.activeOrnamentType,
            nx: Number(((x - (m.cx + swayX)) / m.treeH).toFixed(4)),
            ny,
            scale: this.defaultOrnScale,
            angle: Math.round((Math.random() - 0.5) * 10)
          };
          this.state.ornaments.push(newOrn);
          this.selectedOrnamentId = newOrn.id;
          this.renderer.triggerOrnamentSwing(newOrn.id, (Math.random() > 0.5 ? 1 : -1) * 4.2);
          this.syncUIFromState();
          this.saveDraft();
          this.renderer.spawnSparkles(x, y, 16);
          sound.playPlaceChime();
        } else if (x >= 0 && y >= 0 && x <= w && y <= h && e.target === this.canvas) {
          this.selectedOrnamentId = null;
          this.syncInspector();
          this.renderer.spawnShootingStar(w, h, x, y);
          this.renderer.spawnSparkles(x, y, 12, ['#ffffff', '#ffe599', '#a5e8ff']);
          sound.playWishStar();
        }
      }
      this.pointerDownPos = null;
      this.pointerSwiped = false;
    }

    setCardMode(enabled) {
      this.cardMode = enabled;
      this.appShell.classList.toggle('card-mode', enabled);
      if (enabled) {
        this.selectedOrnamentId = null;
      }
      this.syncInspector();
      setTimeout(() => this.resizeCanvas(), 40);
    }

    buildStaticCardUrl() {
      const encoded = encodeStateToHash(this.state);
      const base = global.location.href.split('#')[0].split('?')[0];
      const dir = base.endsWith('/') ? base : base.slice(0, base.lastIndexOf('/') + 1);
      return `${dir}card.html#tree=${encoded}`;
    }

    setGeneratedUrls(mainUrl, lanUrl, statusText) {
      const input = document.getElementById('shareUrlInput');
      const enterBtn = document.getElementById('btnEnterShareUrl');
      const statusEl = document.getElementById('linkStatusPill');
      const lanBox = document.getElementById('lanShareBox');
      const lanInput = document.getElementById('lanUrlInput');

      if (input) input.value = mainUrl;
      if (enterBtn) enterBtn.setAttribute('href', mainUrl);
      if (statusEl) statusEl.textContent = statusText;

      if (lanUrl && lanUrl !== mainUrl && !lanUrl.includes('127.0.0.1')) {
        lanInput.value = lanUrl;
        lanBox.classList.remove('hidden');
      } else {
        lanBox.classList.add('hidden');
      }
    }

    async generateTemporaryCardLink(notify = false) {
      const statusEl = document.getElementById('linkStatusPill');
      if (statusEl) statusEl.textContent = '⏳ 正在为你分配专属临时贺卡网页...';

      // Try allocating a clean short temporary webpage (/c/<id>) via local server.py
      if (global.location.protocol !== 'file:') {
        try {
          const resp = await fetch('/api/cards', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(this.state)
          });
          if (resp.ok) {
            const data = await resp.json();
            if (data && data.url) {
              this.setGeneratedUrls(
                data.url,
                data.lanUrl || '',
                `✅ 已自动分配临时领取网页（编号：${data.id}）`
              );
              if (notify) {
                this.showToast('🎁 已更新专属临时贺卡网页链接，点「进入链接」立即领取！');
                sound.playPlaceChime();
              }
              return;
            }
          }
        } catch (e) {
          // Static host without /api/cards -> smoothly fall back to card.html#tree=...
        }
      }

      const staticUrl = this.buildStaticCardUrl();
      this.setGeneratedUrls(staticUrl, '', '✅ 已生成免部署专属领取网页链接');
      if (notify) {
        this.showToast('🎁 已更新专属动态贺卡网页链接！');
        sound.playPlaceChime();
      }
    }

    openShareModal() {
      document.getElementById('modalGreetingTitle').value = this.state.greetingTitle || '';
      document.getElementById('modalGreetingFrom').value = this.state.greetingFrom || '';
      document.getElementById('modalGreetingBody').value = this.state.greetingBody || '';

      document.getElementById('localFileNotice').style.display =
        global.location.protocol === 'file:' ? 'block' : 'none';
      document.getElementById('shareModal').classList.remove('hidden');
      this.generateTemporaryCardLink(false);
    }

    async copyShareUrl() {
      const input = document.getElementById('shareUrlInput');
      const url = input.value;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
        } else {
          input.select();
          document.execCommand('copy');
        }
        this.showToast('✅ 领取网页链接已复制！');
        sound.playPlaceChime();
      } catch (err) {
        input.select();
        this.showToast('请按 Ctrl+C 复制上方链接');
      }
    }

    async copyLanUrl() {
      const input = document.getElementById('lanUrlInput');
      const url = input.value;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
        } else {
          input.select();
          document.execCommand('copy');
        }
        this.showToast('📱 手机局域网领取链接已复制！');
        sound.playPlaceChime();
      } catch (err) {
        input.select();
        this.showToast('请按 Ctrl+C 复制手机链接');
      }
    }

    // Export a self-contained single-file native 60 FPS dynamic HTML greeting card (lossless!)
    async exportStandaloneDynamicHtml() {
      try {
        const [cardHtml, cssText, audioJs, presetsJs, physicsJs, rendererJs] = await Promise.all([
          fetch('card.html').then((r) => r.text()),
          fetch('styles.css').then((r) => r.text()),
          fetch('js/audio.js').then((r) => r.text()),
          fetch('js/presets.js').then((r) => r.text()),
          fetch('js/physics.js').then((r) => r.text()),
          fetch('js/renderer.js').then((r) => r.text())
        ]);

        const embeddedJson = JSON.stringify(this.state).replace(/<\/script/gi, '<\\/script');
        let bundled = cardHtml
          .replace('<link rel="stylesheet" href="styles.css" />', `<style>\n${cssText}\n</style>`)
          .replace('<script src="js/audio.js"></script>', `<script>\nwindow.__EMBEDDED_XMAS_CARD__ = ${embeddedJson};\n</script>\n<script>\n${audioJs}\n</script>`)
          .replace('<script src="js/presets.js"></script>', `<script>\n${presetsJs}\n</script>`)
          .replace('<script src="js/physics.js"></script>', `<script>\n${physicsJs}\n</script>`)
          .replace('<script src="js/renderer.js"></script>', `<script>\n${rendererJs}\n</script>`);

        const blob = new Blob([bundled], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const safeFrom = (this.state.greetingFrom || 'card').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 16);
        const a = document.createElement('a');
        a.href = url;
        a.download = `christmas-dynamic-card-${safeFrom}.html`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        sound.playMagicShimmer();
        this.showToast('📦 原生 60 帧独立动态贺卡网页（.html）已下载，点开即可领取！');
      } catch (err) {
        this.showToast('请在网页服务环境下导出独立动态网页，或直接使用上方临时链接');
      }
    }

    // Build a dedicated resolution-accurate renderer so Verlet strands, lights & snow align 100%!
    createExportRenderer(w, h) {
      const expRenderer = new TreeRenderer();
      expRenderer.setWindLevel(this.state.windLevel ?? 0);
      expRenderer.setMasterLights(this.lightsMasterOn);
      expRenderer.lightWave = this.lightsMasterOn ? 1 : 0;
      const exportState = Object.assign({}, this.state, { showGreeting: true });
      let simT = 1.0;
      for (let i = 0; i < 45; i++) {
        simT += 1 / 60;
        expRenderer.update(1 / 60, exportState, w, h, simT);
      }
      return { expRenderer, exportState, simT };
    }

    drawCardBorderFrame(ctx, w, h) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 202, 116, 0.42)';
      ctx.lineWidth = Math.max(2, w * 0.0028);
      const pad = Math.round(w * 0.026);
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.16)';
      ctx.lineWidth = 1;
      const pad2 = pad + 8;
      ctx.strokeRect(pad2, pad2, w - pad2 * 2, h - pad2 * 2);
      ctx.restore();
    }

    exportGreetingCardPng() {
      const exportW = 1080;
      const exportH = 1440;
      const off = document.createElement('canvas');
      off.width = exportW;
      off.height = exportH;
      const octx = off.getContext('2d');

      const { expRenderer, exportState, simT } = this.createExportRenderer(exportW, exportH);
      expRenderer.render(octx, exportW, exportH, exportState, simT, { isExport: true });
      this.drawCardBorderFrame(octx, exportW, exportH);

      const safeFrom = (this.state.greetingFrom || 'card').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 16);
      const link = document.createElement('a');
      link.download = `christmas-card-${safeFrom}.png`;
      link.href = off.toDataURL('image/png');
      link.click();
      sound.playMagicShimmer();
      this.showToast('📸 高清静态贺卡图已保存！');
    }

    resizeCanvas() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = this.stageArea.clientWidth || 800;
      const h = this.stageArea.clientHeight || 600;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    loop(now) {
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      const timeSec = now * 0.001;
      this.lastRenderTime = timeSec;

      const w = this.stageArea.clientWidth || 800;
      const h = this.stageArea.clientHeight || 600;
      this.renderer.update(dt, this.state, w, h, timeSec);
      this.lastMetrics = this.renderer.render(this.ctx, w, h, this.state, timeSec, {
        selectedOrnamentId: this.selectedOrnamentId,
        hoveredOrnamentId: this.hoveredOrnamentId,
        isExport: false
      });

      requestAnimationFrame((t) => this.loop(t));
    }

    showToast(msg) {
      const toast = document.getElementById('toast');
      toast.textContent = msg;
      toast.classList.remove('hidden');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        toast.classList.add('hidden');
      }, 2600);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    XmasStudio.app = new AppController();
  });
})(window);
