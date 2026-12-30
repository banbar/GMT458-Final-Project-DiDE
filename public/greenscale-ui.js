/* =========================================================
   EcoDiDeloji — Interactive Eco-Avatar, Fixed Hex Grid (1x/2x/3x),
   5-Badge Everyday Examples, Positive Observations & Full TR/EN i18n
   ========================================================= */
(function () {
  'use strict';

  if (window.L && window.L.Map && typeof window.L.Map.addInitHook === 'function') {
    window.L.Map.addInitHook(function () {
      try {
        if (this._container && this._container.id === 'map') {
          window.__dideMainMap = this;
          bindMapExplore(this);
        }
      } catch (_) {}
    });
  }

  let profileData = null;
  let lastExploreData = null;
  let selectedStage = 1;
  let selectedGender = 'f';
  let demoBadges = 5;
  let hexLayer = null;
  let hexActive = false;
  let heatLayer = null;
  let heatActive = false;
  let avatarMarker = null;
  let exploreCircle = null;

  const I18N = {
    tr: {
      balance: 'Denge',
      tabExplore: '🍯 Keşif',
      tabAvatars: '🎭 Avatar',
      tabBadges: '🏅 5 Rozet',
      m1: '🔴 Yoğun 1×',
      m2: '🟡 Orta 2×',
      m3: '🟢 Açık 3×',
      btnHex: '🍯 Bal Peteği',
      btnHeat: '🔥 Isı Haritası',
      btn3d: '🏙️ 3D Ankara Gezisi',
      close3d: '✕ 2D Haritaya Dön',
      title3d: '🏙️ EcoDiDeloji — 3D Ankara Açık Veri Sokak Gezisi',
      hud3dHint: '🧭 Haritada bir sokağa tıkla veya <strong>Ok Tuşları / WASD</strong> ile avatarını Ankara\'nın 3D sokaklarında yürüt! (Sağ tık + sürükle: 3D açıyı döndür)',
      explorePrompt: '🧭 <strong>Avatar Keşif Çemberi:</strong> Haritada herhangi bir noktaya tıkla — seçili avatarın oraya yürüsün, <strong>PostGIS</strong> ile <strong>1× / 2× / 3×</strong> çarpanını ve <strong>100 m</strong> yakınlık uyarısını hesaplasın!',
      female: '👩 Kadın',
      male: '👨 Erkek',
      badgePreview: 'Rozet Önizleme:',
      badgeUnit: 'rozet',
      badgesHint: 'Sokaktan günlük örnekleri görmek için herhangi bir rozete tıkla:',
      gistActive: 'PostGIS GiST Aktif',
      activeAvatar: '✅ Haritada Aktif Avatar',
      clickToSelect: 'Seçmek için tıkla',
      lockedFmt: (n) => `🔒 Kilitli (${n} rozet daha gerekli)`,
      recordsUnit: 'kayıt',
      inCircleFmt: (n) => `500 m içinde <strong>${n}</strong> kayıt`,
      catQueryFmt: (c, ms) => `Farklı ekosistem: ${c} • Sorgu: ${ms} ms`,
      dupWarnFmt: (cnt, dist) => `⚠️ 100 m içinde ${cnt} aktif kayıt var (${dist} m). Mükerrer kayıt açmak yerine mevcut kaydı onayla veya 3× açık alana geç!`,
      dupOk: '✅ 100 m içinde mükerrer kayıt yok — yeni gözlem için uygun!',
      popupCount: 'Kayıt sayısı:',
      popupCats: 'Ekosistem çeşidi:',
      popupMult: 'Puan Çarpanı:',
      tooltipSuffix: 'EcoDiDeloji Avatarın',
      posTitle: '✨ Pozitif Gözlemler ("İyi İzler") Bonusu',
      posStatsFmt: (cnt, pts) => `Toplam: <strong>${cnt}</strong> iyi iz → <strong>+${pts} Bonus Puan</strong> (Her 5 iyi iz = +50 puan)`,
      zoneLabels: { red: 'Yoğun Bölge (1×)', yellow: 'Orta Yoğunluk (2×)', 'light-green': 'Keşif Bölgesi (3× Bonus!)' },
      stages: {
        1: { name: 'Dünyaya Geliş', partner: 'Gelecek İş Birliği: Başlangıç Eko-Üyesi' },
        2: { name: 'Doğaya İlk Adım', partner: 'Gelecek İş Birliği: %5 Eko-Kafe / İşletme İndirimi (Benden modeli)' },
        3: { name: 'Doğanın Parçası Olma', partner: 'Gelecek İş Birliği: %10 Yeşil Marka & Toplu Taşıma Ödülü' },
        4: { name: 'Doğayı Oluşturma', partner: 'Gelecek İş Birliği: Üst Kademe Eko-İndirim & Fidan Bağış Hakkı' },
      },
      badges: {
        water: {
          name: 'Su & Akıntı İzi',
          examples: ['Taşmış rögar', 'Yamuk yolda veya kaldırım göçüğünde birikmiş su', 'Binalardan doğrudan yola verilmiş akıntı', 'Kirli göl / dere veya boşa akan patlak boru'],
        },
        green: {
          name: 'Yeşil & Canlı Alan',
          examples: ['Zarar görmüş veya kurumuş ağaç', 'Betonla sıkıştırılmış ağaç dibi', 'Bakımsız park veya çim alan', 'Sokak canlıları için su / gölge eksikliği'],
        },
        clean: {
          name: 'Sokak & Toprak Temizliği',
          examples: ['Taşmış çöp konteyneri', 'Yol kenarına veya boş arsaya dökülmüş moloz / atık', 'Geri dönüşüm kutusu eksikliği', 'Yoğun plastik / sigara izmariti birikimi'],
        },
        air: {
          name: 'Temiz Hava & Koku',
          examples: ['Rahatsız edici rögar veya çöp kokusu', 'Yoğun baca / egzoz dumanı', 'Açıkta yakılan atık', 'Yoğun inşaat tozu bulutu'],
        },
        cool: {
          name: 'Gölge & Serin Kent',
          examples: ['Gölgesiz ve kavurucu otobüs durağı / meydan', 'Tamamen asfalt / beton ağaçsız sokak', 'Çalışmayan su sebili', 'Güneş altında bunaltan açık alan'],
        },
      },
      posExamples: [
        '🐱 Bakımlı kedi evi ve mama noktası',
        '🐦 Ağaçlara yerleştirilmiş kuş yuvası',
        '🌳 Temiz ve bakımlı ortak park / yaşam alanı',
        '🛣️ Minimum 500 m – 1.000 m temiz yürüyüş / bisiklet yolu',
      ],
    },
    en: {
      balance: 'Balance',
      tabExplore: '🍯 Explore',
      tabAvatars: '🎭 Avatars',
      tabBadges: '🏅 5 Badges',
      m1: '🔴 Dense 1×',
      m2: '🟡 Medium 2×',
      m3: '🟢 Sparse 3×',
      btnHex: '🍯 Hex Grid',
      btnHeat: '🔥 Heatmap',
      btn3d: '🏙️ 3D Ankara Explorer',
      close3d: '✕ Back to 2D Map',
      title3d: '🏙️ EcoDiDeloji — 3D Ankara Open Data Street Explorer',
      hud3dHint: '🧭 Click any street or use <strong>Arrow Keys / WASD</strong> to walk your avatar through 3D Ankara! (Right-click + drag: rotate 3D camera)',
      explorePrompt: '🧭 <strong>Avatar Exploration Circle:</strong> Click anywhere on the map — your selected avatar moves there and computes the <strong>1× / 2× / 3×</strong> multiplier &amp; <strong>100 m</strong> duplicate check via <strong>PostGIS</strong>!',
      female: '👩 Female',
      male: '👨 Male',
      badgePreview: 'Badge Preview:',
      badgeUnit: 'badges',
      badgesHint: 'Click any badge to view everyday street-level examples:',
      gistActive: 'PostGIS GiST Active',
      activeAvatar: '✅ Active Map Avatar',
      clickToSelect: 'Click to select',
      lockedFmt: (n) => `🔒 Locked (${n} more badges needed)`,
      recordsUnit: 'records',
      inCircleFmt: (n) => `<strong>${n}</strong> records within 500 m`,
      catQueryFmt: (c, ms) => `Distinct ecosystems: ${c} • Query: ${ms} ms`,
      dupWarnFmt: (cnt, dist) => `⚠️ ${cnt} active record(s) within 100 m (${dist} m). Confirm an existing report or explore a 3× sparse zone!`,
      dupOk: '✅ No duplicate records within 100 m — great spot for a new report!',
      popupCount: 'Records:',
      popupCats: 'Ecosystem types:',
      popupMult: 'Point Multiplier:',
      tooltipSuffix: 'Your EcoDiDeloji Avatar',
      posTitle: '✨ Positive Observations ("Good Traces") Bonus',
      posStatsFmt: (cnt, pts) => `Total: <strong>${cnt}</strong> good traces → <strong>+${pts} Bonus Pts</strong> (Every 5 = +50 pts)`,
      zoneLabels: { red: 'Dense Zone (1×)', yellow: 'Medium Density (2×)', 'light-green': 'Discovery Zone (3× Bonus!)' },
      stages: {
        1: { name: 'Arrival to Earth', partner: 'Future Partner: Starter Eco-Member' },
        2: { name: 'First Step in Nature', partner: 'Future Partner: 5% Eco-Cafe Discount (Benden model)' },
        3: { name: 'Part of Nature', partner: 'Future Partner: 10% Green Brand & Transit Reward' },
        4: { name: 'Shaping Nature', partner: 'Future Partner: Top-Tier Eco-Discount & Sapling Donation' },
      },
      badges: {
        water: {
          name: 'Water & Runoff Trace',
          examples: ['Overflowing manhole', 'Pooled water on uneven road or sidewalk dip', 'Building runoff draining directly onto street', 'Polluted lake/stream or leaking water pipe'],
        },
        green: {
          name: 'Green & Living Space',
          examples: ['Damaged or dried-out tree', 'Tree roots sealed under concrete', 'Neglected park or lawn area', 'Missing water/shade for street animals'],
        },
        clean: {
          name: 'Street & Soil Cleanliness',
          examples: ['Overflowing trash container', 'Illegal rubble/waste dumped roadside or on empty lot', 'Missing recycling bin', 'Heavy plastic or cigarette litter buildup'],
        },
        air: {
          name: 'Clean Air & Odor',
          examples: ['Strong sewage or garbage odor', 'Heavy exhaust or chimney smoke', 'Open waste burning', 'Dense construction dust cloud'],
        },
        cool: {
          name: 'Shade & Cool City',
          examples: ['Unshaded scorching bus stop or square', 'Fully paved treeless street', 'Broken drinking water fountain', 'Heat-trapping open concrete lot'],
        },
      },
      posExamples: [
        '🐱 Well-kept cat house & feeding spot',
        '🐦 Birdhouses placed in trees',
        '🌳 Clean & well-maintained community park',
        '🛣️ Clean walking / cycling path (min. 500 m – 1,000 m)',
      ],
    },
  };

  function getLang() {
    let code = 'tr';
    try {
      if (typeof window.getLanguage === 'function' && window.getLanguage()) {
        code = window.getLanguage();
      } else if (document.documentElement.lang) {
        code = document.documentElement.lang;
      }
    } catch (_) {}
    return String(code).toLowerCase().startsWith('en') ? 'en' : 'tr';
  }

  function Ltxt() {
    return I18N[getLang()] || I18N.tr;
  }

  function getAvatarSvg(stage) {
    const s = Math.min(4, Math.max(1, Number(stage) || 1));
    const file = selectedGender === 'f' ? `avatar_f_${s}.jpg?v=winx` : `avatar_${s}.jpg?v=spec`;
    return `<img src="/avatars/${file}" class="gs-char-img" alt="EcoDiDeloji ${s}" loading="lazy" />`;
  }

  function createWidget() {
    if (document.getElementById('gs-eco-widget')) return;

    const el = document.createElement('aside');
    el.id = 'gs-eco-widget';
    el.innerHTML = `
      <div class="gs-header" id="gs-header-toggle">
        <div class="gs-title-wrap">
          <span>🌿 EcoDiDeloji</span>
        </div>
        <div class="gs-header-right">
          <span class="gs-score-pill" id="gs-balance-pill">—/100</span>
          <button type="button" class="gs-toggle-chevron" id="gs-chevron">▾</button>
        </div>
      </div>
      <div class="gs-body">
        <div class="gs-tabs">
          <button type="button" class="gs-tab active" data-tab="explore" id="gs-tab-explore"></button>
          <button type="button" class="gs-tab" data-tab="avatars" id="gs-tab-avatars"></button>
          <button type="button" class="gs-tab" data-tab="badges" id="gs-tab-badges"></button>
        </div>

        <div id="gs-panel-explore">
          <div class="gs-legend-row">
            <div class="gs-mult-chip gs-mult-1" id="gs-m1"></div>
            <div class="gs-mult-chip gs-mult-2" id="gs-m2"></div>
            <div class="gs-mult-chip gs-mult-3" id="gs-m3"></div>
          </div>
          <div class="gs-actions">
            <button type="button" class="gs-btn" id="gs-btn-hex"></button>
            <button type="button" class="gs-btn" id="gs-btn-heat"></button>
          </div>
          <div class="gs-explore-box" id="gs-explore-info"></div>
        </div>

        <div id="gs-panel-avatars" style="display:none;">
          <div class="gs-actions" style="margin-bottom:7px;">
            <button type="button" class="gs-btn active" id="gs-gender-f"></button>
            <button type="button" class="gs-btn" id="gs-gender-m"></button>
          </div>
          <div style="font-size:11px; margin-bottom:7px; display:flex; justify-content:space-between; align-items:center;">
            <span><strong id="gs-preview-lbl"></strong> <span id="gs-badge-cnt-lbl">5</span> <span id="gs-badge-unit-lbl"></span></span>
            <input type="range" id="gs-demo-badges" min="0" max="15" step="5" value="5" style="width:95px; accent-color:#40916C;"/>
          </div>
          <div id="gs-char-list"></div>
        </div>

        <div id="gs-panel-badges" style="display:none;">
          <div id="gs-badges-hint" style="font-size:10.5px; color:#4A6759; margin-bottom:6px;"></div>
          <div id="gs-badges-list"></div>
          <div class="gs-positive-card" id="gs-positive-box"></div>
        </div>

        <div class="gs-footer">
          <span id="gs-gist-badge"></span>
          <span id="gs-latency-badge">— ms</span>
        </div>
      </div>
    `;
    document.body.appendChild(el);

    document.getElementById('gs-header-toggle').addEventListener('click', () => {
      el.classList.toggle('gs-collapsed');
      document.getElementById('gs-chevron').textContent = el.classList.contains('gs-collapsed') ? '▸' : '▾';
    });

    el.querySelectorAll('.gs-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        el.querySelectorAll('.gs-tab').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('gs-panel-explore').style.display = tab === 'explore' ? 'block' : 'none';
        document.getElementById('gs-panel-avatars').style.display = tab === 'avatars' ? 'block' : 'none';
        document.getElementById('gs-panel-badges').style.display = tab === 'badges' ? 'block' : 'none';
      });
    });

    document.getElementById('gs-btn-hex').addEventListener('click', toggleHexGrid);
    document.getElementById('gs-btn-heat').addEventListener('click', toggleHeatmap);

    const slider = document.getElementById('gs-demo-badges');
    slider.addEventListener('input', () => {
      demoBadges = parseInt(slider.value, 10) || 0;
      document.getElementById('gs-badge-cnt-lbl').textContent = demoBadges;
      loadProfile();
    });

    const btnF = document.getElementById('gs-gender-f');
    const btnM = document.getElementById('gs-gender-m');
    const setGender = (g) => {
      selectedGender = g;
      if (btnF) btnF.classList.toggle('active', g === 'f');
      if (btnM) btnM.classList.toggle('active', g === 'm');
      if (profileData) renderProfile(profileData);
      if (avatarMarker) {
        const ll = avatarMarker.getLatLng();
        placeAvatarOnMap(ll.lat, ll.lng, 500, lastExploreData?.zone || 'light-green');
      }
    };
    if (btnF) btnF.addEventListener('click', () => setGender('f'));
    if (btnM) btnM.addEventListener('click', () => setGender('m'));

    applyLanguage();
  }

  function applyLanguage() {
    const t = Ltxt();
    const setText = (id, val) => { const n = document.getElementById(id); if (n) n.textContent = val; };
    setText('gs-tab-explore', t.tabExplore);
    setText('gs-tab-avatars', t.tabAvatars);
    setText('gs-tab-badges', t.tabBadges);
    setText('gs-m1', t.m1);
    setText('gs-m2', t.m2);
    setText('gs-m3', t.m3);
    setText('gs-btn-hex', t.btnHex);
    setText('gs-btn-heat', t.btnHeat);
    setText('gs-gender-f', t.female);
    setText('gs-gender-m', t.male);
    setText('gs-preview-lbl', t.badgePreview);
    setText('gs-badge-unit-lbl', t.badgeUnit);
    setText('gs-badges-hint', t.badgesHint);
    setText('gs-gist-badge', t.gistActive);

    if (lastExploreData) {
      renderExploreBox(lastExploreData);
    } else {
      const box = document.getElementById('gs-explore-info');
      if (box) box.innerHTML = t.explorePrompt;
    }

    if (profileData) {
      renderProfile(profileData);
    }
    if (avatarMarker) {
      const ll = avatarMarker.getLatLng();
      placeAvatarOnMap(ll.lat, ll.lng, 500, lastExploreData?.zone || 'light-green');
    }
    if (hexActive && window.__dideMainMap) {
      renderHexGrid(window.__dideMainMap);
    }
  }

  function bindMapExplore(mapInstance) {
    setTimeout(() => {
      try {
        const c = mapInstance.getCenter();
        if (c) explorePoint(c.lat, c.lng);
      } catch (_) {}
    }, 900);

    mapInstance.on('click', (e) => {
      if (e && e.latlng) {
        explorePoint(e.latlng.lat, e.latlng.lng);
      }
    });

    mapInstance.on('moveend', () => {
      if (hexActive) {
        renderHexGrid(mapInstance);
      }
    });
  }

  function placeAvatarOnMap(lat, lng, radiusMeters, zone) {
    const mapInstance = window.__dideMainMap;
    if (!mapInstance || !window.L) return;

    if (avatarMarker) mapInstance.removeLayer(avatarMarker);
    if (exploreCircle) mapInstance.removeLayer(exploreCircle);

    const circleColor = zone === 'red' ? '#DC2626' : (zone === 'yellow' ? '#D97706' : '#40916C');
    exploreCircle = window.L.circle([lat, lng], {
      radius: radiusMeters,
      color: circleColor,
      weight: 2.5,
      dashArray: '6 4',
      fillColor: circleColor,
      fillOpacity: 0.16,
    }).addTo(mapInstance);

    const t = Ltxt();
    const stageName = (t.stages[selectedStage] && t.stages[selectedStage].name) || 'EcoDiDeloji';

    const icon = window.L.divIcon({
      className: `gs-map-avatar-pin stage-${selectedStage}`,
      html: getAvatarSvg(selectedStage),
      iconSize: [68, 68],
      iconAnchor: [34, 34],
    });
    avatarMarker = window.L.marker([lat, lng], { icon, zIndexOffset: 1200 })
      .bindTooltip(`🎭 ${stageName} (${t.tooltipSuffix})`, { direction: 'top', offset: [0, -34] })
      .addTo(mapInstance);
  }

  function renderExploreBox(data) {
    const box = document.getElementById('gs-explore-info');
    if (!box) return;
    const t = Ltxt();
    const zoneLabel = t.zoneLabels[data.zone] || data.label;
    const warnHtml = data.hasDuplicateWarning
      ? `<div class="gs-dup-warn">${t.dupWarnFmt(data.nearbyWithin100m.length, data.nearbyWithin100m[0].distance_m)}</div>`
      : `<div style="margin-top:5px; color:#1B4332; font-weight:600;">${t.dupOk}</div>`;

    box.innerHTML = `
      <div><strong>${zoneLabel}</strong> • ${t.inCircleFmt(data.eventsInCircle)}</div>
      <div style="font-size:10.5px; color:#4A6759; margin-top:2px;">${t.catQueryFmt(data.distinctCategories, data.queryTimeMs)}</div>
      ${warnHtml}
    `;
  }

  async function explorePoint(lat, lng) {
    try {
      const resp = await fetch(`/api/eco/explore?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}&radius=500`);
      if (!resp.ok) return;
      const data = await resp.json();
      lastExploreData = data;
      placeAvatarOnMap(lat, lng, data.radiusMeters || 500, data.zone);

      const latEl = document.getElementById('gs-latency-badge');
      if (latEl) latEl.textContent = `${data.queryTimeMs} ms`;
      renderExploreBox(data);
    } catch (_) {}
  }

  async function renderHexGrid(mapInstance) {
    try {
      const c = mapInstance.getCenter();
      const b = mapInstance.getBounds();
      const url = `/api/eco/grid?lat=${c.lat.toFixed(5)}&lng=${c.lng.toFixed(5)}&minLat=${b.getSouth().toFixed(5)}&maxLat=${b.getNorth().toFixed(5)}&minLng=${b.getWest().toFixed(5)}&maxLng=${b.getEast().toFixed(5)}`;
      const resp = await fetch(url);
      if (!resp.ok) return;
      const geojson = await resp.json();
      const t = Ltxt();

      if (hexLayer) mapInstance.removeLayer(hexLayer);
      hexLayer = window.L.geoJSON(geojson, {
        style: (feature) => {
          const z = feature.properties.zone;
          const fill = z === 'red' ? '#EF4444' : (z === 'yellow' ? '#F59E0B' : '#95D5B2');
          return {
            color: '#1B4332',
            weight: 1.2,
            fillColor: fill,
            fillOpacity: z === 'light-green' ? 0.30 : 0.42,
          };
        },
        onEachFeature: (feature, layer) => {
          const p = feature.properties;
          const zLabel = t.zoneLabels[p.zone] || p.label;
          layer.bindPopup(`
            <div style="font-family:'Plus Jakarta Sans',sans-serif; color:#1B4332;">
              <strong>🍯 ${zLabel}</strong><br/>
              ${t.popupCount} <strong>${p.count}</strong><br/>
              ${t.popupCats} <strong>${p.distinct_categories}</strong><br/>
              ${t.popupMult} <strong>${p.multiplier}×</strong>
            </div>
          `);
          layer.on('click', () => explorePoint(p.center_lat, p.center_lng));
        },
      }).addTo(mapInstance);
    } catch (_) {}
  }

  async function toggleHexGrid() {
    const mapInstance = window.__dideMainMap;
    const btn = document.getElementById('gs-btn-hex');
    if (!mapInstance || !window.L) return;

    hexActive = !hexActive;
    if (btn) btn.classList.toggle('active', hexActive);

    if (!hexActive) {
      if (hexLayer) {
        mapInstance.removeLayer(hexLayer);
        hexLayer = null;
      }
      return;
    }

    await renderHexGrid(mapInstance);
  }

  function toggleHeatmap() {
    const mapInstance = window.__dideMainMap;
    const btn = document.getElementById('gs-btn-heat');
    if (!mapInstance || !window.L || typeof window.L.heatLayer !== 'function') return;

    heatActive = !heatActive;
    if (btn) btn.classList.toggle('active', heatActive);

    if (!heatActive) {
      if (heatLayer) {
        mapInstance.removeLayer(heatLayer);
        heatLayer = null;
      }
      return;
    }

    const pts = (profileData && profileData.heatmapPoints) || [];
    if (!pts.length) return;
    heatLayer = window.L.heatLayer(pts, {
      radius: 26,
      blur: 18,
      maxZoom: 17,
      gradient: { 0.25: '#95D5B2', 0.55: '#FBBF24', 0.85: '#EF4444', 1.0: '#991B1B' },
    }).addTo(mapInstance);
  }

  function renderProfile(data) {
    const t = Ltxt();
    const pill = document.getElementById('gs-balance-pill');
    if (pill) pill.textContent = `${t.balance}: ${data.ecoBalanceScore}/100`;

    const latEl = document.getElementById('gs-latency-badge');
    if (latEl) latEl.textContent = `${data.queryTimeMs} ms`;

    const charList = document.getElementById('gs-char-list');
    if (charList && Array.isArray(data.characters)) {
      const activeUnlocked = data.characters.find((c) => c.stage === selectedStage && c.unlocked);
      if (!activeUnlocked) selectedStage = 1;

      charList.innerHTML = data.characters.map((c) => {
        const cls = !c.unlocked ? 'locked' : (c.stage === selectedStage ? 'selected' : '');
        const loc = t.stages[c.stage] || { name: c.name, partner: c.futurePartnerPerk };
        const statusText = c.unlocked
          ? (c.stage === selectedStage ? t.activeAvatar : t.clickToSelect)
          : t.lockedFmt(c.badgesRemaining);
        return `
          <div class="gs-char-card ${cls}" data-stage="${c.stage}" data-unlocked="${c.unlocked}">
            ${getAvatarSvg(c.stage)}
            <div class="gs-char-info">
              <div class="gs-char-name">${c.stage}. ${loc.name}</div>
              <div class="gs-char-sub">${statusText}</div>
              <div class="gs-char-partner">${loc.partner}</div>
            </div>
          </div>
        `;
      }).join('');

      charList.querySelectorAll('.gs-char-card').forEach((card) => {
        card.addEventListener('click', () => {
          if (card.dataset.unlocked !== 'true') return;
          selectedStage = parseInt(card.dataset.stage, 10) || 1;
          renderProfile(profileData);
          if (avatarMarker) {
            const ll = avatarMarker.getLatLng();
            placeAvatarOnMap(ll.lat, ll.lng, 500, lastExploreData?.zone || 'light-green');
          }
        });
      });
    }

    const bList = document.getElementById('gs-badges-list');
    if (bList && Array.isArray(data.badges)) {
      bList.innerHTML = data.badges.map((b) => {
        const locB = t.badges[b.id] || { name: b.name, examples: b.examples };
        return `
          <div class="gs-badge-item">
            <div class="gs-badge-top">
              <span>${b.icon} ${locB.name}</span>
              <span>${b.count} ${t.recordsUnit} ▾</span>
            </div>
            <ul class="gs-badge-examples">
              ${locB.examples.map((ex) => `<li>${ex}</li>`).join('')}
            </ul>
          </div>
        `;
      }).join('');

      bList.querySelectorAll('.gs-badge-item').forEach((item) => {
        item.addEventListener('click', () => item.classList.toggle('open'));
      });
    }

    const posBox = document.getElementById('gs-positive-box');
    if (posBox && data.positiveBonus) {
      const pb = data.positiveBonus;
      posBox.innerHTML = `
        <strong>${t.posTitle}</strong>
        <div style="margin-top:3px;">${t.posStatsFmt(pb.positiveCount, pb.bonusPoints)}</div>
        <ul style="margin:5px 0 0 15px; padding:0; font-size:10px;">
          ${t.posExamples.map((ex) => `<li>${ex}</li>`).join('')}
        </ul>
      `;
    }
  }

  async function loadProfile() {
    try {
      const resp = await fetch(`/api/eco/profile?demoBadges=${demoBadges}`);
      if (!resp.ok) return;
      profileData = await resp.json();
      renderProfile(profileData);
    } catch (_) {}
  }

  function init() {
    createWidget();
    loadProfile();
    window.addEventListener('languagechange', applyLanguage);
    if (window._i18nReady && typeof window._i18nReady.then === 'function') {
      window._i18nReady.then(applyLanguage);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
