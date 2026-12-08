(function (global) {
  'use strict';

  const XmasStudio = (global.XmasStudio = global.XmasStudio || {});

  const TREE_STYLES = [
    {
      id: 'classic',
      name: '经典挪威云杉',
      sub: '羽状松针 · 浓郁森林绿',
      swatch: 'linear-gradient(145deg, #2d945c, #092c1b)',
      emoji: '🌲',
      palette: {
        core: '#072215',
        deep: '#0e3c25',
        mid: '#1b633d',
        light: '#338c59',
        tip: '#52b278',
        snowTint: '#f2f9ff'
      }
    },
    {
      id: 'frosted',
      name: '银白雾凇冷杉',
      sub: '霜雪冷蓝 · 冰晶质感',
      swatch: 'linear-gradient(145deg, #d3ecfb, #3d6d8c)',
      emoji: '❄️',
      palette: {
        core: '#1d3c52',
        deep: '#335f7d',
        mid: '#5c8fb0',
        light: '#9bc9e6',
        tip: '#ddf2ff',
        snowTint: '#ffffff'
      }
    },
    {
      id: 'blush',
      name: '梦幻粉雪樱杉',
      sub: '柔雾蔷薇 · 温柔浪漫',
      swatch: 'linear-gradient(145deg, #f9bfd2, #8c3c5c)',
      emoji: '🌸',
      palette: {
        core: '#4c1b30',
        deep: '#782f4c',
        mid: '#b55679',
        light: '#e68fab',
        tip: '#ffd2e1',
        snowTint: '#fff6f9'
      }
    },
    {
      id: 'nordic',
      name: '复古北欧雪松',
      sub: '低饱和雾绿 · 垂枝森系',
      swatch: 'linear-gradient(145deg, #648c7c, #1c312b)',
      emoji: '🌿',
      palette: {
        core: '#132420',
        deep: '#223b35',
        mid: '#3b5d53',
        light: '#5f877a',
        tip: '#8fb4a7',
        snowTint: '#f4f8f7'
      }
    },
    {
      id: 'goldwire',
      name: '流光金丝艺术树',
      sub: '星轨螺旋 · 鎏金现代感',
      swatch: 'linear-gradient(145deg, #fae08c, #2b1e0a)',
      emoji: '✨',
      palette: {
        core: '#1a150e',
        deep: '#382a14',
        mid: '#946d25',
        light: '#e0b352',
        tip: '#fff2be',
        snowTint: '#fff8e0'
      }
    }
  ];

  const TOPPERS = [
    { id: 'star', name: '璀璨金星', emoji: '⭐' },
    { id: 'northstar', name: '伯利恒星', emoji: '✦' },
    { id: 'snowflake', name: '水晶雪花', emoji: '❄️' },
    { id: 'bow', name: '丝绒红结', emoji: '🎀' },
    { id: 'hat', name: '圣诞帽', emoji: '🎅' },
    { id: 'moon', name: '星月光环', emoji: '🌙' }
  ];

  const LIGHT_COLORS = [
    {
      id: 'warm',
      name: '暖金萤火',
      sub: '治愈琥珀光',
      swatch: 'linear-gradient(135deg, #fff3c4, #f5a623)',
      colors: ['#fff2be', '#ffd36b', '#ffb84d', '#ffe7a3']
    },
    {
      id: 'classic',
      name: '经典圣诞彩灯',
      sub: '红绿金蓝',
      swatch: 'linear-gradient(135deg, #ff4d5a, #ffd24d, #2ecc71)',
      colors: ['#ff4d5a', '#ffd24d', '#34d399', '#56b4ff', '#ff8c42']
    },
    {
      id: 'ice',
      name: '冰蓝星河',
      sub: '冷冽极光蓝',
      swatch: 'linear-gradient(135deg, #e0f7ff, #4da6ff)',
      colors: ['#ffffff', '#a5e8ff', '#5cc8ff', '#d4e9ff']
    },
    {
      id: 'pastel',
      name: '梦幻马卡龙',
      sub: '粉紫薄荷光',
      swatch: 'linear-gradient(135deg, #ff9ec7, #b794f4, #7ee8fa)',
      colors: ['#ff9ec7', '#ffd1dc', '#c3a6ff', '#8ef6e4', '#ffe999']
    },
    {
      id: 'off',
      name: '关闭灯串',
      sub: '静谧自然光',
      swatch: 'linear-gradient(135deg, #283344, #141b26)',
      colors: []
    }
  ];

  const LIGHT_PATTERNS = [
    { id: 'twinkle', name: '星光闪烁', sub: '错落流光' },
    { id: 'chase', name: '流水追逐', sub: '波浪接力' },
    { id: 'breathe', name: '温柔呼吸', sub: '同步明暗' },
    { id: 'steady', name: '常亮微光', sub: '静谧暖意' }
  ];

  const GARLANDS = [
    { id: 'gold_ribbon', name: '鎏金丝带', swatch: 'linear-gradient(135deg, #ffe79a, #b87e20)' },
    { id: 'red_ribbon', name: '天鹅绒红带', swatch: 'linear-gradient(135deg, #e63946, #7a1220)' },
    { id: 'pearls', name: '星光珍珠链', swatch: 'linear-gradient(135deg, #ffffff, #cbd5e1)' },
    { id: 'tinsel', name: '闪耀金箔条', swatch: 'linear-gradient(135deg, #fff3b0, #e09f3e)' },
    { id: 'none', name: '不绕彩带', swatch: 'linear-gradient(135deg, #253042, #121926)' }
  ];

  const BACKGROUNDS = [
    {
      id: 'starry',
      name: '雪夜童话木屋小镇',
      sub: '远山星河、亮灯木屋、袅袅炊烟与划过的流星',
      swatch: 'linear-gradient(160deg, #07122b, #17345e, #2b507e)',
      emoji: '🏘️'
    },
    {
      id: 'aurora',
      name: '极光冰湖星河',
      sub: '竖直极光光柱、雪峰与镜面冰湖倒影',
      swatch: 'linear-gradient(160deg, #031526, #0d5a6c, #4b2a78)',
      emoji: '🌠'
    },
    {
      id: 'cabin',
      name: '动态壁炉暖居',
      sub: '跳动壁炉火苗、霜花窗外飘雪与暖光地板',
      swatch: 'linear-gradient(160deg, #29120c, #692e17, #bf6428)',
      emoji: '🔥'
    },
    {
      id: 'pastel_dusk',
      name: '冬日粉紫童话镇',
      sub: '梦幻霞光云海、童话尖塔与漂浮许愿天灯',
      swatch: 'linear-gradient(160deg, #231542, #6f3b72, #df8ca2)',
      emoji: '🏰'
    },
    {
      id: 'champagne',
      name: '黑金香槟夜宴',
      sub: '复古金拱廊、流动香槟金粉与镜面星光舞台',
      swatch: 'linear-gradient(160deg, #0a090d, #261d11, #664a20)',
      emoji: '🥂'
    }
  ];

  // 30 handcrafted high-detail ornaments!
  const ORNAMENTS = [
    { id: 'bauble_red', name: '红金球', glossy: true },
    { id: 'bauble_gold', name: '香槟球', glossy: true },
    { id: 'bauble_blue', name: '冰蓝球', glossy: true },
    { id: 'bauble_pink', name: '樱粉球', glossy: true },
    { id: 'bauble_emerald', name: '祖母绿球', glossy: true },
    { id: 'snowglobe', name: '水晶雪球', glossy: true },
    { id: 'candle', name: '发光蜡烛', glossy: false },
    { id: 'reindeer', name: '圣诞麋鹿', glossy: false },
    { id: 'angel', name: '金色天使', glossy: true },
    { id: 'teddy', name: '围巾小熊', glossy: false },
    { id: 'locket', name: '星月挂坠', glossy: true },
    { id: 'wreath', name: '迷你花环', glossy: false },
    { id: 'nutcracker', name: '胡桃夹子', glossy: false },
    { id: 'cat', name: '圣诞小猫', glossy: false },
    { id: 'sleigh', name: '圣诞雪橇', glossy: true },
    { id: 'cocoa', name: '热可可杯', glossy: false },
    { id: 'apple', name: '平安果', glossy: true },
    { id: 'music_note', name: '金音符', glossy: true },
    { id: 'train', name: '小火车', glossy: false },
    { id: 'candy_cane', name: '拐杖糖', glossy: false },
    { id: 'gingerbread', name: '姜饼人', glossy: false },
    { id: 'bell', name: '金铃铛', glossy: true },
    { id: 'stocking', name: '圣诞袜', glossy: false },
    { id: 'snowman', name: '小雪人', glossy: false },
    { id: 'gift', name: '小礼物', glossy: false },
    { id: 'bow_red', name: '蝴蝶结', glossy: false },
    { id: 'star_mini', name: '小金星', glossy: true },
    { id: 'snowflake', name: '冰晶雪', glossy: true },
    { id: 'holly', name: '冬青果', glossy: false },
    { id: 'pinecone', name: '小松果', glossy: false }
  ];

  function getTreeHalfWidth(ny, treeStyle) {
    const t = Math.max(0, Math.min(1, ny));
    const widthFactor = treeStyle === 'nordic' ? 0.31 : treeStyle === 'goldwire' ? 0.32 : 0.36;
    return 0.032 + Math.pow(t, 0.87) * widthFactor;
  }

  function generateBalancedOrnaments(pool, treeStyle, count = 20) {
    const items = [];
    const rows = [
      { y: 0.19, n: 2 },
      { y: 0.33, n: 3 },
      { y: 0.48, n: 4 },
      { y: 0.64, n: 5 },
      { y: 0.80, n: 6 }
    ];

    let idx = 0;
    for (const row of rows) {
      const halfW = getTreeHalfWidth(row.y, treeStyle) * 0.78;
      for (let i = 0; i < row.n; i++) {
        if (items.length >= count) break;
        const frac = row.n === 1 ? 0 : -1 + (2 * i) / (row.n - 1);
        const jitterX = (Math.random() - 0.5) * (halfW * 0.24);
        const jitterY = (Math.random() - 0.5) * 0.048;
        const nx = Math.max(-halfW, Math.min(halfW, frac * halfW * 0.88 + jitterX));
        const ny = Math.max(0.14, Math.min(0.89, row.y + jitterY));
        const type = pool[idx % pool.length];
        idx++;
        items.push({
          id: 'o_' + Math.random().toString(36).slice(2, 9),
          type,
          nx: Number(nx.toFixed(4)),
          ny: Number(ny.toFixed(4)),
          scale: Number((0.9 + Math.random() * 0.22).toFixed(2)),
          angle: Math.round((Math.random() - 0.5) * 12)
        });
      }
    }
    return items;
  }

  const PRESETS = [
    {
      id: 'classic_cozy',
      name: '雪夜童话圣诞镇',
      desc: '羽状云杉 + 亮灯木屋雪镇 + 暖金灯串与经典挂饰',
      emoji: '🏘️',
      swatch: 'linear-gradient(135deg, #1b5e3a, #c8333c)',
      config: {
        treeStyle: 'classic',
        topper: 'star',
        snowCoat: 1,
        stand: 'pot',
        showGifts: true,
        lightColor: 'warm',
        lightPattern: 'twinkle',
        garland: 'gold_ribbon',
        background: 'starry',
        snowLevel: 2,
        fireflies: true,
        ornamentPool: ['bauble_red', 'bauble_gold', 'candle', 'reindeer', 'snowglobe', 'bell', 'gingerbread', 'candy_cane', 'bow_red', 'teddy', 'holly', 'gift']
      }
    },
    {
      id: 'aurora_ice',
      name: '极光冰湖奇缘',
      desc: '雾凇冷杉 + 竖直极光光柱 + 镜面冰湖倒影',
      emoji: '❄️',
      swatch: 'linear-gradient(135deg, #0d5a6c, #8cd3ff)',
      config: {
        treeStyle: 'frosted',
        topper: 'snowflake',
        snowCoat: 2,
        stand: 'gold',
        showGifts: true,
        lightColor: 'ice',
        lightPattern: 'chase',
        garland: 'pearls',
        background: 'aurora',
        snowLevel: 3,
        fireflies: true,
        ornamentPool: ['snowglobe', 'bauble_blue', 'snowflake', 'angel', 'locket', 'snowman', 'star_mini', 'bauble_gold', 'bell']
      }
    },
    {
      id: 'nordic_hearth',
      name: '壁炉暖居圣诞夜',
      desc: '北欧雪松 + 跳动壁炉火苗 + 蜡烛小熊与松果',
      emoji: '🔥',
      swatch: 'linear-gradient(135deg, #752f16, #496a5d)',
      config: {
        treeStyle: 'nordic',
        topper: 'northstar',
        snowCoat: 1,
        stand: 'trunk',
        showGifts: true,
        lightColor: 'warm',
        lightPattern: 'breathe',
        garland: 'red_ribbon',
        background: 'cabin',
        snowLevel: 1,
        fireflies: true,
        ornamentPool: ['candle', 'teddy', 'pinecone', 'gingerbread', 'reindeer', 'bauble_red', 'bell', 'stocking', 'holly', 'bow_red']
      }
    },
    {
      id: 'sakura_sweet',
      name: '粉雪童话尖塔镇',
      desc: '粉雪樱杉 + 漂浮许愿天灯 + 梦幻马卡龙彩灯',
      emoji: '🏰',
      swatch: 'linear-gradient(135deg, #f39ebc, #6c3b7a)',
      config: {
        treeStyle: 'blush',
        topper: 'bow',
        snowCoat: 1,
        stand: 'gold',
        showGifts: true,
        lightColor: 'pastel',
        lightPattern: 'breathe',
        garland: 'pearls',
        background: 'pastel_dusk',
        snowLevel: 2,
        fireflies: true,
        ornamentPool: ['bauble_pink', 'snowglobe', 'angel', 'teddy', 'bauble_gold', 'candy_cane', 'snowflake', 'bow_red', 'gift', 'locket']
      }
    },
    {
      id: 'gold_gala',
      name: '黑金香槟夜宴',
      desc: '流光金丝艺术树 + 拱廊金粉 + 星月挂坠与天使',
      emoji: '🥂',
      swatch: 'linear-gradient(135deg, #1b1610, #e7bc63)',
      config: {
        treeStyle: 'goldwire',
        topper: 'moon',
        snowCoat: 0,
        stand: 'gold',
        showGifts: true,
        lightColor: 'warm',
        lightPattern: 'chase',
        garland: 'tinsel',
        background: 'champagne',
        snowLevel: 1,
        fireflies: true,
        ornamentPool: ['locket', 'angel', 'bauble_gold', 'candle', 'star_mini', 'bell', 'bauble_emerald', 'snowglobe']
      }
    }
  ];

  XmasStudio.catalog = {
    TREE_STYLES,
    TOPPERS,
    LIGHT_COLORS,
    LIGHT_PATTERNS,
    GARLANDS,
    BACKGROUNDS,
    ORNAMENTS,
    PRESETS,
    getTreeHalfWidth,
    generateBalancedOrnaments
  };
})(window);
