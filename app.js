/* ==========================================================================
   НейроШеф · Закрытый кабинет покупателя v2.0 · Web Crypto AES-256-GCM
   Zero External CDNs · Zero Unencrypted Content in Source
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "ns_club_key_v1";
  const STORAGE_THEME = "ns_club_theme_v1";
  const STORAGE_DEVICE = "ns_club_device_v1";
  const STORAGE_DONE = "ns_club_done_v1";
  const STORAGE_MODE = "ns_club_readmode_v1";
  const STORAGE_EMAIL = "ns_club_saved_email_v1";
  const STORAGE_BONUS3 = "ns_club_bonus3_v1";
  const STORAGE_VISITS = "ns_club_visits_v1";
  const STORAGE_PEAK_DISMISSED = "ns_club_peak_dismissed_v1";
  const STORAGE_DEVICE_ID = "ns_club_device_id_v1";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const detectedPlatform = detectPlatformInfo();

  const state = {
    activeKey: null,
    activeKeyId: null,
    masterCryptoKey: null,
    core: null,
    mediaUrls: new Map(),
    mediaPacks: { pc: "idle", mob: "idle", extra: "idle" },
    mediaLoading: false,
    mediaLoaded: false,
    tab: "start",
    bonusSub: "vpn", // vpn | flow | pdf | secret
    bonus3Unlocked: loadString(STORAGE_BONUS3, "") === "1",
    bonus3OwnerPreview: null, // null | "locked" | "unlocked"
    bonus3SimId: "",
    flowBypassDev: "",
    flowDemoUrls: {},
    flowDemoLoading: {},
    detectedPlatform,
    device: detectDefaultDevice(),
    deviceIsManual: Boolean(loadString(STORAGE_DEVICE, "")),
    readMode: loadReadMode(), // "list" | "wizard"
    stageStepIdx: { "stage-1": 0, "stage-2": 0, "stage-3": 0 },
    flippedImgs: new Set(), // img block keys manually flipped between mobile/pc
    savedEmail: loadString(STORAGE_EMAIL, ""),
    simStep: 0, // 0=open model, 1=pick image tab, 2=pick model, 3=send, 4=done
    simModel: "",
    doneStages: new Set(loadJson(STORAGE_DONE, [])),
    promptsIframeLoaded: false,
    assistantOpen: false,
    assistantIdx: null,
    assistantInited: false,
    liveChatOpen: false,
    liveChatReady: false,
    liveChatLoading: false,
    liveChatPendingOpen: false,
    liveChatOpenedOnce: false,
    liveChatLoadedAt: 0,
    offlineChatOpen: false,
    offlineChatSending: false,
    offlineChatSent: false,
    licenseModalOpen: false,
    deviceBindId: "",
    videoUrls: { mobile: null, pc: null },
    videoLoading: { mobile: false, pc: false },
    videoMode: null,
    webviewDismissed: false,
    visitCount: 1,
    visitCounted: false,
    vipPeakDismissed: (() => {
      try {
        return sessionStorage.getItem(STORAGE_PEAK_DISMISSED) === "1";
      } catch {
        return false;
      }
    })(),
  };

  function detectInAppBrowser() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("test_wv") === "1") return "Авито";
    const ua = navigator.userAgent || "";
    if (/Avito/i.test(ua)) return "Авито";
    if (/Telegram/i.test(ua)) return "Telegram";
    if (/VKAndroidApp|VKApp|Vkontakte/i.test(ua)) return "ВКонтакте";
    if (/Instagram/i.test(ua)) return "Instagram";
    if (/FBAN|FBAV/i.test(ua)) return "приложения";
    if (/WhatsApp|Viber|OKApp|Line\//i.test(ua)) return "мессенджера";
    if (/; wv\)/i.test(ua)) return "приложения";
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone = Boolean(window.navigator && window.navigator.standalone);
    if (isIos && !isStandalone && /AppleWebKit/i.test(ua) && !/Safari\//i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser/i.test(ua)) {
      return "приложения";
    }
    return null;
  }

  function getShareablePortalUrl() {
    const base = window.location.origin + window.location.pathname;
    if (state.activeKey) return `${base}?key=${encodeURIComponent(state.activeKey)}`;
    const inp = $("#keyInput");
    const typed = inp ? normalizeKeyInput(inp.value) : "";
    if (isValidKeyFormat(typed)) return `${base}?key=${encodeURIComponent(typed)}`;
    return window.location.href;
  }

  function renderWebviewBanner() {
    const mount = $("#webviewBannerMount");
    if (!mount) return;
    const appName = detectInAppBrowser();
    if (!appName || state.webviewDismissed) {
      mount.innerHTML = "";
      return;
    }
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    const stepsText = isIos
      ? "Нажмите значок компаса / «Поделиться» внизу экрана и выберите «Открыть в Safari» (или скопируйте ссылку ниже и вставьте в Safari)."
      : "Нажмите три точки «⋮» в правом верхнем углу и выберите «Открыть в Chrome» (или скопируйте ссылку ниже и вставьте в Chrome).";
    mount.innerHTML = `
      <div class="webview-banner" role="region" aria-label="Откройте в обычном браузере">
        <div class="webview-banner-inner">
          <div class="webview-banner-body">
            <div class="webview-banner-title">⚠️ Вы открыли кабинет внутри ${escapeHtml(appName)} — здесь регистрация и вход сбрасываются!</div>
            <div class="webview-banner-text">${escapeHtml(stepsText)}</div>
          </div>
          <div class="webview-banner-actions">
            <button type="button" class="btn btn-primary btn-sm" data-copy-portal-url="1">📋 Скопировать ссылку</button>
            <button type="button" class="webview-banner-close" data-dismiss-wv="1" aria-label="Скрыть">&times;</button>
          </div>
        </div>
      </div>
    `;
  }

  function detectPlatformInfo() {
    const ua = navigator.userAgent || "";
    const uad = navigator.userAgentData || null;
    const uadPlat = String((uad && uad.platform) || "").toLowerCase();
    const plat = String(navigator.platform || "").toLowerCase();
    const touchPts = Number(navigator.maxTouchPoints || 0);

    const isIpadOs = /ipad/i.test(ua) || (plat === "macintel" && touchPts > 1);
    const isIos = /iPhone|iPod/i.test(ua) || isIpadOs || uadPlat === "ios";
    const isAndroid = !isIos && (/Android/i.test(ua) || uadPlat === "android");

    let device = "pc";
    let osLabel = "ПК";
    if (isIos) {
      device = "iphone";
      osLabel = isIpadOs ? "iPad (iPadOS)" : "iPhone (iOS)";
    } else if (isAndroid) {
      device = "android";
      osLabel = "Android";
    } else if (/win/i.test(uadPlat) || /Windows/i.test(ua) || /win/i.test(plat)) {
      osLabel = "ПК (Windows)";
    } else if (/mac/i.test(uadPlat) || /Macintosh|Mac OS X/i.test(ua) || /mac/i.test(plat)) {
      osLabel = "ПК (macOS)";
    } else if (/linux/i.test(uadPlat) || /Linux/i.test(ua) || /linux/i.test(plat)) {
      osLabel = "ПК (Linux)";
    }

    const isYandex = /YaBrowser|YaApp_Android|YaApp_iOS/i.test(ua);
    let browserLabel = "";
    if (isYandex) browserLabel = "Яндекс Браузер";
    else if (/Edg|EdgiOS|EdgA/i.test(ua)) browserLabel = "Edge";
    else if (/OPR|Opera/i.test(ua)) browserLabel = "Opera";
    else if (/Firefox|FxiOS/i.test(ua)) browserLabel = "Firefox";
    else if (/CriOS|Chrome/i.test(ua)) browserLabel = "Chrome";
    else if (/Safari/i.test(ua)) browserLabel = "Safari";

    return {
      device,
      osLabel,
      browserLabel,
      isYandex,
      isTouch: touchPts > 0 || Boolean(uad && uad.mobile),
    };
  }

  function detectDefaultDevice() {
    try {
      const saved = localStorage.getItem(STORAGE_DEVICE);
      if (saved && ["iphone", "android", "pc"].includes(saved)) return saved;
    } catch {}
    return detectedPlatform.device;
  }

  function loadReadMode() {
    const saved = localStorage.getItem(STORAGE_MODE);
    if (saved === "list" || saved === "wizard") return saved;
    return "list";
  }

  function loadString(key, fallback = "") {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function isMobileDevice() {
    return state.device === "iphone" || state.device === "android";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg, durationMs = 2400) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), durationMs);
  }

  async function copyText(txt, okMsg = "Скопировано!", durationMs = 2400) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(txt);
      } else {
        const ta = document.createElement("textarea");
        ta.value = txt;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showToast(okMsg, durationMs);
    } catch {
      showToast("Выделите и скопируйте текст вручную", durationMs);
    }
  }

  // ==================== THEME ====================
  function initTheme() {
    const urlTheme = new URLSearchParams(window.location.search).get("theme");
    const saved = localStorage.getItem(STORAGE_THEME);
    const theme = urlTheme === "dark" || urlTheme === "light" ? urlTheme : saved || "dark";
    document.documentElement.setAttribute("data-theme", theme);

    const toggle = () => {
      const cur = document.documentElement.getAttribute("data-theme");
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem(STORAGE_THEME, next);
      } catch {}
      syncPromptsTheme(next);
    };
    $("#gateThemeToggle").addEventListener("click", toggle);
    $("#portalThemeToggle").addEventListener("click", toggle);
  }

  function syncPromptsTheme(theme) {
    if (!state.core) return;
    const t = theme || document.documentElement.getAttribute("data-theme") || "dark";
    const fullLink = $("#promptsFullLink");
    if (fullLink) {
      fullLink.href = `${state.core.links.promptsBaseUrl}?theme=${t}&v=22`;
    }
    if (state.promptsIframeLoaded) {
      const iframe = $("#promptsIframe");
      const loader = $("#promptsLoader");
      if (iframe) {
        const nextSrc = `${state.core.links.promptsBaseUrl}?theme=${t}&v=22`;
        if (iframe.src !== nextSrc) {
          if (loader) loader.hidden = false;
          iframe.src = nextSrc;
        }
      }
    }
  }

  // ==================== KEY NORMALIZATION ====================
  function normalizeKeyInput(raw) {
    const clean = String(raw || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    let body = clean;
    if (body.startsWith("NS")) body = body.slice(2);
    body = body.slice(0, 8);
    if (!body) return clean.startsWith("N") ? clean.slice(0, 2) : "";
    if (body.length <= 4) return `NS-${body}`;
    return `NS-${body.slice(0, 4)}-${body.slice(4, 8)}`;
  }

  function isValidKeyFormat(code) {
    return /^NS-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
  }

  // ==================== WEB CRYPTO VAULT ENGINE ====================
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToB64Url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function computeLookupId(keyCode) {
    const data = new TextEncoder().encode("ns-club-id-v1:" + keyCode);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return bytesToB64Url(hash).slice(0, 16);
  }

  async function unwrapMasterKey(keyCode, wrappedB64, iters) {
    const raw = b64ToBytes(wrappedB64);
    const salt = raw.subarray(0, 16);
    const iv = raw.subarray(16, 28);
    const ctWithTag = raw.subarray(28);

    const passKey = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(keyCode),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const derived = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: iters, hash: "SHA-256" },
      passKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const masterRaw = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, derived, ctWithTag);
    return crypto.subtle.importKey("raw", masterRaw, { name: "AES-GCM" }, false, ["decrypt"]);
  }

  async function decryptVaultBytes(masterCryptoKey, encArrayBuffer) {
    const u8 = new Uint8Array(encArrayBuffer);
    const iv = u8.subarray(0, 12);
    const ctWithTag = u8.subarray(12);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv }, masterCryptoKey, ctWithTag);
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
    if (typeof AbortController === "undefined") {
      return fetch(url, options);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  function normalizeVipCodeInput(raw) {
    const cyrMap = {
      А: "A",
      В: "B",
      С: "C",
      Е: "E",
      Н: "H",
      К: "K",
      М: "M",
      О: "O",
      Р: "P",
      Т: "T",
      Х: "X",
      У: "Y",
    };
    return String(raw || "")
      .trim()
      .toUpperCase()
      .replace(/[АВСЕНКМОРТХУ]/g, (ch) => cyrMap[ch] || ch)
      .replace(/[\s\-–—]+/g, "");
  }

  async function attemptUnlock(rawCode, silent = false) {
    const code = normalizeKeyInput(rawCode);
    const errEl = $("#gateError");
    if (!silent) errEl.hidden = true;

    if (!window.crypto || !window.crypto.subtle) {
      showGateError("Ваш браузер не поддерживает Web Crypto API. Откройте ссылку по HTTPS в современном браузере.");
      return false;
    }

    if (!isValidKeyFormat(code)) {
      if (!silent) showGateError("Введите полный персональный ключ в формате NS-XXXX-XXXX.");
      return false;
    }

    setUnlockBusy(true);
    try {
      const keysResp = await fetchWithTimeout("keys.json?v=3", { cache: "no-cache" }, 12000);
      if (!keysResp.ok) throw new Error("Не удалось загрузить файл проверки ключей.");
      const keysData = await keysResp.json();

      const lookupId = await computeLookupId(code);
      const wrapped = keysData.keys && keysData.keys[lookupId];
      if (!wrapped) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
        if (!silent) {
          showGateError("Ключ не найден или был отозван. Проверьте правильность символов или напишите продавцу на Авито.");
        }
        return false;
      }

      const masterCryptoKey = await unwrapMasterKey(code, wrapped, keysData.iters || 100000);

      const coreResp = await fetchWithTimeout("vault-core.enc?v=81", { cache: "no-cache" }, 15000);
      if (!coreResp.ok) throw new Error("Не удалось загрузить защищённые данные кабинета.");
      const coreDecrypted = await decryptVaultBytes(masterCryptoKey, await coreResp.arrayBuffer());
      const core = JSON.parse(new TextDecoder("utf-8").decode(coreDecrypted));

      state.activeKey = code;
      state.activeKeyId = lookupId;
      state.masterCryptoKey = masterCryptoKey;
      state.core = core;

      try {
        localStorage.setItem(STORAGE_KEY, code);
      } catch {}

      enterPortal();
      loadVaultMediaInBackground();
      return true;
    } catch (err) {
      console.error(err);
      if (!silent) {
        const isTimeout = err && err.name === "AbortError";
        showGateError(
          isTimeout
            ? "Сервер долго не отвечает — проверьте интернет (или на 10 секунд смените сеть / отключите прокси) и нажмите «Открыть доступ» ещё раз."
            : "Не удалось расшифровать доступ с этим ключом. Проверьте интернет, ключ или обновите страницу."
        );
      }
      return false;
    } finally {
      setUnlockBusy(false);
    }
  }

  const MEDIA_PACK_URLS = {
    pc: "vault-media-pc.enc?v=1",
    mob: "vault-media-mob.enc?v=1",
    extra: "vault-media-extra.enc?v=9",
  };
  const MEDIA_PACK_EST_BYTES = {
    pc: 1592000,
    mob: 1498000,
    extra: 1624000,
  };

  function packForImageId(id) {
    if (!id) return "extra";
    if (id.startsWith("mob_")) return "mob";
    if (/^img_0(?:[0-2]\d|3\d)$/.test(id)) return "pc";
    return "extra";
  }

  function updatePackPlaceholders(packName, text, isError = false) {
    $$("img[data-vault-img]").forEach((img) => {
      if (state.mediaUrls.has(img.dataset.vaultImg)) return;
      if (packForImageId(img.dataset.vaultImg) !== packName) return;
      const wrap = img.closest(".vault-img-wrap");
      if (!wrap) return;
      wrap.classList.toggle("load-failed", isError);
      const oldRetry = $(".vault-img-retry", wrap);
      if (isError) {
        wrap.removeAttribute("data-load-label");
        if (!oldRetry) {
          const box = document.createElement("div");
          box.className = "vault-img-retry";
          box.innerHTML = '<span>Не удалось загрузить скриншоты</span><button type="button" class="btn btn-outline btn-xs" data-retry-media>🔄 Повторить</button>';
          wrap.appendChild(box);
        }
      } else {
        if (oldRetry) oldRetry.remove();
        wrap.setAttribute("data-load-label", text);
      }
    });
  }

  async function fetchArrayBufferWithProgress(url, onPct, timeoutMs = 60000, fallbackBytes = 1550000) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const cl = parseInt(resp.headers.get("Content-Length") || "0", 10);
      const total = cl > 10000 ? cl : fallbackBytes;
      if (!resp.body || !resp.body.getReader) {
        return await resp.arrayBuffer();
      }
      const reader = resp.body.getReader();
      const chunks = [];
      let received = 0;
      let lastPct = -1;
      if (onPct) onPct(1);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          const pct = Math.min(99, Math.max(1, Math.round((received / total) * 100)));
          if (pct - lastPct >= 4 || pct === 99) {
            lastPct = pct;
            if (onPct) onPct(pct);
          }
        }
      }
      const out = new Uint8Array(received);
      let off = 0;
      for (const c of chunks) {
        out.set(c, off);
        off += c.byteLength;
      }
      return out.buffer;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function loadMediaPack(packName) {
    if (!state.masterCryptoKey || !MEDIA_PACK_URLS[packName]) return false;
    const st = state.mediaPacks[packName];
    if (st === "loading" || st === "loaded") return st === "loaded";
    state.mediaPacks[packName] = "loading";
    updatePackPlaceholders(packName, "Загрузка скриншотов... 1%");
    const urlBase = MEDIA_PACK_URLS[packName];
    const delays = [0, 1500, 3500];
    try {
      let arrBuf = null;
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) await new Promise((r) => setTimeout(r, delays[attempt]));
        try {
          const fetchUrl = attempt === 0 ? urlBase : `${urlBase}&r=${attempt}_${Date.now()}`;
          arrBuf = await fetchArrayBufferWithProgress(
            fetchUrl,
            (pct) => updatePackPlaceholders(packName, `Загрузка скриншотов... ${pct}%`),
            60000,
            MEDIA_PACK_EST_BYTES[packName] || 1550000
          );
          if (arrBuf && arrBuf.byteLength > 32) break;
        } catch (err) {
          console.warn(`Media pack "${packName}" attempt ${attempt + 1} failed:`, err);
        }
      }
      if (!arrBuf) {
        state.mediaPacks[packName] = "error";
        updatePackPlaceholders(packName, "", true);
        return false;
      }
      updatePackPlaceholders(packName, "Расшифровка...");
      const decrypted = await decryptVaultBytes(state.masterCryptoKey, arrBuf);
      const plain = new Uint8Array(decrypted);
      const view = new DataView(plain.buffer, plain.byteOffset, 4);
      const manifestLen = view.getUint32(0, false);
      const manifest = JSON.parse(new TextDecoder("utf-8").decode(plain.subarray(4, 4 + manifestLen)));
      const dataStart = 4 + manifestLen;

      for (const item of manifest) {
        const slice = plain.subarray(dataStart + item.offset, dataStart + item.offset + item.len);
        const blobUrl = URL.createObjectURL(new Blob([slice], { type: "image/webp" }));
        state.mediaUrls.set(item.id, blobUrl);
      }
      state.mediaPacks[packName] = "loaded";
      state.mediaLoaded = true;
      hydrateVaultImages();
      return true;
    } catch (e) {
      console.error(`Media pack "${packName}" decrypt error:`, e);
      state.mediaPacks[packName] = "error";
      updatePackPlaceholders(packName, "", true);
      return false;
    }
  }

  async function loadVaultMediaInBackground() {
    if (!state.masterCryptoKey) return;
    const primary = state.device === "pc" ? "pc" : "mob";
    await loadMediaPack(primary);
    // Quietly preload bonuses/VPN/Flow pack after primary screenshots are already visible
    if (state.masterCryptoKey && state.mediaPacks.extra === "idle") {
      loadMediaPack("extra");
    }
  }

  function hydrateVaultImages(root = document) {
    const neededPacks = new Set();
    $$("img[data-vault-img]", root).forEach((img) => {
      const id = img.dataset.vaultImg;
      const url = state.mediaUrls.get(id);
      if (url) {
        if (img.getAttribute("src") !== url) {
          img.src = url;
          img.classList.add("loaded");
          const wrap = img.closest(".vault-img-wrap");
          if (wrap) {
            wrap.classList.remove("loading", "load-failed");
            wrap.removeAttribute("data-load-label");
            const oldRetry = $(".vault-img-retry", wrap);
            if (oldRetry) oldRetry.remove();
            wrap.dataset.zoomSrc = url;
          }
        }
      } else {
        const pk = packForImageId(id);
        if (state.mediaPacks[pk] === "idle") neededPacks.add(pk);
      }
    });
    neededPacks.forEach((pk) => loadMediaPack(pk));
  }

  function showGateError(msg) {
    const el = $("#gateError");
    el.textContent = msg;
    el.hidden = false;
  }

  function setUnlockBusy(busy) {
    const btn = $("#unlockBtn");
    btn.disabled = busy;
    $(".btn-label", btn).textContent = busy ? "Проверяем ключ..." : "Открыть доступ";
    $(".btn-spinner", btn).hidden = !busy;
  }

  // ==================== RICH CONTENT RENDERER (WITH DEVICE-MATCHED SCREENSHOTS) ====================
  function renderBlocksHTML(blocks, scopeKey = "g") {
    return blocks
      .map((b, idx) => {
        if (b.type === "heading") {
          const tag = b.level <= 2 ? "h2" : "h3";
          const cls = b.level <= 2 ? "rich-h2" : "rich-h3";
          const idAttr = b.anchorId ? ` id="${escapeHtml(b.anchorId)}"` : "";
          return `<${tag} class="${cls}"${idAttr}>${escapeHtml(b.text)}</${tag}>`;
        }
        if (b.type === "p") {
          return `<p class="rich-p">${b.html}</p>`;
        }
        if (b.type === "ul" || b.type === "ol") {
          const items = b.items.map((it) => `<li>${it.html}</li>`).join("");
          return `<${b.type} class="rich-list">${items}</${b.type}>`;
        }
        if (b.type === "callout") {
          return `<div class="rich-callout">${b.html}</div>`;
        }
        if (b.type === "code") {
          return `<pre class="rich-code">${escapeHtml(b.text)}</pre>`;
        }
        if (b.type === "hr") {
          return `<hr class="rich-hr" />`;
        }
        if (b.type === "image") {
          const hasTwin = Boolean(b.mobileId);
          const flipKey = `${scopeKey}:${b.id}:${idx}`;
          const flipped = state.flippedImgs.has(flipKey);
          const showMobile = hasTwin && (isMobileDevice() ? !flipped : flipped);
          const activeImgId = showMobile ? b.mobileId : b.id;

          const url = state.mediaUrls.get(activeImgId) || "";
          const loadedCls = url ? "loaded" : "";
          const wrapCls = `${url ? "" : "loading"} ${showMobile ? "is-mobile" : ""}`;
          const capHtml = b.caption ? `<figcaption class="vault-caption">${escapeHtml(b.caption)}</figcaption>` : "";
          const mobileNoteHtml =
            showMobile && b.mobileNote ? `<div class="vault-mobile-note">📱 ${escapeHtml(b.mobileNote)}</div>` : "";

          const barHtml = hasTwin
            ? `
              <div class="vault-figure-bar">
                <span class="vault-device-tag ${showMobile ? "is-mobile" : ""}">
                  ${
                    showMobile
                      ? `📱 Вид на телефоне (${state.device === "iphone" ? "iPhone" : "Android / iOS"})`
                      : `<span class="vault-dots"><i></i><i></i><i></i></span> 💻 Вид на ПК`
                  }
                </span>
                <button type="button" class="vault-flip-btn" data-flip-img="${escapeHtml(flipKey)}">
                  ${showMobile ? "Показать на ПК" : "Показать на телефоне"}
                </button>
              </div>
            `
            : "";

          return `
            <figure class="vault-figure">
              ${barHtml}
              <div class="vault-img-wrap ${wrapCls}" ${url ? `data-zoom-src="${url}"` : ""} data-zoom-cap="${escapeHtml(b.caption || (showMobile ? "Мобильный интерфейс" : "Скриншот инструкции"))}">
                <img data-vault-img="${escapeHtml(activeImgId)}" ${url ? `src="${url}"` : ""} class="${loadedCls}" alt="${escapeHtml(b.caption || "Скриншот шага")}" />
              </div>
              ${mobileNoteHtml}
              ${capHtml}
            </figure>
          `;
        }
        return "";
      })
      .join("");
  }

  // ==================== EMAIL TYPO CHECKER WIDGET ====================
  function evaluateEmail(raw) {
    const cfg = state.core.emailCheck;
    const trimmed = String(raw || "").trim();
    if (!trimmed) return null;

    if (/\s/.test(trimmed)) {
      return {
        kind: "err",
        msg: "В адресе есть пробел — удалите его, иначе при входе выдаст ошибку.",
      };
    }
    const lower = trimmed.toLowerCase();
    const parts = lower.split("@");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return {
        kind: "warn",
        msg: `Введите полный адрес целиком, например: ${cfg.placeholder}`,
      };
    }
    const [user, dom] = parts;
    if (cfg.badTypos.includes(dom)) {
      const fixed = `${user}@${cfg.targetDomain}`;
      return {
        kind: "err",
        msg: `Опечатка в домене «@${dom}»! Должно быть «@${cfg.targetDomain}».`,
        fix: fixed,
      };
    }
    if (cfg.blockedRu.some((d) => dom === d || dom.endsWith("." + d))) {
      return {
        kind: "err",
        msg: `Почта @${dom} не подходит! Для получения доступа на платформе с ИИ нужна строго почта @${cfg.targetDomain} — иначе возможны ошибки при работе и значительно меньшие лимиты.`,
      };
    }
    const allowed = Array.isArray(cfg.allowedDomains) && cfg.allowedDomains.length ? cfg.allowedDomains : [cfg.targetDomain];
    if (dom === cfg.targetDomain) {
      return {
        kind: "ok",
        msg: `✓ Формат идеальный! Адрес сохранён только в вашем браузере — можно копировать на Этапе 2.`,
      };
    }
    if (allowed.includes(dom)) {
      return {
        kind: "ok",
        msg: `✓ Отлично! Почта @${dom} — родной домен Microsoft, подходит на 100%. Адрес сохранён в браузере — смело переходите к Этапу 2.`,
      };
    }
    return {
      kind: "err",
      msg: `Почта @${dom} не подходит! Для получения доступа на платформе с ИИ нужна строго почта @${cfg.targetDomain} — с любой другой почтой возможны ошибки и значительно меньшие лимиты.`,
    };
  }

  function renderEmailHelperHTML() {
    const cfg = state.core.emailCheck;
    const check = evaluateEmail(state.savedEmail);
    const altList = (cfg.allowedDomains || []).filter((d) => d !== cfg.targetDomain);
    const altHint = altList.length ? ` (также подходят старые ящики Microsoft ${altList.map((d) => "@" + d).join(" / ")})` : "";
    const statusHtml = check
      ? `
        <div class="email-status ${check.kind}">
          ${escapeHtml(check.msg)}
          ${check.fix ? `<button type="button" class="btn btn-primary btn-sm" style="margin-left:8px" data-fix-email="${escapeHtml(check.fix)}">Исправить на ${escapeHtml(check.fix)}</button>` : ""}
        </div>
      `
      : "";

    return `
      <div class="email-helper-card">
        <div class="email-helper-title">🛡️ Проверьте и сохраните вашу новую почту от опечаток</div>
        <div style="font-size:13px;color:var(--text-secondary)">
          Подходит почта @${escapeHtml(cfg.targetDomain)}${escapeHtml(altHint)}. Адрес хранится только у вас в браузере (никуда не отправляется) — проверим формат и дадим кнопку копирования на Этапе 2.
        </div>
        <div class="email-helper-row">
          <input type="text" id="emailCheckInput" value="${escapeHtml(state.savedEmail)}" placeholder="${escapeHtml(cfg.placeholder)}" autocomplete="off" spellcheck="false" />
          <button type="button" class="btn btn-primary btn-sm" id="copySavedEmailBtn" ${!state.savedEmail.trim() ? "disabled" : ""}>Копировать email</button>
        </div>
        <div id="emailCheckStatus">${statusHtml}</div>
      </div>
    `;
  }

  function renderSavedEmailQuickBar() {
    const check = evaluateEmail(state.savedEmail);
    if (!state.savedEmail.trim() || !check || check.kind !== "ok") return "";
    return `
      <div class="saved-email-bar">
        <span>Ваша проверенная почта для входа на платформу: <code>${escapeHtml(state.savedEmail.trim())}</code></span>
        <button type="button" class="btn btn-primary btn-sm" data-copy-text="${escapeHtml(state.savedEmail.trim())}">Скопировать email</button>
      </div>
    `;
  }

  // ==================== INTERACTIVE DEVICE-MATCHED PLATFORM SIMULATOR ====================
  function renderPlatformSimulatorHTML() {
    const sim = state.core.simulator;
    const mobile = isMobileDevice();
    const s = state.simStep;

    const instructions = [
      `Шаг 1 из 4 · Нажмите на кнопку «Model ⌄» (${mobile ? "справа внизу на телефоне" : "в нижней панели окна на ПК"})`,
      "Шаг 2 из 4 · Нажмите на 3-ю вкладку «🖼 Картинка (Image)»",
      "Шаг 3 из 4 · Выберите модель для генерации или ретуши фото",
      "Шаг 4 из 4 · Промпт готов! При необходимости нажмите «+» (загрузить фото) и нажмите «→» (Отправить)",
      "🎉 Отлично! Вы за 10 секунд освоили интерфейс платформы — теперь смело повторяйте на реальном сайте!",
    ];

    const sheetOpen = s === 1 || s === 2;
    const showModels = s === 2;
    const chosenModel = state.simModel || "Model ⌄";

    const sheetHtml = sheetOpen
      ? `
        <div class="sim-sheet">
          <div style="font-size:11.5px;color:#9ca3af;font-weight:700">${showModels ? "Top Image Models" : "Выберите категорию моделей:"}</div>
          <div class="sim-cat-tabs">
            <button type="button" class="sim-cat-btn">T Текст</button>
            <button type="button" class="sim-cat-btn">&lt;/&gt; Код</button>
            <button type="button" class="sim-cat-btn ${s === 1 ? "sim-pulse" : "active"}" data-sim-action="image-tab">🖼 Картинка</button>
            <button type="button" class="sim-cat-btn">🌐 Поиск</button>
          </div>
          ${
            showModels
              ? sim.models
                  .map(
                    (m) => `
                <button type="button" class="sim-model-opt sim-pulse" data-sim-model="${escapeHtml(m.id)}">
                  <strong>${escapeHtml(m.id)} · ${escapeHtml(m.badge)}</strong>
                  <small>${escapeHtml(m.desc)}</small>
                </button>
              `
                  )
                  .join("")
              : `<div style="font-size:12px;color:#9ca3af">Нажмите на подсвеченную вкладку «🖼 Картинка», чтобы открыть фото-модели.</div>`
          }
        </div>
      `
      : s === 4
      ? `
        <div class="sim-done-banner">
          <div><strong>🎉 Запрос отправлен в ${escapeHtml(chosenModel)}!</strong></div>
          <div style="font-size:12.5px">На реальной платформе картинка появится здесь через 20–40 секунд.</div>
          <button type="button" class="btn btn-outline btn-sm" data-sim-action="reset">Пройти тренажёр ещё раз</button>
        </div>
      `
      : `<div style="text-align:center;color:#9ca3af;font-size:15px;font-weight:700;padding:18px 0">🏛 ${escapeHtml(sim.brand)} · ${mobile ? "Мобильный экран" : "Экран ПК"}</div>`;

    return `
      <div class="sim-card" id="platformSimulator">
        <div class="sim-head">
          <div>
            <h3>🎮 Интерактивный тренажёр интерфейса (${mobile ? "вид на телефоне" : "вид на ПК"})</h3>
            <p>Потренируйтесь за 10 секунд нажимать нужные кнопки ровно там, где они находятся на вашем устройстве.</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-sim-action="reset">Сначала</button>
        </div>

        <div class="sim-instruction">
          <span>${escapeHtml(instructions[s])}</span>
          ${s < 4 ? `<span style="font-size:11.5px;opacity:0.85">Нажимайте на пульсирующую кнопку ↓</span>` : ""}
        </div>

        <div class="sim-shell ${mobile ? "is-mobile" : "is-pc"}">
          ${
            mobile
              ? `<div class="sim-mobile-notch"></div>`
              : `<div class="sim-pc-bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span style="margin-left:6px">${escapeHtml(sim.brand)} · Desktop</span></div>`
          }
          <div class="sim-viewport">
            <div class="sim-top-mock">
              <span class="sim-logo-mock">${mobile ? "☰" : `🏛 ${escapeHtml(sim.brand)}`}</span>
              <span>${mobile ? "Профиль · Вошли ✓" : "Режим: Chat / Direct · Вошли ✓"}</span>
            </div>

            ${sheetHtml}

            <div class="sim-prompt-mock">
              <div class="sim-prompt-txt ${s < 3 ? "placeholder" : ""}">
                ${s >= 3 ? escapeHtml(sim.samplePrompt) : "Ask anything..."}
              </div>
              <div class="sim-prompt-bar">
                <div class="sim-bar-left">
                  <button type="button" class="sim-btn" title="Прикрепить своё фото для ретуши" data-sim-action="plus">+</button>
                  <button type="button" class="sim-btn">Chat ⌄</button>
                </div>
                <div class="sim-bar-right">
                  <button type="button" class="sim-btn ${s === 0 ? "sim-pulse" : ""}" data-sim-action="open-model">${escapeHtml(chosenModel)}</button>
                  <button type="button" class="sim-btn sim-btn-send ${s === 3 ? "sim-pulse" : ""}" data-sim-action="send">→</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== PORTAL RENDERING ====================
  function enterPortal() {
    $("#gateScreen").hidden = true;
    $("#portalShell").hidden = false;
    $("#activeKeyBadge").textContent = `🔑 ${state.activeKey}`;
    renderFooterLicense();

    const params = new URLSearchParams(window.location.search);
    const urlTab = params.get("tab");
    const urlSub = params.get("sub");
    const urlDev = params.get("device");
    const urlMode = params.get("mode");

    if (urlDev && ["iphone", "android", "pc"].includes(urlDev)) {
      state.device = urlDev;
      state.deviceIsManual = urlDev !== state.detectedPlatform.device;
    }
    if (urlMode && ["list", "wizard"].includes(urlMode)) {
      state.readMode = urlMode;
    }
    if (urlSub && ["flow", "vpn", "pdf", "secret"].includes(urlSub)) {
      state.bonusSub = urlSub;
    }

    if (!state.visitCounted) {
      state.visitCounted = true;
      const prevVisits = parseInt(loadString(STORAGE_VISITS, "0"), 10) || 0;
      state.visitCount = prevVisits + 1;
      try {
        localStorage.setItem(STORAGE_VISITS, String(state.visitCount));
      } catch {}
    }

    renderStartTab();
    renderHelpTab();
    renderPromptsTab();
    renderBonusesTab();
    updateBonusNavBadge();
    initAssistant();

    if (urlTab && ["start", "help", "prompts", "bonuses"].includes(urlTab)) {
      switchTab(urlTab);
    } else {
      switchTab("start");
    }
  }

  function getDeviceVpnAnchor() {
    const dev = state.core && state.core.deviceGuides && state.core.deviceGuides[state.device];
    if (dev && dev.arenaSetup && dev.arenaSetup.vpnAnchor) return dev.arenaSetup.vpnAnchor;
    return state.device === "iphone" ? "vpn-iphone" : "vpn-main";
  }

  function renderStageDeviceHint(stageId) {
    const dev = state.core && state.core.deviceGuides && (state.core.deviceGuides[state.device] || state.core.deviceGuides.pc);
    const setup = dev && dev.arenaSetup;
    if (!setup) return "";
    const tip = stageId === "stage-1" ? setup.stage1Tip : stageId === "stage-2" ? setup.stage2Tip : "";
    if (!tip) return "";
    const icon = state.device === "iphone" ? "📱" : state.device === "android" ? "🤖" : "💻";
    const label = dev.shortLabel || dev.label || "";
    return `
      <div class="stage-device-hint">
        <span class="stage-device-hint-ico" aria-hidden="true">${icon}</span>
        <div class="stage-device-hint-body">
          <div class="stage-device-hint-title">Настройка под ваш ${escapeHtml(label)}</div>
          <div class="stage-device-hint-text">${escapeHtml(tip)}</div>
        </div>
      </div>
    `;
  }

  function renderStage2VpnStrip() {
    const devLabel = state.device === "iphone" ? "для iPhone" : state.device === "android" ? "для Android" : "для ПК";
    return `
      <div class="vpn-quick-strip">
        <span>🌐 <strong>Не открывается сайт платформы?</strong> Включите бесплатный VPN ${devLabel} — настройка занимает 2 минуты.</span>
        <button type="button" class="btn btn-vpn btn-sm" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${getDeviceVpnAnchor()}">🛡️ Открыть бесплатный VPN &rarr;</button>
      </div>
    `;
  }

  function renderStage3NextBox() {
    const core = state.core;
    const sc = core && core.secretBonus && core.secretBonus.stage3Card;
    const vipOpen = isBonus3Open(core);
    const vipCardHtml = sc
      ? `
          <div class="next-mini-card is-vip ${vipOpen ? "is-unlocked" : ""}">
            <div class="next-mini-head">
              <strong>${escapeHtml(sc.title)}</strong>
              <span class="next-vip-pill ${vipOpen ? "is-unlocked" : ""}">${escapeHtml(vipOpen ? sc.pillUnlocked : sc.pillLocked)}</span>
            </div>
            <p>${escapeHtml(vipOpen ? sc.descUnlocked : sc.descLocked)}</p>
            <button type="button" class="btn ${vipOpen ? "btn-outline" : "btn-primary"} btn-sm" data-jump-tab="bonuses" data-jump-sub="secret">${escapeHtml(vipOpen ? sc.ctaUnlocked : sc.ctaLocked)}</button>
          </div>
        `
      : "";
    return `
      <div class="stage3-next-box">
        <div class="stage3-next-head">
          <h3>🎁 Ваши бонусы уже открыты в этом кабинете</h3>
          <p>Не нужно придумывать запросы с нуля — загляните в готовые промпты и дополнительные ИИ-платформы:</p>
        </div>
        <div class="stage3-next-grid">
          <div class="next-mini-card">
            <div class="next-mini-head">
              <strong>🎨 База 10 000 промптов</strong>
            </div>
            <p>106+ живых примеров фото и видео, слайдеры «До / После», 37 разделов на все случаи жизни и удобный конструктор.</p>
            <button type="button" class="btn ${vipOpen || !sc ? "btn-primary" : "btn-outline"} btn-sm" data-jump-tab="prompts">Открыть базу &rarr;</button>
          </div>
          <div class="next-mini-card">
            <div class="next-mini-head">
              <strong>🍌 Бонусная студия</strong>
            </div>
            <p>Новейшие фото и ретушь + видеоролики со звуком с простым бесплатным обходом из РФ.</p>
            <button type="button" class="btn btn-outline btn-sm" data-jump-tab="bonuses" data-jump-sub="flow">Открыть гайд &rarr;</button>
          </div>
          <div class="next-mini-card">
            <div class="next-mini-head">
              <strong>📘 PDF-сборник v2.0</strong>
            </div>
            <p>259 страниц с примерами «До / После», оглавлением и таблицей лучших моделей — можно скачать навсегда.</p>
            <a class="btn btn-outline btn-sm" href="${escapeHtml(core.links.pdfUrl)}" target="_blank" rel="noopener noreferrer">Скачать PDF &nearr;</a>
          </div>
          ${vipCardHtml}
        </div>
      </div>
    `;
  }

  function renderStagePrimaryAction(st) {
    const act = st && st.primaryAction;
    if (!act || !act.url) return "";
    const mob = act.mobileApps && act.mobileApps[state.device];
    if (mob && mob.url) {
      return `
        <div class="stage-primary-cta is-mobile-app-first">
          ${mob.badge ? `<span class="stage-cta-badge">${escapeHtml(mob.badge)}</span>` : ""}
          <div class="stage-cta-btns">
            <a class="btn btn-primary stage-primary-btn" href="${escapeHtml(mob.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(mob.label)}</a>
            <a class="btn btn-outline stage-secondary-btn" href="${escapeHtml(act.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(mob.secondaryLabel || act.label)}</a>
          </div>
          ${mob.note ? `<span class="stage-primary-note">${escapeHtml(mob.note)}</span>` : ""}
        </div>
      `;
    }
    return `
      <div class="stage-primary-cta">
        <a class="btn btn-primary stage-primary-btn" href="${escapeHtml(act.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(act.label)}</a>
        ${act.note ? `<span class="stage-primary-note">${escapeHtml(act.note)}</span>` : ""}
      </div>
    `;
  }

  function renderStageBlockRescue(st) {
    const br = st && st.blockRescue;
    const steps = (br && br.byDevice && br.byDevice[state.device]) || (br && br.steps);
    if (!br || !br.summary || !Array.isArray(steps) || !steps.length) return "";
    return `
      <details class="stage-block-rescue">
        <summary class="stage-block-rescue-sum">${escapeHtml(br.summary)}</summary>
        <div class="stage-block-rescue-body">
          ${steps.map((s) => `<p>${s}</p>`).join("")}
        </div>
      </details>
    `;
  }

  function renderStageCriticalRules(st) {
    const cr = st && st.criticalRules;
    const items = (cr && cr.byDevice && cr.byDevice[state.device]) || (cr && cr.items);
    if (!cr || !Array.isArray(items) || !items.length) return "";
    const isStop = cr.variant === "stop";
    return `
      <div class="stage-rules-card${isStop ? " is-stop-rules" : ""}" role="note" aria-label="${escapeHtml(cr.title)}">
        <div class="stage-rules-head">
          <span class="stage-rules-badge">${escapeHtml(cr.badge)}</span>
          <h3 class="stage-rules-title">${escapeHtml(cr.title)}</h3>
        </div>
        <div class="stage-rules-grid">
          ${items
            .map(
              (item) => `
                <div class="stage-rule-item">
                  <span class="stage-rule-ico" aria-hidden="true">${item.num ? `<span class="stage-rule-num">${escapeHtml(item.num)}</span>` : ""}${item.icon}</span>
                  <div class="stage-rule-body">
                    <div class="stage-rule-title">${escapeHtml(item.title)}</div>
                    <div class="stage-rule-desc">${item.desc}</div>
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function getScrollOffset(extra = 14) {
    const topbar = $(".topbar");
    const barH = topbar ? topbar.getBoundingClientRect().height : 64;
    return Math.ceil(barH) + extra;
  }

  function scrollToElement(el, behavior = "smooth", extra = 14) {
    if (!el) return;
    const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - getScrollOffset(extra)));
    window.scrollTo({ top, left: 0, behavior });
  }

  function preserveVisualAnchor(anchorEl, findAfterRender, renderFn) {
    const beforeTop = anchorEl ? anchorEl.getBoundingClientRect().top : null;
    const beforeY = window.scrollY;
    renderFn();
    if (beforeTop !== null && typeof findAfterRender === "function") {
      const nextEl = findAfterRender();
      if (nextEl) {
        const afterTop = nextEl.getBoundingClientRect().top;
        const delta = afterTop - beforeTop;
        if (Math.abs(delta) > 1) {
          window.scrollTo({ top: Math.max(0, Math.round(window.scrollY + delta)), left: 0, behavior: "instant" });
        }
        return;
      }
    }
    window.scrollTo({ top: beforeY, left: 0, behavior: "instant" });
  }

  function renderStageWizardInnerHTML(st, nextStage, extraBottom) {
    const idx = Math.max(0, Math.min(state.stageStepIdx[st.id] || 0, st.steps.length - 1));
    const curStep = st.steps[idx];
    const isLast = idx === st.steps.length - 1;
    return `
      <div class="wizard-top">
        <span class="wizard-counter">${escapeHtml(curStep.label)} · (${idx + 1} из ${st.steps.length})</span>
        <div class="wizard-dots">
          ${st.steps
            .map(
              (_, i) =>
                `<button type="button" class="wizard-dot ${i === idx ? "active" : i < idx ? "passed" : ""}" data-wiz-stage="${st.id}" data-wiz-idx="${i}">${i + 1}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="wizard-step-card">
        ${renderBlocksHTML(curStep.blocks, `${st.id}-w${idx}`)}
      </div>

      ${isLast ? extraBottom : ""}

      <div class="wizard-nav">
        <button type="button" class="btn btn-outline btn-sm" data-wiz-stage="${st.id}" data-wiz-idx="${idx - 1}" ${idx === 0 ? "disabled" : ""}>&larr; Назад</button>
        ${
          !isLast
            ? `<button type="button" class="btn btn-primary btn-sm" data-wiz-stage="${st.id}" data-wiz-idx="${idx + 1}">Следующий шаг &rarr;</button>`
            : nextStage
            ? `<button type="button" class="btn btn-primary btn-sm" data-finish-stage="${st.id}" data-next-anchor="#${nextStage.id}">✓ Завершить этап и к Этапу ${nextStage.num} &rarr;</button>`
            : `<button type="button" class="btn btn-primary btn-sm" data-finish-stage="${st.id}" data-jump-tab="prompts">✓ Готово! К 10 000 промптам &rarr;</button>`
        }
      </div>
    `;
  }

  function wireEmailHelper(root = document) {
    const emailInp = $("#emailCheckInput", root);
    if (emailInp && !emailInp.dataset.wired) {
      emailInp.dataset.wired = "1";
      emailInp.addEventListener("input", () => {
        state.savedEmail = emailInp.value;
        try {
          localStorage.setItem(STORAGE_EMAIL, state.savedEmail);
        } catch {}
        const statusWrap = $("#emailCheckStatus");
        const copyBtn = $("#copySavedEmailBtn");
        if (copyBtn) copyBtn.disabled = !state.savedEmail.trim();
        const check = evaluateEmail(state.savedEmail);
        if (statusWrap) {
          statusWrap.innerHTML = check
            ? `<div class="email-status ${check.kind}">${escapeHtml(check.msg)}${
                check.fix
                  ? `<button type="button" class="btn btn-primary btn-sm" style="margin-left:8px" data-fix-email="${escapeHtml(check.fix)}">Исправить на ${escapeHtml(check.fix)}</button>`
                  : ""
              }</div>`
            : "";
        }
      });
    }

    const copyEmailBtn = $("#copySavedEmailBtn", root);
    if (copyEmailBtn && !copyEmailBtn.dataset.wired) {
      copyEmailBtn.dataset.wired = "1";
      copyEmailBtn.addEventListener("click", () => {
        const val = state.savedEmail.trim();
        if (val) copyText(val, "Почта скопирована — вставьте её на Этапе 2!");
      });
    }
  }

  function updateStageWizardInPlace(sid) {
    const core = state.core;
    if (!core || !core.main || !Array.isArray(core.main.stages)) return false;
    const stages = core.main.stages;
    const stIdx = stages.findIndex((s) => s.id === sid);
    if (stIdx < 0) return false;
    const st = stages[stIdx];
    const nextStage = stages[stIdx + 1];
    const wizBox = $(`#${sid} .wizard-box`);
    if (!wizBox || !Array.isArray(st.steps) || st.steps.length <= 1) return false;
    const extraBottom = st.id === "stage-1" ? renderEmailHelperHTML() : st.id === "stage-3" ? renderStage3NextBox() : "";
    wizBox.innerHTML = renderStageWizardInnerHTML(st, nextStage, extraBottom);
    hydrateVaultImages(wizBox);
    if (st.id === "stage-1") wireEmailHelper(wizBox);
    return true;
  }

  function renderStageBodyHTML(st, nextStage) {
    const primaryCta = renderStagePrimaryAction(st);
    const rulesCard = renderStageCriticalRules(st);
    const extraTop =
      st.id === "stage-1"
        ? `${rulesCard}${primaryCta}${renderStageBlockRescue(st)}${renderStageDeviceHint("stage-1")}`
        : st.id === "stage-2"
        ? `${primaryCta}${rulesCard}${renderStageDeviceHint("stage-2")}${renderSavedEmailQuickBar()}${renderStage2VpnStrip()}`
        : primaryCta;
    const extraBottom = st.id === "stage-1" ? renderEmailHelperHTML() : st.id === "stage-3" ? renderStage3NextBox() : "";

    if (state.readMode === "wizard" && Array.isArray(st.steps) && st.steps.length > 1) {
      return `
        ${extraTop}
        <div class="wizard-box">
          ${renderStageWizardInnerHTML(st, nextStage, extraBottom)}
        </div>
      `;
    }

    return `
      ${extraTop}
      ${renderBlocksHTML(st.blocks, st.id)}
      ${extraBottom}
    `;
  }

  function renderIntroGuideHTML(core, dev) {
    const ig = core.main && core.main.introGuide;
    if (!ig) {
      return `
        <div class="device-tips-card" style="margin-bottom:14px">
          <div class="device-tips-title">💡 ${escapeHtml(dev.badge)}:</div>
          <ul class="device-tips-list">
            ${dev.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
          </ul>
        </div>
        ${renderBlocksHTML(core.main.intro, "intro")}
      `;
    }
    const secretOpened = isBonus3Open(core);
    const incCards = (ig.included || [])
      .map((c) => {
        const isSecret = c.featured === "secret" || c.jumpSub === "secret";
        if (isSecret) {
          const badgeTxt = secretOpened ? c.badgeUnlocked || "✓ ОТКРЫТ" : c.badgeLocked || "🎁 ПОДАРОК";
          const ctaTxt = secretOpened ? c.btnLabelUnlocked || "Перейти к платформе →" : c.btnLabel || "Открыть бесплатно →";
          return `
            <div class="ig-card ig-card-secret ${secretOpened ? "is-open" : ""}">
              <div class="ig-card-head ig-card-secret-head">
                <span class="ig-card-ico ig-card-ico-secret" aria-hidden="true">${escapeHtml(c.icon || "🎁")}</span>
                <strong class="ig-card-title">${escapeHtml(c.title)}</strong>
                <span class="ig-secret-pill">${escapeHtml(badgeTxt)}</span>
              </div>
              <p class="ig-card-desc">${escapeHtml(c.desc)}</p>
              <button type="button" class="btn ${secretOpened ? "btn-outline" : "btn-primary"} btn-sm ig-secret-btn" data-jump-tab="${escapeHtml(c.jumpTab || "bonuses")}" data-jump-sub="${escapeHtml(c.jumpSub || "secret")}">${escapeHtml(ctaTxt)}</button>
            </div>
          `;
        }
        return `
      <div class="ig-card">
        <div class="ig-card-head">
          <span class="ig-card-ico" aria-hidden="true">${escapeHtml(c.icon || "•")}</span>
          <strong class="ig-card-title">${escapeHtml(c.title)}</strong>
        </div>
        <p class="ig-card-desc">${escapeHtml(c.desc)}</p>
        ${
          c.btnLabel && c.jumpTab
            ? `<button type="button" class="ig-card-link" data-jump-tab="${escapeHtml(c.jumpTab)}"${c.jumpSub ? ` data-jump-sub="${escapeHtml(c.jumpSub)}"` : ""}>${escapeHtml(c.btnLabel)}</button>`
            : c.btnLabel && c.scrollTo
            ? `<button type="button" class="ig-card-link" data-scroll-to="${escapeHtml(c.scrollTo)}">${escapeHtml(c.btnLabel)}</button>`
            : ""
        }
      </div>`;
      })
      .join("");
    const setup = dev.arenaSetup;
    const setupGridHtml = setup
      ? `
        <div class="ig-setup-grid">
          <div class="ig-setup-item">
            <div class="ig-setup-head">
              <span class="ig-setup-ico" aria-hidden="true">🌐</span>
              <span class="ig-setup-k">Браузер</span>
            </div>
            <span class="ig-setup-v">${escapeHtml(setup.browser)}</span>
            ${setup.browserNote ? `<span class="ig-setup-foot">${escapeHtml(setup.browserNote)}</span>` : ""}
          </div>
          <div class="ig-setup-item">
            <div class="ig-setup-head">
              <span class="ig-setup-ico" aria-hidden="true">📧</span>
              <span class="ig-setup-k">Почта и вход</span>
            </div>
            <span class="ig-setup-v">${escapeHtml(setup.mailFlow)}</span>
            ${setup.mailNote ? `<span class="ig-setup-foot">${escapeHtml(setup.mailNote)}</span>` : ""}
          </div>
          <div class="ig-setup-item ig-setup-item-vpn">
            <div class="ig-setup-head">
              <span class="ig-setup-ico" aria-hidden="true">🛡️</span>
              <span class="ig-setup-k">Бесплатный VPN</span>
            </div>
            <span class="ig-setup-v">${escapeHtml(setup.vpnDesc || "")}</span>
            <button type="button" class="ig-card-link ig-setup-link" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${escapeHtml(setup.vpnAnchor || getDeviceVpnAnchor())}">${escapeHtml(setup.vpnBtnLabel || "Открыть VPN →")}</button>
          </div>
        </div>
      `
      : "";
    const ruleCards = (ig.rules || [])
      .map(
        (r) => `
      <div class="ig-rule">
        <span class="ig-rule-num">${escapeHtml(String(r.num))}</span>
        <div class="ig-rule-body">
          <strong>${escapeHtml(r.title)}</strong>
          <span>${escapeHtml(r.desc)}</span>
        </div>
      </div>`
      )
      .join("");
    return `
      <div class="ig-wrap">
        <div class="device-tips-card ig-dev-card">
          <div class="device-tips-title">💡 ${escapeHtml(dev.badge)}</div>
          ${setupGridHtml}
          <ul class="device-tips-list">
            ${dev.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
          </ul>
        </div>

        <div class="ig-sec-head">${escapeHtml(ig.includedTitle || "")}</div>
        <div class="ig-grid">${incCards}</div>

        <div class="ig-sec-head">${escapeHtml(ig.rulesTitle || "")}</div>
        <div class="ig-rules">${ruleCards}</div>

        <div class="ig-notice">
          <p>${escapeHtml(ig.vpnNotice || "")}</p>
          <div class="ig-notice-actions">
            <button type="button" class="btn btn-outline btn-xs" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${getDeviceVpnAnchor()}">🛡️ Бесплатный VPN</button>
            <button type="button" class="btn btn-primary btn-xs" data-open-assistant>💬 Спросить Помощника</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderStartTab() {
    const core = state.core;
    const stages = core.main.stages;
    const doneCount = stages.filter((s) => state.doneStages.has(s.id)).length;
    const pct = Math.round((doneCount / stages.length) * 100);
    const dev = core.deviceGuides[state.device] || core.deviceGuides.pc;

    const stagesHtml = stages
      .map((st, idx) => {
        const isDone = state.doneStages.has(st.id);
        const nextStage = stages[idx + 1];
        return `
          <article class="stage-card ${isDone ? "is-done" : ""}" id="${st.id}">
            <div class="stage-head">
              <div>
                <span class="stage-badge">${escapeHtml(st.badge)}</span>
                <h2>${escapeHtml(st.title)}</h2>
                <p class="stage-sub">${escapeHtml(st.subtitle)}</p>
              </div>
              <button type="button" class="stage-check-btn ${isDone ? "checked" : ""}" data-toggle-stage="${st.id}">
                <span>${isDone ? "✓ Этап выполнен" : "Отметить выполненным"}</span>
              </button>
            </div>
            <div class="stage-body">
              ${renderStageBodyHTML(st, nextStage)}
            </div>
            <div class="stage-foot">
              <button type="button" class="stage-check-btn ${isDone ? "checked" : ""}" data-toggle-stage="${st.id}">
                <span>${isDone ? "✓ Выполнено" : "Готово, отметить этап"}</span>
              </button>
              ${
                nextStage
                  ? `<a class="btn btn-outline btn-sm" href="#${nextStage.id}">Перейти к Этапу ${nextStage.num} &rarr;</a>`
                  : `<button type="button" class="btn btn-primary btn-sm" data-jump-tab="prompts">Открыть 10 000 готовых промптов &rarr;</button>`
              }
            </div>
          </article>
        `;
      })
      .join("");

    const capHints = (core.secretBonus && core.secretBonus.capabilityHints) || [];
    const capsHtml = core.main.capabilities
      .map((g, idx) => {
        const hint = capHints.find((h) => g.title && h.match && g.title.includes(h.match));
        const headPillHtml = hint
          ? `<span class="acc-vip-pill" aria-label="${escapeHtml(hint.pill)}">${escapeHtml(hint.pill)}</span>`
          : "";
        const panelHintHtml = hint
          ? `
            <div class="cap-vip-strip">
              <span class="cap-vip-dot" aria-hidden="true">✨</span>
              <span class="cap-vip-text">${escapeHtml(hint.desc)}</span>
              <button type="button" class="btn btn-outline btn-xs cap-vip-btn" data-jump-tab="bonuses" data-jump-sub="secret">${escapeHtml(hint.cta)}</button>
            </div>
          `
          : "";
        return `
          <div class="acc-item ${idx === 0 ? "open" : ""}" data-acc>
            <button type="button" class="acc-trigger" data-acc-toggle>
              <span class="acc-left">
                <span class="acc-title-wrap">
                  <span>${escapeHtml(g.title)}</span>
                </span>
              </span>
              <span class="acc-right">
                ${headPillHtml}
                <svg class="acc-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"/></svg>
              </span>
            </button>
            <div class="acc-panel">
              ${renderBlocksHTML(g.blocks, `cap-${idx}`)}
              ${panelHintHtml}
            </div>
          </div>
        `;
      })
      .join("");

    const stage3Done = state.doneStages.has("stage-3");
    const peakReturnHtml = !stage3Done && state.visitCount >= 2 ? renderVipPeakBannerHtml(core, "return") : "";
    const peakStage3Html = stage3Done ? renderVipPeakBannerHtml(core, "stage3") : "";

    const nextActiveStage = stages.find((s) => !state.doneStages.has(s.id));
    const activeNum = nextActiveStage ? nextActiveStage.num : 0;
    const roadmapHtml = stages
      .map((s) => {
        const isDone = state.doneStages.has(s.id);
        const title = escapeHtml(s.roadmapTitle || s.title);
        const hint = escapeHtml(s.roadmapHint || s.subtitle || "");
        return `
          <a class="roadmap-step ${isDone ? "is-done" : ""} ${s.num === activeNum ? "is-key" : ""}" href="#${s.id}">
            <span class="roadmap-num">${isDone ? "✓" : s.num}</span>
            <span class="roadmap-body">
              <strong>${title}</strong>
              <small>${hint}</small>
            </span>
            <span class="roadmap-arrow" aria-hidden="true">&rarr;</span>
          </a>
        `;
      })
      .join("");

    const det = state.detectedPlatform;
    const isMatchedAuto = state.device === det.device;
    const detLabel = det.browserLabel ? `${det.osLabel} · ${det.browserLabel}` : det.osLabel;
    const autoBarHtml = `
      <div class="device-auto-bar ${det.isYandex ? "has-warn" : ""}">
        <span class="device-auto-status">
          ${
            isMatchedAuto
              ? `<span class="device-auto-dot" aria-hidden="true"></span>Определено автоматически: <strong>${escapeHtml(detLabel)}</strong> — параметры, скриншоты, видео и VPN настроены под вас`
              : `Выбран режим: <strong>${escapeHtml(dev.shortLabel || dev.label)}</strong> (ваше устройство: ${escapeHtml(det.osLabel)})`
          }
        </span>
        ${
          !isMatchedAuto
            ? `<button type="button" class="device-auto-reset" data-reset-device-auto="1">Вернуть авто (${escapeHtml(det.osLabel)})</button>`
            : ""
        }
        ${
          det.isYandex
            ? `<div class="device-auto-warn">⚠️ В Яндекс Браузере возможны ошибки входа — лучше откройте кабинет в Chrome или Safari.</div>`
            : ""
        }
      </div>
    `;

    $("#startMount").innerHTML = `
      <div class="club-hero club-hero-compact">
        <div class="club-hero-top">
          <div>
            <h1>Подключаем нейросети за 3 шага</h1>
            <p class="club-hero-sub">От создания почты до первого фото или ответа нейросети. Параметры входа и скриншоты автоматически подстроены под ваше устройство.</p>
          </div>
          <div class="hero-top-actions">
            <button type="button" class="btn btn-vpn btn-sm" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${getDeviceVpnAnchor()}">🛡️ Бесплатный VPN</button>
            ${core.secretBonus ? `<button type="button" class="btn btn-secret-hero btn-sm" data-jump-tab="bonuses" data-jump-sub="secret">🎁 ${escapeHtml(core.secretBonus.tabLabel)}</button>` : ""}
          </div>
        </div>

        <div class="roadmap-grid" aria-label="Подключение нейросетей за 3 шага">
          ${roadmapHtml}
        </div>

        <div class="controls-row-compact">
          <div class="device-pills">
            <button type="button" class="device-pill ${state.device === "iphone" ? "active" : ""}" data-set-device="iphone">📱 iPhone</button>
            <button type="button" class="device-pill ${state.device === "android" ? "active" : ""}" data-set-device="android">🤖 Android</button>
            <button type="button" class="device-pill ${state.device === "pc" ? "active" : ""}" data-set-device="pc">💻 ПК</button>
          </div>

          <div class="mode-pills">
            <button type="button" class="mode-pill ${state.readMode === "list" ? "active" : ""}" data-set-mode="list">📄 Списком</button>
            <button type="button" class="mode-pill ${state.readMode === "wizard" ? "active" : ""}" data-set-mode="wizard">👆 Пошагово</button>
          </div>
        </div>

        ${autoBarHtml}

        <div class="progress-mini">
          <div class="progress-mini-head">
            <span>Прогресс: ${doneCount} из ${stages.length}</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-bar-track">
            <div class="progress-bar-fill" style="width:${pct}%"></div>
          </div>
        </div>
      </div>

      ${peakReturnHtml}

      <section class="intro-panel" id="sec-intro" aria-label="Памятка и состав доступа">
        <div class="intro-panel-head">
          <span class="acc-icon" aria-hidden="true">💡</span>
          <div class="acc-title-wrap">
            <span class="acc-cat">${escapeHtml(dev.badge)} · Перед стартом</span>
            <h2 class="intro-panel-title">Памятка, параметры под ваше устройство и что входит в доступ</h2>
          </div>
        </div>
        <div class="intro-panel-body">
          ${renderIntroGuideHTML(core, dev)}
        </div>
      </section>

      ${
        core.videoGuides
          ? `
        <div class="video-promo-card">
          <div class="video-promo-left">
            <span class="video-promo-icon" aria-hidden="true">▶</span>
            <div>
              <div class="video-promo-title">Видеоинструкция по запуску (2,5 мин)</div>
              <div class="video-promo-sub">Все шаги от А до Я с русской озвучкой и крупными субтитрами · работает без VPN</div>
            </div>
          </div>
          <div class="video-promo-btns">
            <button type="button" class="btn ${isMobileDevice() ? "btn-primary" : "btn-outline"} btn-sm" data-open-video="mobile">📱 Для телефона</button>
            <button type="button" class="btn ${!isMobileDevice() ? "btn-primary" : "btn-outline"} btn-sm" data-open-video="pc">💻 Для ПК</button>
          </div>
        </div>
      `
          : ""
      }

      ${stagesHtml}

      ${peakStage3Html}

      <div class="section-block-head" id="sec-caps">
        <h2>Все возможности платформы простыми словами</h2>
        <button type="button" class="btn btn-outline btn-sm" id="toggleAllCapsBtn">Раскрыть все разделы</button>
      </div>
      <div class="acc-list" id="capsAccordion">
        ${capsHtml}
      </div>

      <div class="review-banner">
        <div>
          <h3>Всё получилось и нейросети заработали?</h3>
          <p>Подтвердите заказ на <strong>Авито</strong> и поделитесь в отзыве к завершённому заказу, быстро ли прошёл запуск и что уже успели попробовать 🙂 А в разделе «Секретный бонус» вас ждёт ещё одна бесплатная ИИ-платформа.</p>
        </div>
        <button type="button" class="btn btn-primary" data-jump-tab="bonuses" data-jump-sub="secret">🎁 Секретный бонус →</button>
      </div>
    `;

    hydrateVaultImages($("#startMount"));

    // Wire email checker live input
    wireEmailHelper($("#startMount"));

    const toggleAllBtn = $("#toggleAllCapsBtn");
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", () => {
        const items = $$("#capsAccordion .acc-item");
        const allOpen = items.every((it) => it.classList.contains("open"));
        items.forEach((it) => it.classList.toggle("open", !allOpen));
        toggleAllBtn.textContent = allOpen ? "Раскрыть все разделы" : "Свернуть все разделы";
      });
    }
  }

  function renderHelpTab() {
    const core = state.core;
    const helpBadge = document.getElementById("helpCountBadge");
    if (helpBadge) helpBadge.textContent = String(core.troubleshooter.length);
    const cardsHtml = core.troubleshooter
      .map(
        (item, idx) => `
          <div class="acc-item ${idx === 0 ? "open" : ""}" data-acc>
            <button type="button" class="acc-trigger" data-acc-toggle>
              <span class="acc-left">
                <span class="acc-icon" aria-hidden="true">${item.icon}</span>
                <span class="acc-title-wrap">
                  <span class="acc-cat">${escapeHtml(item.category)}</span>
                  <span>${escapeHtml(item.title)}</span>
                </span>
              </span>
              <svg class="acc-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <div class="acc-panel">
              <p class="ts-summary"><strong>Причина:</strong> ${escapeHtml(item.summary)}</p>
              <ol class="ts-steps">
                ${item.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
              </ol>
              ${
                ["trace-id", "flow-bonus", "cant-open"].includes(item.id)
                  ? `<div><button type="button" class="btn btn-vpn btn-sm" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${getDeviceVpnAnchor()}">🛡️ Открыть инструкцию по бесплатному VPN &rarr;</button></div>`
                  : ""
              }
            </div>
          </div>
        `
      )
      .join("");

    const asst = core.assistant;
    const quickChipsHtml = asst && asst.meta && Array.isArray(asst.meta.quickChips)
      ? asst.meta.quickChips
          .slice(0, 4)
          .map((c) => {
            const label = typeof c === "string" ? c : c.label;
            const idAttr = typeof c === "object" && c.id ? ` data-asst-open-id="${escapeHtml(c.id)}"` : "";
            return `<button type="button" class="help-chat-quick-chip" data-asst-open-ask="${escapeHtml(label)}"${idAttr}>💬 ${escapeHtml(label)}</button>`;
          })
          .join("")
      : "";

    const chatBannerHtml = asst
      ? `
      <div class="help-chat-banner">
        <div class="help-chat-banner-top">
          <div>
            <span class="help-chat-badge">🤖 Умный чат-помощник</span>
            <h2>Спросите помощника своими словами — ответ за 1 секунду</h2>
            <p>Понимает опечатки, названия моделей на русском и подстраивает советы под ваше устройство.</p>
          </div>
          <button type="button" class="btn btn-primary" data-asst-open="1">💬 Открыть чат-помощник &rarr;</button>
        </div>
        <div class="help-chat-quick-row">${quickChipsHtml}</div>
      </div>
    `
      : "";

    $("#helpMount").innerHTML = `
      <div class="club-hero">
        <h1>Помощник по частым ошибкам</h1>
        <p class="club-hero-sub">Напишите вопрос в умный чат или выберите готовую карточку ниже — здесь собраны проверенные решения по 99% вопросов покупателей.</p>
      </div>

      ${chatBannerHtml}

      <div class="acc-list">
        ${cardsHtml}
      </div>

      <article class="stage-card" style="margin-top:24px">
        <div class="stage-head">
          <div>
            <span class="stage-badge">Дополнительно</span>
            <h2>Полезные советы из основной инструкции</h2>
          </div>
        </div>
        <div class="stage-body">
          ${renderBlocksHTML(core.main.faqOriginal, "faq")}
        </div>
      </article>
    `;

    hydrateVaultImages($("#helpMount"));
  }

  function renderPromptsTab() {
    const core = state.core;
    const curTheme = document.documentElement.getAttribute("data-theme") || "dark";
    const fullUrl = `${core.links.promptsBaseUrl}?theme=${curTheme}&v=22`;
    $("#promptsMount").innerHTML = `
      <div class="prompts-bar">
        <div>
          <h2>Интерактивная база 10 000 промптов</h2>
          <p>Живые примеры фото и видео, слайдеры «До / После», 37 разделов, конструктор и копирование в 1 клик.</p>
        </div>
        <div class="prompts-bar-actions">
          <a id="promptsFullLink" class="btn btn-primary btn-sm" href="${escapeHtml(fullUrl)}" target="_blank" rel="noopener noreferrer">Открыть на весь экран &nearr;</a>
          <a class="btn btn-outline btn-sm" href="${escapeHtml(core.links.pdfUrl)}" target="_blank" rel="noopener noreferrer">Скачать PDF v2.0 (8.5 МБ)</a>
        </div>
      </div>

      <!-- Native Mobile Hub (avoids mobile cross-origin iframe scaling bugs & double bottom nav) -->
      <div class="prompts-mobile-hub">
        <div class="prompts-mob-hero">
          <span class="stage-badge">10 000 промптов · Работает в РФ без VPN</span>
          <h3>Открывайте базу на полный экран телефона</h3>
          <p class="rich-p">На смартфоне база удобнее всего работает в отдельной полноэкранной вкладке — без двойных панелей меню, с живыми примерами и копированием в 1 нажатие.</p>
          <a class="btn btn-primary btn-lg prompts-mob-cta" href="${escapeHtml(fullUrl)}" target="_blank" rel="noopener noreferrer">🚀 Открыть базу 10 000 промптов &nearr;</a>
          <a class="btn btn-outline prompts-mob-pdf" href="${escapeHtml(core.links.pdfUrl)}" target="_blank" rel="noopener noreferrer">📥 Скачать PDF-сборник v2.0 (259 стр.)</a>
        </div>
        <div class="prompts-mob-grid">
          <div class="prompts-mob-feat">
            <span class="prompts-mob-ico" aria-hidden="true">🎬</span>
            <div>
              <strong>Звёзды кино, ретушь и карточки WB/Ozon</strong>
              <span>106+ готовых примеров фото, слайдеры «До / После», фотосессии со своим лицом и питомцы</span>
            </div>
          </div>
          <div class="prompts-mob-feat">
            <span class="prompts-mob-ico" aria-hidden="true">🎞️</span>
            <div>
              <strong>Видео-сцены со звуком и ИИ-мультики</strong>
              <span>Готовые видео-примеры, оживление старых фото, Pixar, Ghibli, пластилин и комиксы</span>
            </div>
          </div>
          <div class="prompts-mob-feat">
            <span class="prompts-mob-ico" aria-hidden="true">🧩</span>
            <div>
              <strong>Удобный конструктор и [переменные]</strong>
              <span>Соберите свой сюжет за 5 секунд: своё фото, питомец, локация, свет и стиль</span>
            </div>
          </div>
          <div class="prompts-mob-feat">
            <span class="prompts-mob-ico" aria-hidden="true">⭐</span>
            <div>
              <strong>Мгновенный поиск по 37 разделам</strong>
              <span>Тексты, бизнес, учёба, Excel, код, папки избранного и подсказки лучших моделей</span>
            </div>
          </div>
        </div>
      </div>

      <div class="prompts-frame-wrap">
        <div class="prompts-loader" id="promptsLoader">
          <span class="prompts-spinner" aria-hidden="true"></span>
          <span>Загрузка базы 10 000 промптов…</span>
        </div>
        <iframe id="promptsIframe" class="prompts-iframe" title="База 10 000 промптов НейроШеф" allow="clipboard-write; clipboard-read" loading="lazy"></iframe>
      </div>
    `;
    const iframe = $("#promptsIframe");
    const loader = $("#promptsLoader");
    if (iframe && loader) {
      iframe.addEventListener("load", () => {
        if (iframe.src && iframe.src !== "about:blank") {
          loader.hidden = true;
        }
      });
    }
  }

  function isOwnerKey(core) {
    return Boolean(core && core.secretBonus && core.secretBonus.ownerKeyId && state.activeKeyId === core.secretBonus.ownerKeyId);
  }

  function isBonus3Open(core) {
    if (isOwnerKey(core) && state.bonus3OwnerPreview !== null) {
      return state.bonus3OwnerPreview === "unlocked";
    }
    return Boolean(state.bonus3Unlocked);
  }

  function updateBonusNavBadge() {
    const bonusNavBadge = $("#bonusNavBadge");
    if (!bonusNavBadge || !state.core || !state.core.secretBonus) return;
    const sb = state.core.secretBonus;
    const opened = isBonus3Open(state.core);
    bonusNavBadge.hidden = false;
    bonusNavBadge.textContent = opened ? "✓" : (sb.navBadgeLocked || "+1");
    bonusNavBadge.classList.toggle("is-locked", !opened);
    bonusNavBadge.classList.toggle("is-unlocked", opened);
    bonusNavBadge.title = opened ? "Полный комплект открыт" : "Доступен бесплатный VIP-раздел";
  }

  function renderVipPeakBannerHtml(core, variant) {
    const pb = core && core.secretBonus && core.secretBonus.peakBanner;
    if (!pb || isBonus3Open(core) || state.vipPeakDismissed) return "";
    const isStage3 = variant === "stage3";
    const badge = isStage3 ? pb.stage3Badge : pb.returnBadge;
    const title = isStage3 ? pb.stage3Title : pb.returnTitle;
    const desc = isStage3 ? pb.stage3Desc : pb.returnDesc;
    return `
      <aside class="vip-peak-card ${isStage3 ? "is-stage3" : "is-return"}" aria-label="Доступный бонус кабинета">
        <div class="vip-peak-main">
          <span class="vip-peak-badge">${escapeHtml(badge)}</span>
          <div class="vip-peak-title">${escapeHtml(title)}</div>
          <p class="vip-peak-desc">${escapeHtml(desc)}</p>
        </div>
        <div class="vip-peak-actions">
          <button type="button" class="btn btn-primary btn-sm vip-peak-cta" data-jump-tab="bonuses" data-jump-sub="secret">${escapeHtml(pb.ctaLabel)}</button>
          <button type="button" class="vip-peak-close" data-dismiss-vip-peak="1" aria-label="Скрыть уведомление" title="Скрыть">&times;</button>
        </div>
      </aside>
    `;
  }

  function renderKitProgressHtml(core) {
    const kp = core && core.secretBonus && core.secretBonus.kitProgress;
    if (!kp || !Array.isArray(kp.items) || !kp.items.length) return "";
    const opened = isBonus3Open(core);
    const total = kp.items.length;
    const done = opened ? total : total - 1;
    const pct = Math.round((done / total) * 100);
    const statusTxt = opened ? kp.statusUnlocked : kp.statusLocked;
    const onSecret = state.bonusSub === "secret";

    const rightAction = opened
      ? `<span class="kit-strip-done">✓ Всё открыто</span>`
      : onSecret
      ? `<button type="button" class="kit-strip-link" data-scroll-to="#secretBonusUnlockBox">Получить код ↓</button>`
      : `<button type="button" class="kit-strip-link" data-bonus-sub="secret">🔒 Открыть VIP →</button>`;

    return `
      <div class="kit-strip ${opened ? "is-complete" : ""}" aria-label="${escapeHtml(kp.title)}">
        <div class="kit-strip-info">
          <span class="kit-strip-label">${escapeHtml(kp.title)}:</span>
          <span class="kit-strip-pill ${opened ? "is-complete" : ""}">${escapeHtml(statusTxt)} · ${pct}%</span>
        </div>
        <div class="kit-strip-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="kit-strip-fill" style="width:${pct}%"></div>
        </div>
        ${rightAction}
      </div>
    `;
  }

  function renderVaultFigure(imgId, caption) {
    if (!imgId) return "";
    const cap = caption || "";
    return `
      <figure class="vault-img-wrap loading b3-figure" data-zoom-cap="${escapeHtml(cap)}">
        <img data-vault-img="${escapeHtml(imgId)}" alt="${escapeHtml(cap)}" decoding="async" />
        ${cap ? `<figcaption class="vault-img-cap">${escapeHtml(cap)}</figcaption>` : ""}
      </figure>
    `;
  }

  function renderSecretBonusHtml(core) {
    const sb = core.secretBonus;
    if (!sb) return "";
    const owner = isOwnerKey(core);
    const open = isBonus3Open(core);

    const ownerBar = owner
      ? `
        <div class="b3-owner-bar">
          <span>🔑 Режим владельца:</span>
          <div class="b3-owner-btns">
            <button type="button" class="btn btn-sm ${!open ? "btn-primary" : "btn-outline"}" data-b3-owner-toggle="locked">🔒 Вид с замком</button>
            <button type="button" class="btn btn-sm ${open ? "btn-primary" : "btn-outline"}" data-b3-owner-toggle="unlocked">🔓 Открытый гайд</button>
          </div>
        </div>
      `
      : "";

    if (!open) {
      const L = sb.locked;
      return `
        ${ownerBar}
        <article class="stage-card b3-lock-card">
          <div class="stage-head">
            <div>
              <span class="stage-badge">${escapeHtml(L.badge)}</span>
              <h2>${escapeHtml(L.title)}</h2>
              <p class="stage-sub">${escapeHtml(L.subtitle)}</p>
            </div>
          </div>

          <div class="stage-body">
            <div class="b3-hl-grid">
              ${L.highlights
                .map(
                  (h) => `
                  <div class="b3-hl-item">
                    <div class="b3-hl-icon" aria-hidden="true">${h.icon}</div>
                    <div>
                      <div class="b3-hl-title">${escapeHtml(h.title)}</div>
                      <div class="b3-hl-desc">${escapeHtml(h.desc)}</div>
                    </div>
                  </div>
                `
                )
                .join("")}
            </div>

            ${
              Array.isArray(L.previewGallery) && L.previewGallery.length
                ? `
                  <div class="b3-teaser-section">
                    <div class="b3-teaser-head">
                      <h3>${escapeHtml(L.previewGalleryTitle || "Примеры реальных работ")}</h3>
                      <span class="b3-teaser-badge">${escapeHtml(L.previewGalleryBadge || "")}</span>
                    </div>
                    <div class="b3-teaser-grid">
                      ${L.previewGallery
                        .map(
                          (item) => `
                            <article class="b3-teaser-card">
                              <figure class="b3-teaser-thumb vault-img-wrap loading" data-zoom-cap="${escapeHtml(item.zoomCap || item.title)}">
                                <img data-vault-img="${escapeHtml(item.imgId)}" alt="${escapeHtml(item.title)}" decoding="async" />
                              </figure>
                              <div class="b3-teaser-body">
                                <span class="b3-teaser-pill">${escapeHtml(item.badge)}</span>
                                <div class="b3-teaser-title">${escapeHtml(item.title)}</div>
                                <div class="b3-teaser-desc">${escapeHtml(item.desc)}</div>
                              </div>
                            </article>
                          `
                        )
                        .join("")}
                    </div>
                  </div>
                `
                : ""
            }

            <div class="b3-unlock-box" id="secretBonusUnlockBox">
              <h3>${escapeHtml(L.unlockTitle)}</h3>
              <ol class="b3-unlock-steps">
                ${L.unlockSteps.map((s) => `<li>${s}</li>`).join("")}
              </ol>
              ${L.unlockNote ? `<div class="b3-unlock-tip">${escapeHtml(L.unlockNote)}</div>` : ""}

              ${
                sb.liveChat && sb.liveChat.scriptUrl
                  ? `
                    <div class="b3-livechat-box">
                      <button type="button" id="openLiveChatBtn" class="btn btn-primary b3-livechat-btn">
                        <span>${escapeHtml(sb.liveChat.btnLabel || "💬 Получить VIP-код в чате")}</span>
                      </button>
                      ${sb.liveChat.btnHint ? `<p class="b3-livechat-hint">${escapeHtml(sb.liveChat.btnHint)}</p>` : ""}
                      <div id="liveChatError" class="gate-error" role="alert" hidden></div>
                    </div>
                  `
                  : ""
              }

              <div class="b3-unlock-divider"><span>Есть код? Введите ниже</span></div>

              <form id="secretBonusForm" class="b3-code-form" novalidate>
                <input
                  type="text"
                  id="secretBonusInput"
                  class="b3-code-input"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  maxlength="24"
                  placeholder="${escapeHtml(L.inputPlaceholder)}"
                  required
                />
                <button type="submit" class="btn btn-outline b3-code-submit">${escapeHtml(L.submitLabel)}</button>
              </form>
              <div id="secretBonusError" class="gate-error" role="alert" hidden></div>
            </div>
          </div>
        </article>
      `;
    }

    const U = sb.unlocked;
    const scenarios = U.scenarios || [];
    const activeSc = scenarios.find((s) => s.id === state.bonus3SimId) || scenarios[0];
    if (activeSc && !state.bonus3SimId) state.bonus3SimId = activeSc.id;

    const stepsHtml = (U.loginSteps || [])
      .map(
        (st) => `
          <div class="b3-step-card">
            <div class="b3-step-head">
              <span class="b3-step-num">${st.num}</span>
              <h4>${escapeHtml(st.title)}</h4>
            </div>
            <p class="rich-p">${st.text}</p>
            ${st.tip ? `<div class="b3-tip-note">💡 ${escapeHtml(st.tip)}</div>` : ""}
            ${renderVaultFigure(st.imgId, st.imgCap)}
          </div>
        `
      )
      .join("");

    const simTabsHtml = scenarios
      .map(
        (sc) => `
          <button type="button" class="b3-sim-tab ${sc.id === activeSc.id ? "active" : ""}" data-b3-sim="${escapeHtml(sc.id)}">
            <span>${sc.icon}</span>
            <span>${escapeHtml(sc.tabTitle)}</span>
          </button>
        `
      )
      .join("");

    const simBodyHtml = activeSc
      ? `
        <div class="b3-sim-stage">
          <div class="b3-sim-mock">
            <div class="b3-sim-mock-bar">
              <span class="b3-sim-dot"></span><span class="b3-sim-dot"></span><span class="b3-sim-dot"></span>
              <span class="b3-sim-mock-title">${escapeHtml(activeSc.badge)}</span>
            </div>
            <div class="b3-sim-mock-body">
              <div class="b3-sim-prompt-preview">
                <div class="b3-sim-prompt-lbl">Поле ввода запроса (на русском языке):</div>
                <div class="b3-sim-prompt-txt">${escapeHtml(activeSc.prompts[0] ? activeSc.prompts[0].text : "")}</div>
                <div class="b3-sim-toolbar">
                  <span class="b3-sim-chip-active">${activeSc.chipIcon} ${escapeHtml(activeSc.chipLabel)}</span>
                  <span class="b3-sim-mode-pill">${escapeHtml(activeSc.modeLabel)}</span>
                  <span class="b3-sim-send-pill">↑ Отправить</span>
                </div>
              </div>
              <div class="b3-sim-extras">
                ${(activeSc.extraControls || []).map((ex) => `<div class="b3-sim-extra-row">✓ ${escapeHtml(ex)}</div>`).join("")}
              </div>
            </div>
          </div>

          <div class="b3-sim-guide">
            <div class="b3-sim-mode-explain"><strong>Как работает режим:</strong> ${escapeHtml(activeSc.modeHint)}</div>
            <ol class="b3-sim-steps">
              ${(activeSc.steps || []).map((s) => `<li>${s}</li>`).join("")}
            </ol>
            <div class="b3-tip-note">🔥 <strong>Лайфхак:</strong> ${escapeHtml(activeSc.proTip)}</div>
          </div>

          <div class="b3-prompt-block">
            <div class="b3-prompt-head">Готовые вау-промпты для «${escapeHtml(activeSc.tabTitle)}» (нажмите, чтобы скопировать):</div>
            <div class="b3-prompt-list">
              ${(activeSc.prompts || [])
                .map(
                  (pr) => `
                  <div class="b3-prompt-card">
                    <div class="b3-prompt-top">
                      <span class="b3-prompt-title">${escapeHtml(pr.label)}</span>
                      <button type="button" class="btn btn-outline btn-sm" data-copy-prompt="${escapeHtml(pr.text)}">📋 Скопировать</button>
                    </div>
                    <p class="b3-prompt-text">${escapeHtml(pr.text)}</p>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        </div>
      `
      : "";

    const galleryHtml = (U.gallery || [])
      .map(
        (g) => `
          <div class="b3-gal-card">
            <div class="b3-gal-meta">
              <span class="stage-badge">${escapeHtml(g.badge)}</span>
              <h4>${escapeHtml(g.title)}</h4>
              <p class="rich-p">${escapeHtml(g.desc)}</p>
            </div>
            <div class="b3-gal-media">
              ${renderVaultFigure(g.imgId, g.title)}
              ${g.thumb2Id ? renderVaultFigure(g.thumb2Id, g.thumb2Cap || g.title) : ""}
            </div>
            <div class="b3-gal-prompt">
              <div class="b3-prompt-top">
                <span class="b3-prompt-title">Точный промпт из этого примера:</span>
                <button type="button" class="btn btn-primary btn-sm" data-copy-prompt="${escapeHtml(g.prompt)}">📋 Скопировать промпт</button>
              </div>
              <p class="b3-prompt-text">${escapeHtml(g.prompt)}</p>
            </div>
          </div>
        `
      )
      .join("");

    const wfHtml = (U.workflowCards || [])
      .map(
        (w) => `
          <div class="b3-wf-card">
            <div class="b3-wf-icon" aria-hidden="true">${w.icon}</div>
            <div>
              <h4>${escapeHtml(w.title)}</h4>
              <p class="rich-p">${w.text}</p>
            </div>
          </div>
        `
      )
      .join("");

    return `
      ${ownerBar}
      <article class="stage-card b3-unlocked-card">
        <div class="stage-head">
          <div>
            <span class="stage-badge">${escapeHtml(U.badge)}</span>
            <h2>${escapeHtml(U.title)}</h2>
            <p class="stage-sub">${escapeHtml(U.subtitle)}</p>
          </div>
        </div>

        <div class="stage-body">
          <div class="b3-vpn-alert b3-launch-box">
            <div class="b3-vpn-alert-head">🚀 ${escapeHtml(U.vpnNoticeTitle)}</div>
            <p>${escapeHtml(U.vpnNoticeText)}</p>
            <div class="b3-action-row">
              <a class="btn btn-primary" href="${escapeHtml(U.platformUrl)}" target="_blank" rel="noopener noreferrer">🚀 Открыть платформу ↗</a>
              <a class="btn btn-outline" href="${escapeHtml(U.outlookUrl)}" target="_blank" rel="noopener noreferrer">📧 Почта Outlook (код входа) ↗</a>
              <button type="button" class="btn btn-vpn btn-sm" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${getDeviceVpnAnchor()}">🛡️ Если нужен VPN</button>
            </div>
          </div>

          <section class="b3-section">
            <h3 class="b3-sec-title">Этап 1 · Быстрый вход за 1 минуту (через Outlook, без пароля)</h3>
            <div class="b3-steps-stack">${stepsHtml}</div>
          </section>

          <section class="b3-section">
            <h3 class="b3-sec-title">Этап 2 · ${escapeHtml(U.simTitle)}</h3>
            <p class="rich-p">${escapeHtml(U.simSubtitle)}</p>
            <div class="b3-sim-shell">
              <div class="b3-sim-tabs" role="tablist">${simTabsHtml}</div>
              ${simBodyHtml}
            </div>
          </section>

          <section class="b3-section">
            <h3 class="b3-sec-title">Этап 3 · ${escapeHtml(U.galleryTitle)}</h3>
            <p class="rich-p">${escapeHtml(U.gallerySubtitle)}</p>
            ${
              U.galleryTip
                ? `<div class="b3-gal-tip"><span class="b3-gal-tip-ico" aria-hidden="true">💡</span><span>${escapeHtml(U.galleryTip)}</span></div>`
                : ""
            }
            <div class="b3-gallery-grid">${galleryHtml}</div>
          </section>

          <section class="b3-section">
            <h3 class="b3-sec-title">Этап 4 · ${escapeHtml(U.workflowTitle)}</h3>
            ${renderVaultFigure(U.workflowImgId, U.workflowImgCap)}
            <div class="b3-workflow-grid">${wfHtml}</div>
          </section>
        </div>
      </article>
    `;
  }

  function renderFlowBonusHtml(core) {
    const F = core.flow;
    if (!F || !F.bypassSection) {
      return `
        <article class="stage-card">
          <div class="stage-head">
            <div>
              <span class="stage-badge">Бонус №1 · Видео и фото</span>
              <h2>${escapeHtml((F && F.title) || "Бонус")}</h2>
            </div>
          </div>
          <div class="stage-body">
            ${F && F.blocks ? renderBlocksHTML(F.blocks, "flow") : ""}
          </div>
        </article>
      `;
    }

    const devices = F.bypassSection.devices || [];
    const defaultDev = state.flowBypassDev || (devices.some((d) => d.id === state.device) ? state.device : "pc");
    const activeDev = devices.find((d) => d.id === defaultDev) || devices[0];

    const hlHtml = (F.highlights || [])
      .map(
        (h) => `
          <div class="b3-hl-item">
            <div class="b3-hl-icon" aria-hidden="true">${h.icon}</div>
            <div>
              <div class="b3-hl-title">${escapeHtml(h.title)}</div>
              <div class="b3-hl-desc">${escapeHtml(h.desc)}</div>
            </div>
          </div>
        `
      )
      .join("");

    const devTabsHtml = devices
      .map(
        (d) => `
          <button type="button" class="fl-dev-tab ${d.id === activeDev.id ? "active" : ""}" data-flow-dev="${escapeHtml(d.id)}">
            <span>${d.icon}</span>
            <span>${escapeHtml(d.label)}</span>
            ${d.recommended ? '<span class="fl-rec-dot">Удобнее</span>' : ""}
          </button>
        `
      )
      .join("");

    const DC = F.bypassSection.dnsCatalog || null;
    const dnsCatalogHtml = DC && (DC.items || []).length
      ? `
        <div class="fl-dns-box" id="flow-dns-list">
          ${DC.badge ? `<span class="stage-badge" style="margin-bottom:8px;display:inline-flex">${escapeHtml(DC.badge)}</span>` : ""}
          <h4 class="fl-dns-title">${escapeHtml(DC.title || "")}</h4>
          ${DC.subtitle ? `<p class="rich-p" style="margin-bottom:12px">${escapeHtml(DC.subtitle)}</p>` : ""}
          <div class="fl-dns-grid">
            ${(DC.items || [])
              .map(
                (item) => `
                  <div class="fl-dns-card">
                    <div class="fl-dns-head">
                      <div class="fl-dns-name-wrap">
                        <span class="fl-dns-rank">${escapeHtml(item.rank)}</span>
                        <strong class="fl-dns-name">${escapeHtml(item.name)}</strong>
                      </div>
                      ${item.tag ? `<span class="fl-dns-tag fl-dns-tag-${escapeHtml(item.tagKind || "alt")}">${escapeHtml(item.tag)}</span>` : ""}
                    </div>
                    ${item.desc ? `<p class="fl-dns-desc">${escapeHtml(item.desc)}</p>` : ""}
                    <div class="fl-dns-entries">
                      ${(item.entries || [])
                        .map(
                          (en) => `
                            <div class="fl-dns-entry">
                              <span class="fl-dns-entry-lbl">${escapeHtml(en.label)}</span>
                              <code class="fl-dns-code">${escapeHtml(en.value)}</code>
                              <button type="button" class="btn btn-outline btn-sm fl-dns-copy" data-copy-text="${escapeHtml(en.value)}">📋 Скопировать</button>
                            </div>
                          `
                        )
                        .join("")}
                    </div>
                    ${(item.iosUrl || item.siteUrl) ? `
                      <div class="fl-dns-links">
                        ${item.iosUrl ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(item.iosUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.iosLabel || "📱 Профиль iOS ↗")}</a>` : ""}
                        ${item.siteUrl ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(item.siteUrl)}" target="_blank" rel="noopener noreferrer">🌐 Сайт сервиса ↗</a>` : ""}
                      </div>
                    ` : ""}
                  </div>
                `
              )
              .join("")}
          </div>
          ${DC.note ? `<div class="fl-dns-note">⚠️ ${escapeHtml(DC.note)}</div>` : ""}
        </div>
      `
      : "";

    const renderMethodFooter = (m) => {
      const btns = [];
      if (m.actionUrl) {
        btns.push(`<a class="btn btn-primary btn-sm" href="${escapeHtml(m.actionUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.actionLabel || "Открыть ↗")}</a>`);
      }
      if (m.copyValue) {
        btns.push(`<button type="button" class="btn btn-primary btn-sm" data-copy-text="${escapeHtml(m.copyValue)}">${escapeHtml(m.copyLabel || "📋 Скопировать")}</button>`);
      }
      if (m.jumpAnchor) {
        btns.push(`<button type="button" class="btn btn-vpn btn-sm" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${escapeHtml(m.jumpAnchor)}">${escapeHtml(m.jumpLabel || "🛡️ Открыть VPN →")}</button>`);
      }
      if (!btns.length && !m.tip) return "";
      return `
        <div class="fl-method-foot">
          ${btns.length ? `<div class="fl-method-actions">${btns.join("")}</div>` : ""}
          ${m.tip ? `<div class="b3-tip-note">💡 ${escapeHtml(m.tip)}</div>` : ""}
        </div>
      `;
    };

    const devMethodsHtml = activeDev
      ? `
        <div class="fl-dev-panel">
          <p class="fl-dev-summary">${escapeHtml(activeDev.summary)}</p>
          <div class="fl-methods-grid">
            ${(activeDev.methods || [])
              .map(
                (m) => `
                  <div class="fl-method-card${m.wide ? " is-wide" : ""}">
                    <span class="fl-method-badge">${escapeHtml(m.badge)}</span>
                    <h4>${escapeHtml(m.title)}</h4>
                    <ol class="b3-sim-steps">
                      ${(m.steps || []).map((s) => `<li>${s}</li>`).join("")}
                    </ol>
                    ${renderMethodFooter(m)}
                  </div>
                `
              )
              .join("")}
          </div>
          ${activeDev.fallback ? `<div class="fl-fallback-note"><strong>Если ошибка всё равно осталась:</strong> ${escapeHtml(activeDev.fallback)}</div>` : ""}
        </div>
      `
      : "";

    const launchStepsHtml = (F.launchSteps || [])
      .map(
        (st) => `
          <div class="b3-step-card">
            <div class="b3-step-head">
              <span class="b3-step-num">${st.num}</span>
              <h4>${escapeHtml(st.title)}</h4>
            </div>
            <p class="rich-p">${st.text}</p>
            <div class="${st.img2Id ? "b3-gal-media" : ""}">
              ${renderVaultFigure(st.imgId, st.imgCap)}
              ${st.img2Id ? renderVaultFigure(st.img2Id, st.img2Cap) : ""}
            </div>
          </div>
        `
      )
      .join("");

    const CG = F.creditGuide || {};
    const creditCardsHtml = (CG.cards || [])
      .map(
        (c) => `
          <div class="fl-credit-card">
            <div class="fl-credit-top">
              <span class="fl-credit-icon" aria-hidden="true">${c.icon}</span>
              <span class="fl-cost-pill fl-cost-${escapeHtml(c.costKind || "tip")}">${escapeHtml(c.costTag)}</span>
            </div>
            <h4>${escapeHtml(c.title)}</h4>
            <p class="rich-p">${escapeHtml(c.desc)}</p>
          </div>
        `
      )
      .join("");

    const creditRowsHtml = (CG.tableRows || [])
      .map(
        (r) => `
          <tr>
            <td data-label="Режим"><strong>${escapeHtml(r.mode)}</strong></td>
            <td data-label="Настройки"><code>${escapeHtml(r.settings)}</code></td>
            <td data-label="Расход"><span class="fl-tbl-cost ${escapeHtml(r.costClass || "")}">${escapeHtml(r.cost)}</span></td>
            <td data-label="Когда выбирать">${escapeHtml(r.when)}</td>
          </tr>
        `
      )
      .join("");

    const NB = F.nb3Gallery || {};
    const nbCardsHtml = (NB.items || [])
      .map(
        (item) => `
          <div class="fl-portrait-card">
            <div class="fl-portrait-media">
              ${renderVaultFigure(item.imgId, item.title)}
            </div>
            <div class="fl-portrait-body">
              <span class="stage-badge">${escapeHtml(item.badge)}</span>
              <h4>${escapeHtml(item.title)}</h4>
              <p class="rich-p">${escapeHtml(item.desc)}</p>
              <div class="fl-settings-pill">⚙️ ${escapeHtml(item.settings)}</div>
              <div class="b3-gal-prompt">
                <div class="b3-prompt-top">
                  <span class="b3-prompt-title">Готовый промпт:</span>
                  <button type="button" class="btn btn-primary btn-sm" data-copy-prompt="${escapeHtml(item.prompt)}">📋 Скопировать</button>
                </div>
                <p class="b3-prompt-text">${escapeHtml(item.prompt)}</p>
              </div>
            </div>
          </div>
        `
      )
      .join("");

    const OM = F.omniGallery || {};
    const omniCardsHtml = (OM.items || [])
      .map(
        (item) => {
          const demoId = item.id || "";
          const readyUrl = demoId && state.flowDemoUrls[demoId];
          const isLoading = demoId && state.flowDemoLoading[demoId];
          const mediaHtml = item.videoFile
            ? readyUrl
              ? `<div class="fl-video-player-box is-playing" data-flow-demo-box="${escapeHtml(demoId)}">
                   <video class="fl-video-el" src="${escapeHtml(readyUrl)}" controls autoplay playsinline loop></video>
                 </div>`
              : `<div class="fl-video-player-box" data-flow-demo-box="${escapeHtml(demoId)}">
                   <img class="fl-video-poster vault-img" data-vault-img="${escapeHtml(item.imgId)}" alt="${escapeHtml(item.title)}" decoding="async" />
                   <button type="button" class="fl-video-play-overlay" data-play-flow-demo="${escapeHtml(demoId)}" data-video-file="${escapeHtml(item.videoFile)}" ${isLoading ? "disabled" : ""}>
                     <span class="fl-play-circle" aria-hidden="true">${isLoading ? "⏳" : "▶"}</span>
                     <span class="fl-play-label">${isLoading ? "Расшифровываем видео..." : "Смотреть реальное видео"}</span>
                     ${item.durationLabel ? `<span class="fl-play-sub">${escapeHtml(item.durationLabel)}</span>` : ""}
                   </button>
                 </div>`
            : renderVaultFigure(item.imgId, item.title);
          return `
          <div class="fl-video-card">
            <div class="fl-video-meta">
              <span class="stage-badge">${escapeHtml(item.badge)}</span>
              <h4>${escapeHtml(item.title)}</h4>
              <p class="rich-p">${escapeHtml(item.desc)}</p>
              <div class="fl-video-badges">
                <span class="fl-settings-pill">🎬 ${escapeHtml(item.settings)}</span>
                ${item.costNote ? `<span class="fl-cost-pill fl-cost-best">💡 ${escapeHtml(item.costNote)}</span>` : ""}
              </div>
            </div>
            <div class="fl-video-frame">
              ${mediaHtml}
            </div>
            <div class="b3-gal-prompt">
              <div class="b3-prompt-top">
                <span class="b3-prompt-title">Точный промпт из этого видео (со звуком):</span>
                <button type="button" class="btn btn-primary btn-sm" data-copy-prompt="${escapeHtml(item.prompt)}">📋 Скопировать промпт</button>
              </div>
              <p class="b3-prompt-text">${escapeHtml(item.prompt)}</p>
            </div>
          </div>
        `;
        }
      )
      .join("");

    const GA = F.googleAccountGuide || null;
    const gaSectionHtml = GA
      ? `
          <section class="b3-section" id="flow-account">
            <span class="stage-badge" style="margin-bottom:8px;display:inline-flex">${escapeHtml(GA.badge)}</span>
            <h3 class="b3-sec-title" style="margin-top:0">${escapeHtml(GA.title)}</h3>
            <p class="rich-p">${escapeHtml(GA.subtitle)}</p>
            <div class="fl-methods-grid">
              ${(GA.methods || [])
                .map(
                  (m) => `
                    <div class="fl-method-card">
                      <span class="fl-method-badge">${escapeHtml(m.badge)}</span>
                      <h4>${escapeHtml(m.title)}</h4>
                      <ol class="b3-sim-steps">
                        ${(m.steps || []).map((s) => `<li>${s}</li>`).join("")}
                      </ol>
                      ${renderMethodFooter(m)}
                    </div>
                  `
                )
                .join("")}
            </div>
            ${GA.signupUrl ? `<div class="b3-action-row" style="margin-top:12px"><a class="btn btn-outline btn-sm" href="${escapeHtml(GA.signupUrl)}" target="_blank" rel="noopener noreferrer">👤 Страница создания нового аккаунта ↗</a></div>` : ""}
          </section>
      `
      : "";

    return `
      <article class="stage-card fl-bonus-card">
        <div class="stage-head">
          <div>
            <span class="stage-badge">${escapeHtml(F.badge)}</span>
            <h2>${escapeHtml(F.title)}</h2>
            <p class="stage-sub">${escapeHtml(F.subtitle)}</p>
          </div>
        </div>

        <div class="stage-body">
          <div class="b3-hl-grid fl-hl-grid">${hlHtml}</div>

          <div class="b3-vpn-alert b3-launch-box">
            <div class="b3-vpn-alert-head">🚀 Быстрый запуск из РФ</div>
            <p>${escapeHtml(F.outlookReminder)}</p>
            <div class="b3-action-row">
              <a class="btn btn-primary" href="${escapeHtml(F.platformUrl)}" target="_blank" rel="noopener noreferrer">🍌 Открыть бонусную платформу ↗</a>
              <a class="btn btn-outline" href="#flow-dns-list">🌐 ТОП-5 рабочих DNS ↓</a>
              <button type="button" class="btn btn-vpn btn-sm" data-jump-tab="bonuses" data-jump-sub="vpn" data-jump-anchor="${getDeviceVpnAnchor()}">🛡️ Бесплатный VPN для РФ</button>
            </div>
          </div>

          <section class="b3-section" id="flow-bypass">
            <h3 class="b3-sec-title">Шаг 1 · ${escapeHtml(F.bypassSection.title)}</h3>
            <p class="rich-p">${escapeHtml(F.bypassSection.subtitle)}</p>
            <div class="fl-why-box">ℹ️ ${escapeHtml(F.bypassSection.whyNote)}</div>
            ${dnsCatalogHtml}
            <div class="fl-dev-tabs" role="tablist">${devTabsHtml}</div>
            ${devMethodsHtml}
          </section>

          ${gaSectionHtml}

          <section class="b3-section" id="flow-start">
            <h3 class="b3-sec-title">Шаг 2 · Вход и включение панели моделей (за 1 минуту)</h3>
            <div class="b3-steps-stack">${launchStepsHtml}</div>
          </section>

          <section class="b3-section" id="flow-credits">
            <span class="stage-badge" style="margin-bottom:8px;display:inline-flex">${escapeHtml(CG.badge)}</span>
            <h3 class="b3-sec-title" style="margin-top:0">${escapeHtml(CG.title)}</h3>
            <p class="rich-p">${escapeHtml(CG.subtitle)}</p>
            <div class="fl-credit-grid">${creditCardsHtml}</div>
            <div class="fl-table-wrap">
              <table class="fl-credit-table">
                <thead>
                  <tr>
                    <th>Режим и модель</th>
                    <th>Рекомендуемые настройки</th>
                    <th>Расход бонусов</th>
                    <th>Когда выбирать</th>
                  </tr>
                </thead>
                <tbody>${creditRowsHtml}</tbody>
              </table>
            </div>
            ${CG.balanceImgId ? renderVaultFigure(CG.balanceImgId, CG.balanceImgCap) : ""}
            ${CG.proTip ? `<div class="b3-tip-note" style="margin-top:12px">🔥 <strong>Главный секрет экономии:</strong> ${escapeHtml(CG.proTip)}</div>` : ""}
          </section>

          <section class="b3-section" id="flow-portraits">
            <span class="stage-badge" style="margin-bottom:8px;display:inline-flex">${escapeHtml(NB.badge)}</span>
            <h3 class="b3-sec-title" style="margin-top:0">${escapeHtml(NB.title)}</h3>
            <p class="rich-p">${escapeHtml(NB.subtitle)}</p>
            <div class="fl-portrait-grid">${nbCardsHtml}</div>
          </section>

          <section class="b3-section" id="flow-videos">
            <span class="stage-badge" style="margin-bottom:8px;display:inline-flex">${escapeHtml(OM.badge)}</span>
            <h3 class="b3-sec-title" style="margin-top:0">${escapeHtml(OM.title)}</h3>
            <p class="rich-p">${escapeHtml(OM.subtitle)}</p>
            <div class="fl-video-stack">${omniCardsHtml}</div>
          </section>
        </div>
      </article>
    `;
  }

  function renderBonusesTab() {
    const core = state.core;
    const sub = state.bonusSub;

    let bodyHtml = "";
    if (sub === "secret" && core.secretBonus) {
      bodyHtml = renderSecretBonusHtml(core);
    } else if (sub === "flow") {
      bodyHtml = renderFlowBonusHtml(core);
    } else if (sub === "vpn") {
      const devGuide = core.deviceGuides[state.device] || core.deviceGuides.pc;
      const vpnSetup = devGuide && devGuide.arenaSetup;
      const vpnDevBanner = vpnSetup
        ? `
          <div class="vpn-device-banner">
            <div class="vpn-device-banner-body">
              <span class="vpn-device-banner-tag">✓ Подобрано для вашего устройства: ${escapeHtml(devGuide.shortLabel || devGuide.label)}</span>
              <p>${escapeHtml(vpnSetup.vpnBannerDesc || "")}</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-scroll-to="#${escapeHtml(vpnSetup.vpnAnchor || getDeviceVpnAnchor())}">${escapeHtml(vpnSetup.vpnBtnLabel || "Перейти к VPN ↓")}</button>
          </div>
        `
        : "";
      bodyHtml = `
        <article class="stage-card">
          <div class="stage-head">
            <div>
              <span class="stage-badge">Бесплатный VPN</span>
              <h2>${escapeHtml(core.vpn.title)}</h2>
              <p class="stage-sub">Рабочие бесплатные способы для Android, iPhone, Windows и Mac (включая обход белых списков).</p>
            </div>
          </div>
          <div class="stage-body">
            ${vpnDevBanner}
            ${renderBlocksHTML(core.vpn.blocks, "vpn")}
          </div>
        </article>
      `;
    } else {
      bodyHtml = `
        <div class="pdf-card">
          <span class="stage-badge" style="align-self:flex-start">Бонус №2 · Сборник v2.0</span>
          <h2>Иллюстрированный сборник 1000 промптов (PDF, 259 стр.)</h2>
          <p class="rich-p">
            Удобная книга в формате PDF с кликабельным оглавлением по всем 20 категориям, таблицей лучших моделей, 16 примерами генераций (включая развороты «До / После») и 17 разборами текстовых/бизнес-ответов.
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:6px">
            <a class="btn btn-primary" href="${escapeHtml(core.links.pdfUrl)}" target="_blank" rel="noopener noreferrer">📥 Скачать PDF v2.0 с Google Диска</a>
            <button type="button" class="btn btn-outline" data-jump-tab="prompts">Открыть интерактивную веб-версию &rarr;</button>
          </div>
        </div>
      `;
    }

    const sb = core.secretBonus;
    const opened = isBonus3Open(core);
    const sbBtnHtml = sb
      ? `<button type="button" class="sub-tab-btn sub-tab-secret ${sub === "secret" ? "active" : ""}" data-bonus-sub="secret">${sb.tabIcon} ${escapeHtml(sb.tabLabel)} <span class="b3-tab-dot ${opened ? "is-open" : "is-locked"}" aria-hidden="true">${opened ? "✓" : ""}</span></button>`
      : "";

    $("#bonusesMount").innerHTML = `
      <div class="club-hero">
        <h1>VPN, Бонусы и PDF-сборник</h1>
        <p class="club-hero-sub">Все дополнительные материалы и секретные бонусы, доступные в вашем кабинете.</p>
      </div>

      ${renderKitProgressHtml(core)}

      <div class="sub-tabs" role="tablist">
        <button type="button" class="sub-tab-btn ${sub === "vpn" ? "active" : ""}" data-bonus-sub="vpn">🛡️ Бесплатный VPN</button>
        <button type="button" class="sub-tab-btn ${sub === "flow" ? "active" : ""}" data-bonus-sub="flow">${escapeHtml((core.flow && core.flow.tabLabel) || "🎬 Видео и фото")}</button>
        <button type="button" class="sub-tab-btn ${sub === "pdf" ? "active" : ""}" data-bonus-sub="pdf">📘 PDF 1000 промптов</button>
        ${sbBtnHtml}
      </div>

      ${bodyHtml}
    `;

    hydrateVaultImages($("#bonusesMount"));
    updateBonusNavBadge();
  }

  // ==================== SMART RUSSIAN NLU CHAT ASSISTANT (PRO OFFLINE ENGINE v3) ====================
  const RU_STOPWORDS = new Set([
    "и", "в", "во", "на", "с", "со", "по", "к", "ко", "от", "до", "за", "из", "у", "о", "об",
    "а", "но", "или", "ли", "же", "бы", "то", "это", "что", "как", "где", "когда", "чем",
    "при", "для", "про", "под", "над", "через", "после", "если", "так", "еще", "тут",
    "там", "мне", "меня", "мой", "моя", "мое", "мои", "ваш", "ваша", "вы", "я", "мы", "он",
    "она", "они", "его", "ее", "их", "все", "всех", "вот", "да", "ну", "блин", "короче",
    "просто", "подскажите", "помогите", "помоги", "здравствуйте", "привет", "добрый", "день",
    "вечер", "пожалуйста", "скажи", "скажите", "вопрос", "такой", "такая", "такие", "очень",
    "нужно", "надо", "хочу", "могу", "можно", "будет", "есть", "был", "была", "было", "стало",
    "делать", "сделать", "почему", "зачем", "какой", "какая", "какие", "куда", "откуда", "хэлп", "help",
    // Conversational buyer filler (improves precision on long messy messages)
    "дмитрий", "дима", "здрасте", "драсте", "приветик", "доброго", "утро", "утра", "вечера", "ночь", "ночи",
    "спасибо", "спасибочки", "благодарю", "извините", "простите", "сорри", "плиз", "пж", "пжлст", "пожалуста",
    "вообще", "вообщем", "вобще", "короч", "типа", "вроде", "значит", "потому", "честно", "реально", "прям", "прямо",
    "теперь", "сейчас", "сегодня", "вчера", "завтра", "уже", "тоже", "даже", "опять", "снова", "сразу", "потом",
    "далее", "дальше", "подскажи", "объясни", "объясните", "расскажи", "расскажите", "посоветуй", "посоветуйте",
    "посмотрите", "гляньте", "фиг", "фига", "нифига", "имею", "ввиду", "смысле", "пытаюсь", "пробую", "пробовал",
    "пробовала", "делаю", "сделал", "сделала", "пишет", "выдает", "выскакивает", "вылезает", "показывает", "говорит",
    "думаю", "понял", "поняла", "может", "нужен", "нужна", "нужны", "хотел", "хотела", "хочется", "буду", "быть",
    "стать", "весь", "вся", "всего", "раз", "раза", "дня", "дней", "время", "себя",
    "тебя", "вас", "вам", "тебе", "них", "ней", "ним", "этот", "эта", "эти", "того", "этого", "чему", "кому",
    "чего", "кого", "чтото", "както", "ктото", "почемуто", "никак", "совсем", "сильно", "часто", "иногда",
    "всегда", "обычно", "пока", "лишь", "только", "хоть", "хотя", "ведь", "разве", "неужели", "ладно",
    "ок", "окей", "ага", "угу", "эээ", "ммм", "ребят", "здесь", "штука", "штуке"
  ]);

  const VAGUE_ONLY_WORDS = new Set([
    "не", "работает", "получается", "понятно", "ничего", "ошибка", "глючит", "сломалось",
    "проблема", "туплю", "застрял", "застряла", "выручай", "спасите", "алло", "ау", "эй",
    "непонятно", "хрень", "фигня", "беда", "караул", "неработает", "неполучается"
  ]);

  const EN_TO_RU_MAP = {
    q: "й", w: "ц", e: "у", r: "к", t: "е", y: "н", u: "г", i: "ш", o: "щ", p: "з", "[": "х", "]": "ъ",
    a: "ф", s: "ы", d: "в", f: "а", g: "п", h: "р", j: "о", k: "л", l: "д", ";": "ж", "'": "э",
    z: "я", x: "ч", c: "с", v: "м", b: "и", n: "т", m: "ь", ",": "б", ".": "ю"
  };

  const RU_SUFFIX_RE =
    /(иями|ями|ами|ение|ание|ться|тся|ость|ого|его|ому|ему|ыми|ими|ать|ять|ить|еть|ешь|ишь|ете|ите|уют|ают|яют|ием|ией|ой|ей|ий|ый|ое|ее|ая|яя|ые|ие|ов|ев|ом|ем|ам|ям|ах|ях|ую|юю|ть|ла|ло|ли|ут|ют|ат|ят|ся|сь|а|я|о|е|и|ы|у|ю|ь)$/;

  function asstNormalize(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/([a-z])['’`]([a-z])/g, "$1$2")
      .replace(/[/_|]+/g, " ")
      .replace(/([a-z])\.(?=[a-z])/g, "$1 ")
      .replace(/[^\p{L}\p{N}+:.\-\s]/gu, " ")
      .replace(/(^|\s)[.\-:]+|[.\-:]+($|\s)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function asstSqueeze(tok) {
    return tok.replace(/(.)\1+/g, "$1");
  }

  function asstConvertLayout(raw) {
    let out = "";
    const low = String(raw || "").toLowerCase();
    for (let i = 0; i < low.length; i++) {
      out += EN_TO_RU_MAP[low[i]] || low[i];
    }
    return out;
  }

  function asstStem(tok) {
    if (!tok || tok.length < 4) return tok;
    if (/^[а-я]+$/.test(tok)) {
      const m = tok.match(RU_SUFFIX_RE);
      if (m && tok.length - m[0].length >= 3) {
        return tok.slice(0, tok.length - m[0].length);
      }
      return tok;
    }
    if (/^[a-z]+$/.test(tok) && tok.length >= 5 && tok.endsWith("s") && !tok.endsWith("ss")) {
      return tok.slice(0, -1);
    }
    return tok;
  }

  function asstEditDist(a, b, maxD = 2) {
    if (a === b) return 0;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > maxD) return maxD + 1;
    let prev = new Array(lb + 1);
    let curr = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      curr[0] = i;
      let rowMin = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > maxD) return maxD + 1;
      const tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[lb];
  }

  function asstMakeTrigrams(str) {
    const compact = String(str || "").replace(/\s+/g, "");
    const set = new Set();
    if (compact.length < 3) return set;
    for (let i = 0; i <= compact.length - 3; i++) {
      set.add(compact.slice(i, i + 3));
    }
    return set;
  }

  function asstTokenize(text, synMap, knownLatin = null) {
    // Check if query looks like Russian accidentally typed on English QWERTY layout
    let workingText = String(text || "");
    if (knownLatin && /[a-z]/i.test(workingText) && !/[а-яё]/i.test(workingText)) {
      const rawWords = workingText.toLowerCase().split(/\s+/).filter(Boolean);
      const knownHits = rawWords.filter((w) => {
        const clean = w.replace(/[^a-z0-9\-]/g, "");
        return clean && (knownLatin.has(clean) || synMap[clean]);
      }).length;
      if (knownHits === 0 && rawWords.length > 0) {
        const converted = asstConvertLayout(workingText);
        if (/[а-я]/.test(converted)) {
          workingText = `${workingText} ${converted}`;
        }
      }
    }

    const norm = asstNormalize(workingText);
    if (!norm) return { norm: "", raw: [], stems: [], bigrams: [] };
    const parts = norm.split(/\s+/).filter(Boolean);
    const raw = [];
    const stems = [];
    const seenS = new Set();

    const addOne = (s) => {
      if (s && s.length >= 2 && !seenS.has(s)) {
        seenS.add(s);
        stems.push(s);
      }
    };

    const pushStem = (w) => {
      if (!w || w.length < 2) return;
      if (RU_STOPWORDS.has(w)) return;
      const sq = asstSqueeze(w);
      if (RU_STOPWORDS.has(sq)) return;

      const st = asstStem(w);
      const stSq = asstStem(sq);
      addOne(st);
      if (stSq !== st && stSq.length >= 3) addOne(stSq);

      const mapped = synMap[w] || synMap[sq] || synMap[st] || synMap[stSq];
      if (mapped) {
        addOne(asstStem(mapped));
      }
    };

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.includes("-") && p.length > 2) {
        const sub = p.split("-").filter(Boolean);
        raw.push(p);
        pushStem(p);
        sub.forEach((s) => {
          raw.push(s);
          pushStem(s);
        });
      } else {
        raw.push(p);
        pushStem(p);
      }
    }

    const bigrams = [];
    for (let i = 0; i < parts.length - 1; i++) {
      if (parts[i] === "не" || parts[i] === "нет" || parts[i] === "без") {
        bigrams.push(`${parts[i]}_${asstStem(asstSqueeze(parts[i + 1]))}`);
      }
    }
    return { norm, raw, stems, bigrams };
  }

  function isVagueAssistantQuery(query, synMap, knownLatin) {
    const qt = asstTokenize(query, synMap, knownLatin);
    if (!qt.raw.length) return true;
    const meaningful = qt.raw.filter((w) => {
      const sq = asstSqueeze(w);
      return !RU_STOPWORDS.has(w) && !RU_STOPWORDS.has(sq) && !VAGUE_ONLY_WORDS.has(w) && !VAGUE_ONLY_WORDS.has(sq);
    });
    return meaningful.length === 0;
  }

  function buildAssistantIndex(kb) {
    const synMap = kb.synonyms || {};
    const items = kb.items || [];
    const catMap = new Map((kb.categories || []).map((c) => [c.id, c]));
    const itemMap = new Map(items.map((it) => [it.id, it]));
    const df = new Map();
    const knownLatin = new Set();

    for (const k of Object.keys(synMap)) {
      if (/^[a-z0-9\-]+$/.test(k)) knownLatin.add(k);
      const v = synMap[k];
      if (/^[a-z0-9\-]+$/.test(v)) knownLatin.add(v);
    }

    const docs = items.map((it) => {
      const qTok = asstTokenize(it.q, synMap);
      const aliasNorms = (it.aliases || []).map((a) => asstNormalize(a));
      const aliasToks = (it.aliases || []).map((a) => asstTokenize(a, synMap));
      const kwPhrases = [];
      const kwStems = new Set();

      for (const kw of it.keywords || []) {
        const nk = asstNormalize(kw);
        if (!nk) continue;
        if (nk.includes(" ")) kwPhrases.push(nk);
        const kt = asstTokenize(nk, synMap);
        kt.raw.forEach((r) => {
          if (/^[a-z0-9\-]{2,}$/.test(r)) knownLatin.add(r);
        });
        kt.stems.forEach((s) => kwStems.add(s));
        kt.bigrams.forEach((b) => kwStems.add(b));
      }

      const bodyStems = new Set([...qTok.stems, ...qTok.bigrams]);
      qTok.raw.forEach((r) => {
        if (/^[a-z0-9\-]{2,}$/.test(r)) knownLatin.add(r);
      });
      aliasToks.forEach((t) => {
        t.raw.forEach((r) => {
          if (/^[a-z0-9\-]{2,}$/.test(r)) knownLatin.add(r);
        });
        t.stems.forEach((s) => bodyStems.add(s));
        t.bigrams.forEach((b) => bodyStems.add(b));
      });

      const allDocStems = new Set([...kwStems, ...bodyStems]);
      allDocStems.forEach((s) => df.set(s, (df.get(s) || 0) + 1));

      // Precompute compact trigram set for joined-word / heavy-typo fallback
      const triSet = new Set();
      [qTok.norm, ...aliasNorms.slice(0, 6)].forEach((s) => {
        asstMakeTrigrams(s).forEach((g) => triSet.add(g));
      });

      return {
        item: it,
        qNorm: qTok.norm,
        aliasNorms,
        kwPhrases,
        kwStems,
        kwList: [...kwStems],
        bodyStems,
        bodyList: [...bodyStems],
        triSet,
      };
    });

    const N = Math.max(1, docs.length);
    const idf = new Map();
    df.forEach((cnt, term) => {
      idf.set(term, Math.log((N + 1) / (cnt + 0.7)) + 0.6);
    });

    return { kb, synMap, knownLatin, catMap, itemMap, docs, idf };
  }

  function searchAssistant(query, limit = 5) {
    const idx = state.assistantIdx;
    if (!idx) return [];
    const qt = asstTokenize(query, idx.synMap, idx.knownLatin);
    if (!qt.norm) return [];

    const qTerms = [...qt.stems, ...qt.bigrams];
    const hasJoinedLongWord = qt.raw.some((w) => w.length >= 11 && !idx.idf.has(asstStem(w)));
    const qTris = qt.norm.length >= 6 ? asstMakeTrigrams(qt.norm) : null;
    const mentionsPc = /(^|\s)(пк|комп|компьютер\p{L}*|ноут\p{L}*|windows|винд\p{L}*|mac|макбук\p{L}*)(\s|$)/u.test(qt.norm);
    const mentionsPhone = /(^|\s)(телефон\p{L}*|айфон\p{L}*|iphone|ios|андроид\p{L}*|android|смартфон\p{L}*|самсунг\p{L}*|сяоми|хуавей)(\s|$)/u.test(qt.norm);
    const mentionsWhitelist = /(бел\p{L}*\s+спис|whitelist|глуш|мобил\p{L}*\s+интернет)/u.test(qt.norm);
    const activeDev = state && state.device ? state.device : "";
    const results = [];

    for (const doc of idx.docs) {
      let score = 0;
      let kwPhraseHits = 0;

      // 1. Exact or strong phrase match on canonical question & aliases
      if (doc.qNorm === qt.norm) {
        score += 120;
      } else if (doc.aliasNorms.includes(qt.norm)) {
        score += 110;
      } else {
        if (qt.norm.length >= 6 && (doc.qNorm.includes(qt.norm) || qt.norm.includes(doc.qNorm))) {
          score += 28;
          kwPhraseHits++;
        }
        for (const al of doc.aliasNorms) {
          if (al.length >= 6 && qt.norm.length >= 6 && (al.includes(qt.norm) || qt.norm.includes(al))) {
            score += 24;
            kwPhraseHits++;
            break;
          }
        }
      }

      // 2. Multi-word keyword phrase match (stronger boost for specific 15+ char error phrases)
      for (const phr of doc.kwPhrases) {
        if (qt.norm.includes(phr)) {
          score += phr.length >= 15 ? 32 : 19;
          kwPhraseHits++;
        }
      }

      // 3. Weighted token + fuzzy matching
      let matchedCount = 0;
      let kwHits = 0;
      for (const term of qTerms) {
        const w = idx.idf.get(term) || 2.2;
        if (doc.kwStems.has(term)) {
          score += 6.8 * w;
          matchedCount++;
          kwHits++;
          continue;
        }
        if (doc.bodyStems.has(term)) {
          score += 3.8 * w;
          matchedCount++;
          continue;
        }
        if (term.length >= 4 && !term.includes("_")) {
          const maxD = term.length >= 8 ? 2 : 1;
          let bestLocal = 0;
          let hitKw = false;
          for (const k of doc.kwList) {
            if (k.length < 4 || k.includes("_")) continue;
            if (k.startsWith(term) || term.startsWith(k) || (term.length >= 9 && term.includes(k))) {
              bestLocal = Math.max(bestLocal, 4.9 * (idx.idf.get(k) || 2.0));
              hitKw = true;
              if (!term.includes(k) || term.length < 9) break;
            }
            if (term.length >= 5 && k.length >= 5 && asstEditDist(term, k, maxD) <= maxD) {
              bestLocal = Math.max(bestLocal, 3.9 * (idx.idf.get(k) || 2.0));
              hitKw = true;
            }
          }
          if (!bestLocal) {
            for (const b of doc.bodyList) {
              if (b.length < 4 || b.includes("_")) continue;
              if (b.startsWith(term) || term.startsWith(b) || (term.length >= 9 && term.includes(b))) {
                bestLocal = Math.max(bestLocal, 2.6 * (idx.idf.get(b) || 1.8));
                if (!term.includes(b) || term.length < 9) break;
              }
              if (term.length >= 5 && b.length >= 5 && asstEditDist(term, b, maxD) <= maxD) {
                bestLocal = Math.max(bestLocal, 2.2 * (idx.idf.get(b) || 1.8));
              }
            }
          }
          if (bestLocal > 0) {
            score += bestLocal;
            matchedCount += 0.85;
            if (hitKw) kwHits += 0.85;
          }
        }
      }

      // 4. Character 3-gram similarity rescue for joined words (no spaces) or extreme typos
      if (qTris && qTris.size >= 4 && (hasJoinedLongWord || (matchedCount === 0 && kwPhraseHits === 0))) {
        let overlap = 0;
        qTris.forEach((g) => {
          if (doc.triSet.has(g)) overlap++;
        });
        const ratio = overlap / qTris.size;
        if (ratio >= 0.42) {
          score += ratio * 34;
          if (matchedCount === 0) matchedCount = 0.6;
        }
      }

      if (score > 0 && (qTerms.length > 0 || kwPhraseHits > 0)) {
        const effLen = qTerms.length <= 6 ? Math.max(1, qTerms.length) : 6 + (qTerms.length - 6) * 0.32;
        const coverage = Math.min(1, (matchedCount + kwPhraseHits * 1.35) / effLen);
        let mult = 0.72 + 0.68 * coverage;
        if (qTerms.length >= 3 && matchedCount <= 1.05 && kwPhraseHits === 0 && score < 50) {
          mult *= 0.22;
        } else if (qTerms.length >= 4 && kwHits === 0 && kwPhraseHits === 0 && coverage < 0.48 && score < 50) {
          mult *= 0.28;
        }

        // Gentle device-context relevance boost (explicit query mention overrides activeDev)
        const docIsPc = doc.kwStems.has("pc") || doc.kwStems.has("window") || doc.kwStems.has("windows");
        const docIsIphone = doc.kwStems.has("iphone") || doc.kwStems.has("io") || doc.kwStems.has("ios");
        const docIsWhitelist = doc.kwStems.has("whitelist");
        if (mentionsPc && !mentionsPhone) {
          if (docIsPc) mult *= 1.16;
          else if ((docIsIphone && !docIsPc) || (docIsWhitelist && !mentionsWhitelist)) mult *= 0.82;
        } else if (mentionsPhone && !mentionsPc) {
          if (docIsIphone && /айфон|iphone|ios/i.test(qt.norm)) mult *= 1.12;
        } else if (!mentionsPc && !mentionsPhone && activeDev) {
          if (activeDev === "pc" && docIsPc) mult *= 1.06;
          else if (activeDev === "iphone" && docIsIphone) mult *= 1.06;
        }

        score *= mult;
        results.push({ item: doc.item, score, coverage });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  function initAssistant() {
    const asst = state.core && state.core.assistant;
    const fab = $("#assistantFab");
    if (!asst || !Array.isArray(asst.items)) {
      if (fab) fab.hidden = true;
      return;
    }
    state.assistantIdx = buildAssistantIndex(asst);
    if (fab) fab.hidden = false;
    const titleEl = $("#assistantTitle");
    if (titleEl && asst.meta && asst.meta.botName) titleEl.textContent = asst.meta.botName;
    const subEl = $("#assistantSub");
    if (subEl && asst.meta && asst.meta.botSub) subEl.textContent = asst.meta.botSub;

    if (!state.assistantInited) {
      state.assistantInited = true;
      resetAssistantChat();
    }
  }

  function getLiveChatContactPayload() {
    const keyLabel = state.activeKey || "Покупатель";
    const safeKeySlug = String(keyLabel).toLowerCase().replace(/[^a-z0-9-]/g, "") || "buyer";
    return {
      keyLabel,
      name: `Ключ ${keyLabel}`,
      email: `${safeKeySlug}@neiroshef.club`,
      description: `Личный кабинет НейроШеф · ключ ${keyLabel}`,
    };
  }

  function getLiveChatMode() {
    const api = window.jivo_api;
    if (!api || typeof api.chatMode !== "function") return "online";
    try {
      return api.chatMode() === "offline" ? "offline" : "online";
    } catch {
      return "online";
    }
  }

  function openOfflineChatModal() {
    const modal = $("#liveChatOfflineModal");
    if (!modal) return false;
    if (state.assistantOpen) setAssistantOpen(false);
    const contact = getLiveChatContactPayload();
    const keyEl = $("#offlineChatKeyCode");
    if (keyEl) keyEl.textContent = contact.keyLabel;

    const formEl = $("#offlineChatForm");
    const successEl = $("#offlineChatSuccess");
    const errEl = $("#offlineChatErr");
    const msgEl = $("#offlineChatMsgInput");
    const nameEl = $("#offlineChatNameInput");
    const submitBtn = $("#offlineChatSubmitBtn");
    const offlineCfg = state.core && state.core.secretBonus && state.core.secretBonus.liveChat && state.core.secretBonus.liveChat.offlineForm;

    if (errEl) {
      errEl.textContent = "";
      errEl.hidden = true;
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>📨 Отправить заявку Дмитрию</span>`;
    }
    if (msgEl && !msgEl.value.trim()) {
      msgEl.value = (offlineCfg && offlineCfg.defaultMsg) || "Готово, оставил(а) отзыв — пришлите, пожалуйста, VIP-код!";
    }
    if (formEl) formEl.hidden = Boolean(state.offlineChatSent);
    if (successEl) successEl.hidden = !state.offlineChatSent;

    state.offlineChatOpen = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    syncAssistantFabVisibility();
    if (!state.offlineChatSent && nameEl && !isMobileDevice()) {
      setTimeout(() => {
        try {
          nameEl.focus();
        } catch {}
      }, 60);
    }
    return true;
  }

  async function submitOfflineVipForm(ev) {
    if (ev) ev.preventDefault();
    if (state.offlineChatSending) return;

    const nameEl = $("#offlineChatNameInput");
    const emailEl = $("#offlineChatEmailInput");
    const msgEl = $("#offlineChatMsgInput");
    const errEl = $("#offlineChatErr");
    const submitBtn = $("#offlineChatSubmitBtn");
    const formEl = $("#offlineChatForm");
    const successEl = $("#offlineChatSuccess");
    const successEmailEl = $("#offlineChatSuccessEmail");

    const showFormErr = (msg) => {
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
    };

    const avitoName = nameEl ? nameEl.value.trim() : "";
    if (avitoName.length < 2) {
      showFormErr("Укажите, пожалуйста, ваше имя на Авито (минимум 2 символа).");
      if (nameEl) nameEl.focus();
      return;
    }

    const contactVal = emailEl ? emailEl.value.trim() : "";
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactVal);
    const isTgNick = /^@[a-zA-Z0-9_]{4,32}$/.test(contactVal);
    const tgLinkMatch = contactVal.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,32})\/?$/i);
    const digitsOnly = contactVal.replace(/[\s\-\(\)]/g, "");
    const isTgPhone = /^\+?[78]\d{10}$/.test(digitsOnly);
    if (!contactVal || (!isEmail && !isTgNick && !tgLinkMatch && !isTgPhone)) {
      showFormErr("Укажите любой один контакт: Telegram (@ник или номер) либо Email — куда прислать VIP-код.");
      if (emailEl) emailEl.focus();
      return;
    }

    const offlineCfg = state.core && state.core.secretBonus && state.core.secretBonus.liveChat && state.core.secretBonus.liveChat.offlineForm;
    if (!offlineCfg || !offlineCfg.actionUrl || !offlineCfg.fields) {
      showFormErr("Форма временно недоступна — обновите страницу и попробуйте ещё раз.");
      return;
    }

    if (errEl) errEl.hidden = true;
    state.offlineChatSending = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="b3-livechat-spin" aria-hidden="true"></span><span>Отправляем заявку...</span>`;
    }

    const contact = getLiveChatContactPayload();
    const rawMsg = (msgEl ? msgEl.value.trim() : "") || offlineCfg.defaultMsg || "Готово, оставил(а) отзыв";
    const formattedContact = isEmail
      ? `Email: ${contactVal}`
      : isTgNick
      ? `TG: ${contactVal}`
      : tgLinkMatch
      ? `TG: @${tgLinkMatch[1]}`
      : `TG тел: ${contactVal}`;
    const displayContact = tgLinkMatch ? `@${tgLinkMatch[1]}` : contactVal;
    const packedMsg = `${formattedContact} | ${rawMsg}`;
    const params = new URLSearchParams();
    params.set(offlineCfg.fields.key, contact.keyLabel);
    params.set(offlineCfg.fields.name, avitoName);
    params.set(offlineCfg.fields.message, packedMsg);

    try {
      await fetch(offlineCfg.actionUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: params.toString(),
      });
      state.offlineChatSent = true;
      if (successEmailEl) successEmailEl.textContent = displayContact;
      if (formEl) formEl.hidden = true;
      if (successEl) successEl.hidden = false;
    } catch {
      showFormErr("Не удалось отправить заявку — проверьте интернет и попробуйте ещё раз.");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>📨 Отправить заявку Дмитрию</span>`;
      }
    } finally {
      state.offlineChatSending = false;
    }
  }

  function closeOfflineChatModal() {
    const modal = $("#liveChatOfflineModal");
    if (modal) modal.hidden = true;
    if (state.offlineChatOpen) {
      state.offlineChatOpen = false;
      const vm = $("#videoModal");
      if (!vm || vm.hidden) {
        document.body.style.overflow = "";
      }
      syncAssistantFabVisibility();
    }
  }

  function setLiveChatOpen(open) {
    state.liveChatOpen = Boolean(open);
    document.body.classList.toggle("live-chat-open", state.liveChatOpen);
    if (state.liveChatOpen) {
      state.liveChatOpenedOnce = true;
      if (state.assistantOpen) setAssistantOpen(false);
    }
    syncAssistantFabVisibility();
  }

  function closeLiveChatIfOpen() {
    closeOfflineChatModal();
    if (!state.liveChatOpen) return;
    try {
      if (window.jivo_api && typeof window.jivo_api.close === "function") {
        window.jivo_api.close();
      }
    } catch {}
    setLiveChatOpen(false);
  }

  function configureLiveChatVisitor() {
    const api = window.jivo_api;
    if (!api) return;
    const contact = getLiveChatContactPayload();
    try {
      if (typeof api.setWidgetColor === "function") {
        api.setWidgetColor("#15803d", "#ffffff");
      }
      if (typeof api.setContactInfo === "function") {
        api.setContactInfo({
          name: contact.name,
          email: contact.email,
          description: contact.description,
        });
      }
      if (typeof api.setCustomData === "function") {
        api.setCustomData([
          { title: "Ключ кабинета", content: contact.keyLabel },
          { title: "Раздел", content: "Секретный бонус (VIP)" },
        ]);
      }
    } catch {}
  }

  function invokeLiveChatOpen(forceNative = false) {
    const api = window.jivo_api;
    if (!api || typeof api.open !== "function") return false;
    if (!forceNative && getLiveChatMode() === "offline") {
      openOfflineChatModal();
      return true;
    }
    closeOfflineChatModal();
    setLiveChatOpen(true);
    try {
      const res = api.open({ start: "chat" });
      if (res && res.result === "fail") {
        api.open();
      }
    } catch {
      try {
        api.open();
      } catch {}
    }
    return true;
  }

  function openLiveChat(btn) {
    const sb = state.core && state.core.secretBonus;
    const lc = sb && sb.liveChat;
    if (!lc || !lc.scriptUrl) return;
    const errEl = $("#liveChatError");
    if (errEl) errEl.hidden = true;
    if (state.assistantOpen) setAssistantOpen(false);

    if (state.liveChatReady && window.jivo_api) {
      configureLiveChatVisitor();
      invokeLiveChatOpen();
      return;
    }

    const restoreBtn = () => {
      const curBtn = $("#openLiveChatBtn") || btn;
      if (!curBtn) return;
      curBtn.disabled = false;
      curBtn.classList.remove("is-busy");
      curBtn.innerHTML = `<span>${escapeHtml(lc.btnLabel || "💬 Получить VIP-код в чате")}</span>`;
    };

    const showErr = () => {
      state.liveChatLoading = false;
      state.liveChatPendingOpen = false;
      restoreBtn();
      if (lc.offlineForm && lc.offlineForm.actionUrl) {
        openOfflineChatModal();
        return;
      }
      const curErr = $("#liveChatError");
      if (curErr) {
        curErr.textContent = lc.errorMsg || "Не удалось загрузить чат. Отключите блокировщик рекламы и попробуйте снова.";
        curErr.hidden = false;
      }
    };

    state.liveChatPendingOpen = true;
    if (btn) {
      btn.disabled = true;
      btn.classList.add("is-busy");
      btn.innerHTML = `<span class="b3-livechat-spin" aria-hidden="true"></span><span>${escapeHtml(lc.btnBusyLabel || "Открываем чат...")}</span>`;
    }

    if (state.liveChatLoading) return;
    state.liveChatLoading = true;

    let loadTimer = setTimeout(() => {
      if (!state.liveChatReady) showErr();
    }, 12000);

    window.jivo_onLoadCallback = () => {
      clearTimeout(loadTimer);
      state.liveChatReady = true;
      state.liveChatLoading = false;
      state.liveChatLoadedAt = Date.now();
      restoreBtn();
      configureLiveChatVisitor();
      if (state.liveChatPendingOpen) {
        state.liveChatPendingOpen = false;
        invokeLiveChatOpen();
      }
    };

    window.jivo_onOpen = () => {
      if (state.offlineChatOpen) return;
      setLiveChatOpen(true);
    };

    window.jivo_onClose = () => {
      setLiveChatOpen(false);
    };

    window.jivo_onMessageReceived = () => {
      if (!state.liveChatOpen && state.liveChatOpenedOnce && Date.now() - state.liveChatLoadedAt > 3000) {
        showToast("💬 Дмитрий ответил в чате! Нажмите кнопку чата, чтобы прочитать.");
      }
    };

    const oldScript = document.querySelector("script[data-live-chat-widget]");
    if (oldScript) oldScript.remove();

    const s = document.createElement("script");
    s.src = lc.scriptUrl;
    s.async = true;
    s.dataset.liveChatWidget = "1";
    s.onerror = () => {
      clearTimeout(loadTimer);
      showErr();
    };
    document.head.appendChild(s);
  }

  function getOrCreateDeviceBindId() {
    if (state.deviceBindId) return state.deviceBindId;
    try {
      const saved = localStorage.getItem(STORAGE_DEVICE_ID);
      if (saved && /^[A-Z]{3}-[A-Z0-9]{4}$/.test(saved)) {
        state.deviceBindId = saved;
        return saved;
      }
    } catch {}
    const devKey = (detectedPlatform && detectedPlatform.device) || "";
    const osLbl = String((detectedPlatform && detectedPlatform.osLabel) || "");
    const pref =
      devKey === "iphone"
        ? "IOS"
        : devKey === "android"
          ? "AND"
          : /macOS/i.test(osLbl)
            ? "MAC"
            : /Windows/i.test(osLbl)
              ? "WIN"
              : "DEV";
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let suffix = "";
    try {
      const buf = new Uint8Array(4);
      crypto.getRandomValues(buf);
      for (let i = 0; i < 4; i++) suffix += chars[buf[i] % chars.length];
    } catch {
      for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const id = `${pref}-${suffix}`;
    state.deviceBindId = id;
    try {
      localStorage.setItem(STORAGE_DEVICE_ID, id);
    } catch {}
    return id;
  }

  function renderFooterLicense() {
    const keyLabel = state.activeKey || "NS-XXXX-XXXX";
    const devId = getOrCreateDeviceBindId();
    const avitoUrl = state.core && state.core.links && state.core.links.avitoProfileUrl;

    const copyEl = $("#footerCopyrightLine");
    if (copyEl) {
      const brandHtml = avitoUrl
        ? `<a class="footer-origin-link" href="${escapeHtml(avitoUrl)}" target="_blank" rel="noopener noreferrer">Дмитрий НейроШеф</a>`
        : `Дмитрий НейроШеф`;
      copyEl.innerHTML = `<strong>© 2026 ${brandHtml}</strong> · Персональный ключ <code>${escapeHtml(keyLabel)}</code>`;
    }
    const licTextEl = $("#footerLicenseText");
    if (licTextEl) {
      licTextEl.textContent = `🛡️ Привязано: ID #${devId} · до 3 устройств`;
    }
    const originEl = $("#footerOriginLine");
    if (originEl) {
      originEl.textContent = "Доступ защищён шифрованием AES-256 · Работает без VPN";
    }
  }

  function openLicenseModal() {
    const modal = $("#licenseModal");
    if (!modal || !state.activeKey) return;
    if (state.assistantOpen) setAssistantOpen(false);
    closeOfflineChatModal();

    const devId = getOrCreateDeviceBindId();
    const osLabel = (detectedPlatform && detectedPlatform.osLabel) || "Устройство";
    const brLabel = (detectedPlatform && detectedPlatform.browserLabel) || "Браузер";
    const avitoUrl = state.core && state.core.links && state.core.links.avitoProfileUrl;

    const keyEl = $("#licenseKeyCode");
    if (keyEl) keyEl.textContent = state.activeKey;
    const devInfoEl = $("#licenseDeviceInfo");
    if (devInfoEl) devInfoEl.textContent = brLabel ? `${osLabel} · ${brLabel}` : osLabel;
    const devIdEl = $("#licenseDeviceId");
    if (devIdEl) devIdEl.textContent = `#${devId}`;
    const copyFootEl = $("#licenseCopyFoot");
    if (copyFootEl) {
      if (avitoUrl) {
        copyFootEl.innerHTML = `© 2026 <a class="license-origin-link" href="${escapeHtml(avitoUrl)}" target="_blank" rel="noopener noreferrer">Дмитрий НейроШеф</a> · Все права защищены.`;
      } else {
        copyFootEl.textContent = "© 2026 Дмитрий НейроШеф · Все права защищены.";
      }
    }

    state.licenseModalOpen = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    syncAssistantFabVisibility();
  }

  function closeLicenseModal() {
    const modal = $("#licenseModal");
    if (modal) modal.hidden = true;
    if (state.licenseModalOpen) {
      state.licenseModalOpen = false;
      const vm = $("#videoModal");
      if ((!vm || vm.hidden) && !state.offlineChatOpen) {
        document.body.style.overflow = "";
      }
      syncAssistantFabVisibility();
    }
  }

  function syncAssistantFabVisibility() {
    const fab = $("#assistantFab");
    if (!fab) return;
    const hide = state.assistantOpen || state.liveChatOpen || state.offlineChatOpen || state.licenseModalOpen || state.tab === "help";
    fab.classList.toggle("is-hidden", hide);
    fab.setAttribute("aria-expanded", String(state.assistantOpen));
  }

  function setAssistantOpen(open) {
    const drawer = $("#assistantDrawer");
    if (!drawer || !state.assistantIdx) return;
    state.assistantOpen = Boolean(open);
    if (state.assistantOpen) {
      closeLiveChatIfOpen();
    }
    drawer.hidden = !state.assistantOpen;
    syncAssistantFabVisibility();
    if (state.assistantOpen) {
      setTimeout(() => {
        const inp = $("#assistantInput");
        if (inp && window.innerWidth > 640) inp.focus();
        scrollAssistantToLatestBot(true);
      }, 60);
    }
  }

  function scrollAssistantBottom() {
    const box = $("#assistantMessages");
    if (box) box.scrollTop = box.scrollHeight;
  }

  function scrollAssistantToLatestBot(instant = false) {
    const box = $("#assistantMessages");
    if (!box) return;
    const msgs = box.querySelectorAll(".asst-msg.bot");
    const lastBot = msgs[msgs.length - 1];
    if (!lastBot) {
      box.scrollTop = 0;
      return;
    }
    // Scroll cleanly to the TOP of the latest bot answer so the heading & step 1 are never clipped!
    const boxRect = box.getBoundingClientRect();
    const msgRect = lastBot.getBoundingClientRect();
    const targetTop = Math.max(0, box.scrollTop + (msgRect.top - boxRect.top) - 12);
    if (instant) {
      box.scrollTop = targetTop;
    } else {
      box.scrollTo({ top: targetTop, behavior: "smooth" });
    }
  }

  function renderAssistantCategoryChipsHtml(labelText = "Выберите раздел, чтобы найти решение за 2 клика:") {
    const idx = state.assistantIdx;
    if (!idx || !idx.kb || !Array.isArray(idx.kb.categories)) return "";
    const btns = idx.kb.categories
      .map(
        (c) =>
          `<button type="button" class="asst-chip asst-chip-cat" data-asst-cat="${escapeHtml(c.id)}">${c.icon} ${escapeHtml(c.label)}</button>`
      )
      .join("");
    return `
      <div class="asst-chips">
        ${labelText ? `<div class="asst-chips-label">${escapeHtml(labelText)}</div>` : ""}
        ${btns}
      </div>
    `;
  }

  function appendAssistantCategoriesMessage(introText = "Выберите нужный раздел — я сразу покажу все готовые решения по нему:") {
    const box = $("#assistantMessages");
    const idx = state.assistantIdx;
    if (!box || !idx) return;
    box.insertAdjacentHTML(
      "beforeend",
      `
        <div class="asst-msg bot">
          <div class="asst-bubble">${escapeHtml(introText)}</div>
          ${renderAssistantCategoryChipsHtml("")}
        </div>
      `
    );
    scrollAssistantToLatestBot();
  }

  function appendAssistantCategoryTopics(catId, showAll = false) {
    const box = $("#assistantMessages");
    const idx = state.assistantIdx;
    if (!box || !idx) return;
    const cat = idx.catMap.get(catId);
    if (!cat) return;
    const allItems = (idx.kb.items || []).filter((it) => it.cat === catId);
    const list = showAll ? allItems : allItems.slice(0, 8);
    const restCount = allItems.length - list.length;
    const chipsHtml = list
      .map((it) => `<button type="button" class="asst-chip" data-asst-id="${escapeHtml(it.id)}">${escapeHtml(it.q)}</button>`)
      .join("");
    const moreBtn =
      restCount > 0
        ? `<button type="button" class="asst-chip asst-chip-accent" data-asst-cat-all="${escapeHtml(catId)}">Показать ещё темы раздела (+${restCount}) →</button>`
        : "";
    const backBtn = `<button type="button" class="asst-chip asst-chip-muted" data-asst-show-cats="1">↩️ Другой раздел</button>`;
    const avitoHint = isHolidayNoticeActive()
      ? "Если вашей ситуации точно нет в списке — опишите её 3–5 словами в поле ниже (или приложите скриншот в чат Авито; в праздничные дни до 8 января ответы в чате идут с паузой, а здесь решения работают 24/7)."
      : "Если вашей ситуации точно нет в списке — опишите её 3–5 словами в поле ниже или пришлите скриншот экрана в чат на Авито.";
    box.insertAdjacentHTML(
      "beforeend",
      `
        <div class="asst-msg bot">
          <div class="asst-bubble">
            <div class="asst-answer-cat">${cat.icon} ${escapeHtml(cat.label)}</div>
            <div>Выберите подходящий вопрос ниже — сразу откроется пошаговое решение:</div>
            <div class="asst-cat-hint">${avitoHint}</div>
          </div>
          <div class="asst-chips">
            ${chipsHtml}
            ${moreBtn}
            ${backBtn}
          </div>
        </div>
      `
    );
    scrollAssistantToLatestBot();
  }

  function resetAssistantChat() {
    const box = $("#assistantMessages");
    const asst = state.core && state.core.assistant;
    if (!box || !asst) return;
    const chipsHtml = (asst.meta.quickChips || [])
      .map((c) => {
        const label = typeof c === "string" ? c : c.label;
        const idAttr = typeof c === "object" && c.id ? ` data-asst-chip-id="${escapeHtml(c.id)}"` : "";
        return `<button type="button" class="asst-chip" data-asst-ask="${escapeHtml(label)}"${idAttr}>${escapeHtml(label)}</button>`;
      })
      .join("");
    box.innerHTML = `
      <div class="asst-msg bot">
        <div class="asst-bubble">${asst.meta.greeting}</div>
        <div class="asst-chips">
          ${chipsHtml}
          <button type="button" class="asst-chip asst-chip-accent" data-asst-show-cats="1">🧭 Выбрать тему по разделам →</button>
        </div>
      </div>
    `;
    const bar = $("#assistantSuggestBar");
    if (bar) bar.hidden = true;
    box.scrollTop = 0;
  }

  function renderActionBtnHtml(act) {
    if (act.type === "jump") {
      const anchorAttr = act.anchor ? ` data-jump-anchor="${escapeHtml(act.anchor)}"` : "";
      const subAttr = act.sub ? ` data-jump-sub="${escapeHtml(act.sub)}"` : "";
      return `<button type="button" class="asst-act-btn" data-jump-tab="${escapeHtml(act.tab)}"${subAttr}${anchorAttr} data-asst-close-mobile="1">${escapeHtml(act.label)}</button>`;
    }
    if (act.type === "copy") {
      return `<button type="button" class="asst-act-btn" data-copy-text="${escapeHtml(act.text)}">${escapeHtml(act.label)}</button>`;
    }
    if (act.type === "link" && state.core && state.core.links && state.core.links[act.linkKey]) {
      return `<a class="asst-act-btn" href="${escapeHtml(state.core.links[act.linkKey])}" target="_blank" rel="noopener noreferrer">${escapeHtml(act.label)}</a>`;
    }
    return "";
  }

  function buildBotAnswerHtml(item, alternatives = []) {
    const idx = state.assistantIdx;
    const cat = idx.catMap.get(item.cat);
    const catBadge = cat ? `<div class="asst-answer-cat">${cat.icon} ${escapeHtml(cat.label)}</div>` : "";
    const devTipText = item.deviceTips && item.deviceTips[state.device];
    const devLabel = state.device === "iphone" ? "iPhone" : state.device === "android" ? "Android" : "ПК";
    const devTipHtml = devTipText
      ? `<div class="asst-device-tip"><strong>💡 Для вашего ${devLabel}:</strong> ${escapeHtml(devTipText)}</div>`
      : "";
    const actionsHtml =
      Array.isArray(item.actions) && item.actions.length
        ? `<div class="asst-actions">${item.actions.map(renderActionBtnHtml).join("")}</div>`
        : "";

    const altIdSet = new Set(alternatives.map((a) => a.id));
    const followups = (item.followups || [])
      .filter((fid) => !altIdSet.has(fid))
      .map((fid) => idx.itemMap.get(fid))
      .filter(Boolean);
    const followHtml = followups.length
      ? `
        <div class="asst-chips">
          <div class="asst-chips-label">Часто спрашивают дальше:</div>
          ${followups
            .map((f) => `<button type="button" class="asst-chip" data-asst-id="${escapeHtml(f.id)}">${escapeHtml(f.q)}</button>`)
            .join("")}
        </div>
      `
      : "";

    const altHtml = alternatives.length
      ? `
        <div class="asst-chips">
          <div class="asst-chips-label">Или вы имели в виду:</div>
          ${alternatives
            .map((a) => `<button type="button" class="asst-chip" data-asst-id="${escapeHtml(a.id)}">${escapeHtml(a.q)}</button>`)
            .join("")}
        </div>
      `
      : "";

    return `
      <div class="asst-msg bot">
        <div class="asst-bubble">
          ${catBadge}
          <div class="asst-answer-q">${escapeHtml(item.q)}</div>
          <div>${item.answer}</div>
          ${devTipHtml}
          ${actionsHtml}
          <div class="asst-fb-row">
            <span>Помогло?</span>
            <button type="button" class="asst-fb-btn" data-asst-fb="yes">👍 Да</button>
            <button type="button" class="asst-fb-btn" data-asst-fb="no">👎 Нет</button>
          </div>
        </div>
        ${altHtml}
        ${followHtml}
      </div>
    `;
  }

  function appendUserAndRespond({ text, exactId = null }) {
    const box = $("#assistantMessages");
    const idx = state.assistantIdx;
    if (!box || !idx) return;

    const bar = $("#assistantSuggestBar");
    if (bar) bar.hidden = true;

    const exactItem = exactId ? idx.itemMap.get(exactId) : null;
    const displayUserText = String(text || "").trim() || (exactItem ? exactItem.q : "");
    if (!displayUserText) return;

    box.insertAdjacentHTML(
      "beforeend",
      `<div class="asst-msg user"><div class="asst-bubble">${escapeHtml(displayUserText)}</div></div>`
    );

    const typingId = `asstTyping_${Date.now()}`;
    box.insertAdjacentHTML(
      "beforeend",
      `<div class="asst-msg bot" id="${typingId}"><div class="asst-typing"><span></span><span></span><span></span></div></div>`
    );
    scrollAssistantBottom();

    setTimeout(() => {
      const tEl = document.getElementById(typingId);
      if (tEl) tEl.remove();

      if (exactItem) {
        box.insertAdjacentHTML("beforeend", buildBotAnswerHtml(exactItem, []));
        scrollAssistantToLatestBot();
        return;
      }

      // Friendly guided triage for vague / panicked queries ("помогите", "не работает", "ошибка")
      if (isVagueAssistantQuery(displayUserText, idx.synMap, idx.knownLatin)) {
        const vChips = (idx.kb.meta.vagueChips || [])
          .map((id) => idx.itemMap.get(id))
          .filter(Boolean)
          .map((it) => `<button type="button" class="asst-chip" data-asst-id="${escapeHtml(it.id)}">${escapeHtml(it.q)}</button>`)
          .join("");
        box.insertAdjacentHTML(
          "beforeend",
          `
            <div class="asst-msg bot">
              <div class="asst-bubble">${idx.kb.meta.vaguePromptHtml}</div>
              <div class="asst-chips">
                ${vChips}
                <button type="button" class="asst-chip asst-chip-accent" data-asst-show-cats="1">🧭 Или выбрать по разделам →</button>
              </div>
            </div>
          `
        );
        scrollAssistantToLatestBot();
        return;
      }

      const hits = searchAssistant(displayUserText, 4);
      const top = hits[0];
      const second = hits[1];

      if (!top || top.score < 8.0) {
        const closeChips = hits
          .filter((h) => h.score >= 3.5)
          .slice(0, 3)
          .map((h) => `<button type="button" class="asst-chip" data-asst-id="${escapeHtml(h.item.id)}">${escapeHtml(h.item.q)}</button>`)
          .join("");
        box.insertAdjacentHTML(
          "beforeend",
          `
            <div class="asst-msg bot">
              <div class="asst-bubble">${idx.kb.meta.fallbackHtml}</div>
              ${closeChips ? `<div class="asst-chips"><div class="asst-chips-label">Близкие темы:</div>${closeChips}</div>` : ""}
              ${renderAssistantCategoryChipsHtml("Или выберите нужный раздел — найдём решение за 2 клика:")}
            </div>
          `
        );
      } else {
        const isAmbiguous = top.score < 26 || (second && second.score >= top.score * 0.68);
        const alts = isAmbiguous ? hits.slice(1, 4).filter((h) => h.score >= 6.5).map((h) => h.item) : [];
        box.insertAdjacentHTML("beforeend", buildBotAnswerHtml(top.item, alts));
      }
      scrollAssistantToLatestBot();
    }, 170);
  }

  function updateAssistantSuggestions(val) {
    const bar = $("#assistantSuggestBar");
    if (!bar || !state.assistantIdx) return;
    const q = String(val || "").trim();
    if (q.length < 2 || isVagueAssistantQuery(q, state.assistantIdx.synMap, state.assistantIdx.knownLatin)) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    const hits = searchAssistant(q, 3).filter((h) => h.score >= 6.0);
    if (!hits.length) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    bar.innerHTML = hits
      .map(
        (h) =>
          `<button type="button" class="asst-suggest-item" data-asst-pick-id="${escapeHtml(h.item.id)}">↳ ${escapeHtml(h.item.q)}</button>`
      )
      .join("");
    bar.hidden = false;
  }

  // ==================== NAVIGATION & LIGHTBOX ====================
  // Listen for clipboard fallback requests from embedded Prompts iframe
  window.addEventListener("message", async (e) => {
    if (!e.data || e.data.type !== "neiroshef-copy" || typeof e.data.text !== "string") return;
    if (e.origin && !e.origin.includes("stproton.github.io") && !e.origin.includes("127.0.0.1") && !e.origin.includes("localhost")) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(e.data.text);
        return;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = e.data.text;
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand("copy");
      ta.remove();
    } catch {}
  });

  function switchTab(tabName) {
    state.tab = tabName;
    $$(".portal-tab").forEach((s) => s.classList.toggle("active", s.id === `tab-${tabName}`));
    $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    syncAssistantFabVisibility();

    if (tabName === "prompts" && state.core && window.innerWidth > 768) {
      const iframe = $("#promptsIframe");
      const loader = $("#promptsLoader");
      const curTheme = document.documentElement.getAttribute("data-theme") || "dark";
      const nextSrc = `${state.core.links.promptsBaseUrl}?theme=${curTheme}&v=22`;
      if (iframe && (!state.promptsIframeLoaded || iframe.src !== nextSrc)) {
        if (loader) loader.hidden = false;
        iframe.src = nextSrc;
        state.promptsIframeLoaded = true;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }

  let lightboxZoom = 1;

  function applyLightboxZoom(nextZoom) {
    const img = $("#lightboxImg");
    const stage = $("#lightboxStage");
    const pctBtn = $("#lightboxZoomReset");
    if (!img || !stage) return;
    lightboxZoom = Math.max(1, Math.min(3.5, Math.round(nextZoom * 100) / 100));
    const isZoomed = lightboxZoom > 1.02;
    stage.classList.toggle("is-zoomed", isZoomed);
    if (!isZoomed) {
      img.style.width = "";
      img.style.maxWidth = "";
      img.style.maxHeight = "";
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
    } else {
      const baseW = Math.min(window.innerWidth * 0.96, Math.max(window.innerWidth * 0.92, img.naturalWidth || 900));
      const targetW = Math.round(baseW * lightboxZoom);
      img.style.width = `${targetW}px`;
      img.style.maxWidth = "none";
      img.style.maxHeight = "none";
      requestAnimationFrame(() => {
        stage.scrollLeft = Math.max(0, (stage.scrollWidth - stage.clientWidth) / 2);
      });
    }
    if (pctBtn) {
      pctBtn.textContent = isZoomed ? `${Math.round(lightboxZoom * 100)}%` : "По экрану";
    }
  }

  function openLightbox(src, caption = "") {
    if (!src) return;
    const img = $("#lightboxImg");
    const lb = $("#lightbox");
    img.src = src;
    $("#lightboxCaption").textContent = caption;
    applyLightboxZoom(1);
    lb.hidden = false;
    document.body.style.overflow = "hidden";
    // On small mobile screens, auto-offer 1.8x zoom for very wide desktop screenshots so small text is instantly readable!
    img.onload = () => {
      if (window.innerWidth <= 560 && img.naturalWidth > img.naturalHeight * 1.25 && lightboxZoom === 1) {
        applyLightboxZoom(1.85);
      }
    };
  }

  function closeLightbox() {
    $("#lightbox").hidden = true;
    $("#lightboxImg").src = "";
    applyLightboxZoom(1);
    document.body.style.overflow = "";
  }

  function logout() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    state.activeKey = null;
    state.masterCryptoKey = null;
    state.core = null;
    state.promptsIframeLoaded = false;
    for (const url of state.mediaUrls.values()) {
      URL.revokeObjectURL(url);
    }
    state.mediaUrls.clear();
    state.mediaPacks = { pc: "idle", mob: "idle", extra: "idle" };
    state.mediaLoaded = false;
    state.mediaLoading = false;
    state.assistantOpen = false;
    state.assistantIdx = null;
    state.assistantInited = false;
    closeLiveChatIfOpen();
    closeLicenseModal();
    const drawer = $("#assistantDrawer");
    if (drawer) drawer.hidden = true;
    const fab = $("#assistantFab");
    if (fab) fab.classList.remove("is-hidden");
    $("#portalShell").hidden = true;
    $("#gateScreen").hidden = false;
    $("#keyInput").value = "";
    $("#gateError").hidden = true;
    $("#keyInput").focus();
    showToast("Вы вышли из кабинета");
  }

  // ==================== EVENT WIRING ====================
  function bindEvents() {
    const keyInput = $("#keyInput");
    keyInput.addEventListener("input", () => {
      keyInput.value = normalizeKeyInput(keyInput.value);
      $("#gateError").hidden = true;
    });

    $("#pasteKeyBtn").addEventListener("click", async () => {
      try {
        const txt = await navigator.clipboard.readText();
        if (txt) {
          keyInput.value = normalizeKeyInput(txt);
          $("#gateError").hidden = true;
          showToast("Ключ вставлен");
        }
      } catch {
        keyInput.focus();
        showToast("Вставьте ключ через Ctrl+V или долгим нажатием");
      }
    });

    $("#keyForm").addEventListener("submit", (e) => {
      e.preventDefault();
      attemptUnlock(keyInput.value, false);
    });

    $("#logoutBtn").addEventListener("click", logout);
    $("#brandHome").addEventListener("click", () => switchTab("start"));

    $$(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetTab = btn.dataset.tab;
        if (targetTab === "bonuses" && state.bonusSub === "secret" && state.core && !isBonus3Open(state.core)) {
          state.bonusSub = "vpn";
          renderBonusesTab();
        }
        switchTab(targetTab);
      });
    });

    $("#lightboxClose").addEventListener("click", closeLightbox);
    $("#lightboxZoomIn").addEventListener("click", () => {
      applyLightboxZoom(lightboxZoom < 1.2 ? 1.8 : lightboxZoom + 0.65);
    });
    $("#lightboxZoomOut").addEventListener("click", () => {
      applyLightboxZoom(lightboxZoom <= 1.6 ? 1 : lightboxZoom - 0.65);
    });
    $("#lightboxZoomReset").addEventListener("click", () => {
      applyLightboxZoom(lightboxZoom > 1.05 ? 1 : 2.1);
    });
    $("#lightboxImg").addEventListener("click", (e) => {
      e.stopPropagation();
      applyLightboxZoom(lightboxZoom > 1.05 ? 1 : 2.1);
    });
    $("#lightboxStage").addEventListener("click", (e) => {
      if (e.target === $("#lightboxStage")) closeLightbox();
    });
    $("#lightbox").addEventListener("click", (e) => {
      if (e.target === $("#lightbox")) closeLightbox();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("#lightbox").hidden) closeLightbox();
        else if (state.assistantOpen) setAssistantOpen(false);
      }
    });

    // Chat Assistant direct controls
    const asstFab = $("#assistantFab");
    if (asstFab) asstFab.addEventListener("click", () => setAssistantOpen(true));
    const asstClose = $("#assistantCloseBtn");
    if (asstClose) asstClose.addEventListener("click", () => setAssistantOpen(false));
    const asstTopics = $("#assistantTopicsBtn");
    if (asstTopics) {
      asstTopics.addEventListener("click", () => {
        appendAssistantCategoriesMessage("Все разделы помощи — выберите нужный, чтобы увидеть готовые решения:");
      });
    }
    const asstReset = $("#assistantResetBtn");
    if (asstReset) {
      asstReset.addEventListener("click", () => {
        resetAssistantChat();
        showToast("Диалог обновлён");
      });
    }
    const asstForm = $("#assistantForm");
    const asstInput = $("#assistantInput");
    if (asstForm && asstInput) {
      asstForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = asstInput.value.trim();
        if (!val) return;
        asstInput.value = "";
        appendUserAndRespond({ text: val });
      });
      asstInput.addEventListener("input", () => updateAssistantSuggestions(asstInput.value));
    }

    // Delegated interactive actions inside decrypted portal
    document.addEventListener("click", (e) => {
      const devBtn = e.target.closest("[data-set-device]");
      if (devBtn) {
        const nextDev = devBtn.dataset.setDevice;
        state.device = nextDev;
        state.deviceIsManual = true;
        state.flowBypassDev = "";
        state.flippedImgs.clear();
        try {
          localStorage.setItem(STORAGE_DEVICE, state.device);
        } catch {}
        preserveVisualAnchor(
          devBtn,
          () => $(`[data-set-device="${nextDev}"]`),
          () => {
            renderStartTab();
            renderHelpTab();
            renderBonusesTab();
            hydrateVaultImages();
          }
        );
        showToast(
          state.device === "pc"
            ? "Показан вид для ПК (Windows / Mac)"
            : `Показан мобильный вид (${state.device === "iphone" ? "iPhone" : "Android"})`
        );
        return;
      }

      const resetDevBtn = e.target.closest("[data-reset-device-auto]");
      if (resetDevBtn) {
        state.device = state.detectedPlatform.device;
        state.deviceIsManual = false;
        state.flowBypassDev = "";
        state.flippedImgs.clear();
        try {
          localStorage.removeItem(STORAGE_DEVICE);
        } catch {}
        preserveVisualAnchor(
          $(".controls-row-compact"),
          () => $(".controls-row-compact"),
          () => {
            renderStartTab();
            renderHelpTab();
            renderBonusesTab();
            hydrateVaultImages();
          }
        );
        showToast(`Возвращено автоопределение: ${state.detectedPlatform.osLabel}`);
        return;
      }

      const modeBtn = e.target.closest("[data-set-mode]");
      if (modeBtn) {
        const nextMode = modeBtn.dataset.setMode;
        state.readMode = nextMode;
        try {
          localStorage.setItem(STORAGE_MODE, state.readMode);
        } catch {}
        preserveVisualAnchor(
          modeBtn,
          () => $(`[data-set-mode="${nextMode}"]`),
          () => {
            renderStartTab();
          }
        );
        return;
      }

      const flipBtn = e.target.closest("[data-flip-img]");
      if (flipBtn) {
        const k = flipBtn.dataset.flipImg;
        if (state.flippedImgs.has(k)) state.flippedImgs.delete(k);
        else state.flippedImgs.add(k);
        const parentStage = flipBtn.closest(".stage-card");
        const inWizard = Boolean(flipBtn.closest(".wizard-box"));
        const findFlip = () =>
          $$("[data-flip-img]").find((btn) => btn.dataset.flipImg === k) || null;
        preserveVisualAnchor(flipBtn, findFlip, () => {
          if (inWizard && parentStage && updateStageWizardInPlace(parentStage.id)) {
            return;
          }
          renderStartTab();
        });
        return;
      }

      const wizBtn = e.target.closest("[data-wiz-stage]");
      if (wizBtn && !wizBtn.disabled) {
        const sid = wizBtn.dataset.wizStage;
        const nextIdx = Number(wizBtn.dataset.wizIdx);
        const clickedTopDot = Boolean(wizBtn.closest(".wizard-dots"));
        state.stageStepIdx[sid] = nextIdx;
        const wizBox = $(`#${sid} .wizard-box`);
        if (wizBox && updateStageWizardInPlace(sid)) {
          const topOffset = getScrollOffset(14);
          const rect = wizBox.getBoundingClientRect();
          const maxComfortTop = Math.min(240, Math.round(window.innerHeight * 0.32));
          if (clickedTopDot) {
            if (rect.top < topOffset - 6 || rect.top > window.innerHeight - 160) {
              scrollToElement(wizBox, "smooth", 14);
            }
          } else if (rect.top < topOffset - 6 || rect.top > maxComfortTop) {
            scrollToElement(wizBox, "smooth", 14);
          }
        } else {
          renderStartTab();
          const nextWiz = $(`#${sid} .wizard-box`) || $(`#${sid}`);
          if (nextWiz) scrollToElement(nextWiz, "smooth", 14);
        }
        return;
      }

      const stageAnchorLink = e.target.closest('a[href^="#stage-"]');
      if (stageAnchorLink) {
        const href = stageAnchorLink.getAttribute("href");
        const tgt = href ? $(href) : null;
        if (tgt) {
          e.preventDefault();
          scrollToElement(tgt, "smooth", 14);
          return;
        }
      }

      const retryMediaBtn = e.target.closest("[data-retry-media]");
      if (retryMediaBtn) {
        Object.keys(state.mediaPacks).forEach((k) => {
          if (state.mediaPacks[k] === "error") state.mediaPacks[k] = "idle";
        });
        $$(".vault-img-wrap.load-failed").forEach((w) => {
          w.classList.remove("load-failed");
          const oldRetry = $(".vault-img-retry", w);
          if (oldRetry) oldRetry.remove();
          w.setAttribute("data-load-label", "Загрузка скриншотов...");
        });
        hydrateVaultImages();
        return;
      }

      const scrollToBtn = e.target.closest("[data-scroll-to]");
      if (scrollToBtn) {
        const tgt = $(scrollToBtn.dataset.scrollTo);
        if (tgt) scrollToElement(tgt, "smooth", 14);
        return;
      }

      const finBtn = e.target.closest("[data-finish-stage]");
      if (finBtn) {
        const sid = finBtn.dataset.finishStage;
        const anchor = finBtn.dataset.nextAnchor;
        const jumpTab = finBtn.dataset.jumpTab;
        state.doneStages.add(sid);
        saveJson(STORAGE_DONE, [...state.doneStages]);
        renderStartTab();
        showToast("Этап завершён!");
        if (jumpTab) {
          switchTab(jumpTab);
          return;
        }
        if (anchor) {
          requestAnimationFrame(() => {
            const target = $(anchor);
            if (target) scrollToElement(target, "smooth", 14);
          });
        }
        return;
      }

      const fixBtn = e.target.closest("[data-fix-email]");
      if (fixBtn) {
        state.savedEmail = fixBtn.dataset.fixEmail;
        try {
          localStorage.setItem(STORAGE_EMAIL, state.savedEmail);
        } catch {}
        preserveVisualAnchor(
          $(".email-helper-card"),
          () => $(".email-helper-card"),
          () => {
            renderStartTab();
          }
        );
        showToast("Опечатка исправлена!");
        return;
      }

      const copyBtn = e.target.closest("[data-copy-text]");
      if (copyBtn) {
        copyText(copyBtn.dataset.copyText, "Скопировано в буфер обмена!");
        return;
      }

      const simAct = e.target.closest("[data-sim-action]");
      if (simAct) {
        const act = simAct.dataset.simAction;
        if (act === "reset") {
          state.simStep = 0;
          state.simModel = "";
        } else if (act === "open-model" && state.simStep === 0) {
          state.simStep = 1;
        } else if (act === "image-tab" && state.simStep === 1) {
          state.simStep = 2;
        } else if (act === "plus") {
          showToast("Кнопка «+» прикрепляет ваше фото для ретуши или замены фона");
          return;
        } else if (act === "send" && state.simStep === 3) {
          state.simStep = 4;
          showToast("Тренажёр пройден!");
        }
        const simEl = $("#platformSimulator");
        if (simEl) {
          simEl.outerHTML = renderPlatformSimulatorHTML();
        }
        return;
      }

      const simMod = e.target.closest("[data-sim-model]");
      if (simMod) {
        state.simModel = simMod.dataset.simModel;
        state.simStep = 3;
        const simEl = $("#platformSimulator");
        if (simEl) {
          simEl.outerHTML = renderPlatformSimulatorHTML();
        }
        return;
      }

      const stageBtn = e.target.closest("[data-toggle-stage]");
      if (stageBtn) {
        const sid = stageBtn.dataset.toggleStage;
        const inFoot = Boolean(stageBtn.closest(".stage-foot"));
        if (state.doneStages.has(sid)) {
          state.doneStages.delete(sid);
        } else {
          state.doneStages.add(sid);
          showToast("Этап отмечен как выполненный!");
        }
        saveJson(STORAGE_DONE, [...state.doneStages]);
        preserveVisualAnchor(
          stageBtn,
          () => $(`#${sid} ${inFoot ? ".stage-foot" : ".stage-head"} [data-toggle-stage="${sid}"]`),
          () => {
            renderStartTab();
          }
        );
        return;
      }

      const dismissPeakBtn = e.target.closest("[data-dismiss-vip-peak]");
      if (dismissPeakBtn) {
        state.vipPeakDismissed = true;
        try {
          sessionStorage.setItem(STORAGE_PEAK_DISMISSED, "1");
        } catch {}
        const card = dismissPeakBtn.closest(".vip-peak-card");
        if (card) card.remove();
        return;
      }

      const accBtn = e.target.closest("[data-acc-toggle]");
      if (accBtn && !e.target.closest("[data-jump-tab]")) {
        const item = accBtn.closest("[data-acc]");
        if (item) item.classList.toggle("open");
        return;
      }

      const asstOpenBtn = e.target.closest("[data-asst-open]");
      if (asstOpenBtn) {
        setAssistantOpen(true);
        return;
      }

      const asstOpenAskBtn = e.target.closest("[data-asst-open-ask]");
      if (asstOpenAskBtn) {
        setAssistantOpen(true);
        appendUserAndRespond({
          text: asstOpenAskBtn.dataset.asstOpenAsk,
          exactId: asstOpenAskBtn.dataset.asstOpenId || null,
        });
        return;
      }

      const asstAskBtn = e.target.closest("[data-asst-ask]");
      if (asstAskBtn) {
        appendUserAndRespond({
          text: asstAskBtn.dataset.asstAsk,
          exactId: asstAskBtn.dataset.asstChipId || null,
        });
        return;
      }

      const asstIdBtn = e.target.closest("[data-asst-id], [data-asst-pick-id]");
      if (asstIdBtn) {
        const id = asstIdBtn.dataset.asstId || asstIdBtn.dataset.asstPickId;
        const inp = $("#assistantInput");
        if (inp && asstIdBtn.dataset.asstPickId) inp.value = "";
        appendUserAndRespond({ exactId: id });
        return;
      }

      const asstShowCatsBtn = e.target.closest("[data-asst-show-cats]");
      if (asstShowCatsBtn) {
        appendAssistantCategoriesMessage("Выберите раздел — покажу главные решения по нему за 1 клик:");
        return;
      }

      const asstCatBtn = e.target.closest("[data-asst-cat]");
      if (asstCatBtn) {
        appendAssistantCategoryTopics(asstCatBtn.dataset.asstCat, false);
        return;
      }

      const asstCatAllBtn = e.target.closest("[data-asst-cat-all]");
      if (asstCatAllBtn) {
        appendAssistantCategoryTopics(asstCatAllBtn.dataset.asstCatAll, true);
        return;
      }

      const asstFbBtn = e.target.closest("[data-asst-fb]");
      if (asstFbBtn) {
        const row = asstFbBtn.closest(".asst-fb-row");
        const val = asstFbBtn.dataset.asstFb;
        if (row) {
          row.innerHTML =
            val === "yes"
              ? `<span>Отлично! Рад был помочь 🙂</span>`
              : `<span>Понял, подберём точное решение за 2 клика 👇</span>`;
        }
        if (val === "no") {
          appendAssistantCategoriesMessage(
            "Уточните вопрос в 3–4 словах в поле ниже или выберите нужный раздел — сразу покажу все решения по нему:"
          );
        }
        return;
      }

      const jumpBtn = e.target.closest("[data-jump-tab]");
      if (jumpBtn) {
        const t = jumpBtn.dataset.jumpTab;
        const sub = jumpBtn.dataset.jumpSub;
        const rawAnchor = jumpBtn.dataset.jumpAnchor;
        const anchor = rawAnchor === "auto-vpn" ? getDeviceVpnAnchor() : rawAnchor;
        if (jumpBtn.dataset.asstCloseMobile && state.assistantOpen) {
          setAssistantOpen(false);
        }
        if (sub) {
          state.bonusSub = sub;
          renderBonusesTab();
        }
        switchTab(t);
        if (anchor) {
          setTimeout(() => {
            const target = document.getElementById(anchor);
            if (target) scrollToElement(target, "smooth", 14);
          }, 80);
        }
        return;
      }

      const subBtn = e.target.closest("[data-bonus-sub]");
      if (subBtn) {
        const nextSub = subBtn.dataset.bonusSub;
        state.bonusSub = nextSub;
        preserveVisualAnchor(
          subBtn,
          () => $(`[data-bonus-sub="${nextSub}"]`),
          () => {
            renderBonusesTab();
          }
        );
        return;
      }

      const b3OwnerBtn = e.target.closest("[data-b3-owner-toggle]");
      if (b3OwnerBtn && isOwnerKey(state.core)) {
        state.bonus3OwnerPreview = b3OwnerBtn.dataset.b3OwnerToggle;
        renderBonusesTab();
        renderStartTab();
        return;
      }

      const b3SimBtn = e.target.closest("[data-b3-sim]");
      if (b3SimBtn) {
        const nextSim = b3SimBtn.dataset.b3Sim;
        state.bonus3SimId = nextSim;
        preserveVisualAnchor(
          b3SimBtn,
          () => $(`[data-b3-sim="${nextSim}"]`),
          () => {
            renderBonusesTab();
          }
        );
        return;
      }

      const flDevBtn = e.target.closest("[data-flow-dev]");
      if (flDevBtn) {
        const nextFlowDev = flDevBtn.dataset.flowDev;
        state.flowBypassDev = nextFlowDev;
        preserveVisualAnchor(
          flDevBtn,
          () => $(`[data-flow-dev="${nextFlowDev}"]`),
          () => {
            renderBonusesTab();
          }
        );
        return;
      }

      const playDemoBtn = e.target.closest("[data-play-flow-demo]");
      if (playDemoBtn) {
        loadAndPlayFlowDemo(playDemoBtn.dataset.playFlowDemo, playDemoBtn.dataset.videoFile);
        return;
      }

      const copyPromptBtn = e.target.closest("[data-copy-prompt]");
      if (copyPromptBtn) {
        copyText(copyPromptBtn.dataset.copyPrompt, "Промпт скопирован — вставьте его на платформе!");
        return;
      }

      const copyPortalBtn = e.target.closest("[data-copy-portal-url]");
      if (copyPortalBtn) {
        copyText(getShareablePortalUrl(), "Ссылка с вашим ключом скопирована! Вставьте её в Chrome или Safari.");
        return;
      }

      const dismissWvBtn = e.target.closest("[data-dismiss-wv]");
      if (dismissWvBtn) {
        state.webviewDismissed = true;
        renderWebviewBanner();
        return;
      }

      const openVidBtn = e.target.closest("[data-open-video]");
      if (openVidBtn) {
        loadAndPlayVideo(openVidBtn.dataset.openVideo);
        return;
      }

      const vidModeBtn = e.target.closest("[data-video-mode]");
      if (vidModeBtn) {
        loadAndPlayVideo(vidModeBtn.dataset.videoMode);
        return;
      }

      if (e.target.closest("#videoModalClose") || e.target.id === "videoModal") {
        closeVideoModal();
        return;
      }

      const liveChatBtn = e.target.closest("#openLiveChatBtn");
      if (liveChatBtn) {
        openLiveChat(liveChatBtn);
        return;
      }

      if (e.target.closest("#activeKeyBadge") || e.target.closest("#footerLicenseBtn")) {
        openLicenseModal();
        return;
      }

      if (e.target.closest("#licenseModalClose") || e.target.closest("#licenseModalDoneBtn") || e.target.id === "licenseModal") {
        closeLicenseModal();
        return;
      }

      if (e.target.closest("#offlineChatClose") || e.target.closest("#offlineChatDoneBtn") || e.target.id === "liveChatOfflineModal") {
        closeOfflineChatModal();
        return;
      }

      const zoomEl = e.target.closest("[data-zoom-src]");
      if (zoomEl) {
        openLightbox(zoomEl.dataset.zoomSrc, zoomEl.dataset.zoomCap || "");
      }
    });

    document.addEventListener("submit", (e) => {
      if (e.target.closest("#offlineChatForm")) {
        submitOfflineVipForm(e);
        return;
      }
      const sbForm = e.target.closest("#secretBonusForm");
      if (!sbForm) return;
      e.preventDefault();
      const sb = state.core && state.core.secretBonus;
      if (!sb) return;
      const inp = $("#secretBonusInput", sbForm);
      const errEl = $("#secretBonusError");
      const raw = normalizeVipCodeInput(inp ? inp.value : "");
      const allowed = (sb.codes || []).map((c) => normalizeVipCodeInput(c));
      if (raw && allowed.includes(raw)) {
        state.bonus3Unlocked = true;
        state.bonus3OwnerPreview = null;
        try {
          localStorage.setItem(STORAGE_BONUS3, "1");
        } catch {}
        if (errEl) errEl.hidden = true;
        closeLiveChatIfOpen();
        renderBonusesTab();
        renderStartTab();
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast("🎉 VIP-платформа успешно активирована!");
      } else if (errEl) {
        errEl.textContent = (sb.locked && sb.locked.errorMsg) || "Неверный код активации.";
        errEl.hidden = false;
        if (inp) inp.focus();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const vm = $("#videoModal");
        if (vm && !vm.hidden) closeVideoModal();
        else if (state.licenseModalOpen) closeLicenseModal();
        else if (state.offlineChatOpen) closeOfflineChatModal();
        else if (state.liveChatOpen) closeLiveChatIfOpen();
      }
    });
  }

  // ==================== ENCRYPTED ON-DEMAND VIDEO PLAYER ====================
  async function loadAndPlayFlowDemo(demoId, filePath) {
    if (!demoId || !filePath || !state.masterCryptoKey) return;
    if (state.flowDemoUrls[demoId] || state.flowDemoLoading[demoId]) return;
    const box = document.querySelector(`[data-flow-demo-box="${demoId}"]`);
    state.flowDemoLoading[demoId] = true;
    const btn = box && box.querySelector("[data-play-flow-demo]");
    if (btn) {
      btn.disabled = true;
      const lbl = btn.querySelector(".fl-play-label");
      const circ = btn.querySelector(".fl-play-circle");
      if (lbl) lbl.textContent = "Загружаем видео...";
      if (circ) circ.textContent = "⏳";
    }
    try {
      const resp = await fetch(filePath);
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const dec = await decryptVaultBytes(state.masterCryptoKey, await resp.arrayBuffer());
      const url = URL.createObjectURL(new Blob([dec], { type: "video/mp4" }));
      state.flowDemoUrls[demoId] = url;
      if (box) {
        box.classList.add("is-playing");
        box.innerHTML = `<video class="fl-video-el" src="${escapeHtml(url)}" controls autoplay playsinline loop></video>`;
        const v = box.querySelector("video");
        if (v) v.play().catch(() => {});
      }
    } catch (err) {
      console.error("Flow demo video decrypt error:", err);
      showToast("Не удалось загрузить пример видео — попробуйте ещё раз.");
      if (btn) {
        btn.disabled = false;
        const lbl = btn.querySelector(".fl-play-label");
        const circ = btn.querySelector(".fl-play-circle");
        if (lbl) lbl.textContent = "Смотреть реальное видео";
        if (circ) circ.textContent = "▶";
      }
    } finally {
      state.flowDemoLoading[demoId] = false;
    }
  }

  async function loadAndPlayVideo(mode) {
    const m = mode === "mobile" ? "mobile" : "pc";
    state.videoMode = m;
    const modal = $("#videoModal");
    const stage = $("#videoStage");
    const loader = $("#videoLoader");
    const loaderText = $("#videoLoaderText");
    const videoEl = $("#guideVideoEl");
    if (!modal || !videoEl || !state.core || !state.core.videoGuides) return;

    const cfg = state.core.videoGuides[m];
    if (!cfg) return;

    $$(".video-mode-btn", modal).forEach((b) => b.classList.toggle("active", b.dataset.videoMode === m));
    if (stage) stage.classList.toggle("is-mobile", m === "mobile");

    const qLinksEl = $("#videoQuickLinks");
    if (qLinksEl && Array.isArray(state.core.videoGuides.quickLinks)) {
      qLinksEl.innerHTML = state.core.videoGuides.quickLinks
        .map(
          (lnk) =>
            `<a class="btn ${lnk.style === "primary" ? "btn-primary" : "btn-outline"} btn-sm" href="${escapeHtml(lnk.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(lnk.label)}</a>`
        )
        .join("");
    }

    modal.hidden = false;
    document.body.style.overflow = "hidden";

    if (state.videoUrls[m]) {
      if (loader) loader.hidden = true;
      videoEl.hidden = false;
      if (videoEl.src !== state.videoUrls[m]) {
        videoEl.src = state.videoUrls[m];
      }
      videoEl.currentTime = 0;
      videoEl.play().catch(() => {});
      return;
    }

    videoEl.pause();
    videoEl.hidden = true;
    if (loader) loader.hidden = false;
    if (loaderText) loaderText.textContent = "Загружаем и расшифровываем видеоинструкцию...";

    try {
      const resp = await fetch(cfg.file, { cache: "force-cache" });
      if (!resp.ok) throw new Error("Video fetch failed");
      const encBuf = await resp.arrayBuffer();
      const plainBuf = await decryptVaultBytes(state.masterCryptoKey, encBuf);
      const url = URL.createObjectURL(new Blob([plainBuf], { type: "video/mp4" }));
      state.videoUrls[m] = url;

      if (state.videoMode !== m || modal.hidden) return;
      if (loader) loader.hidden = true;
      videoEl.hidden = false;
      videoEl.src = url;
      videoEl.play().catch(() => {});
    } catch (err) {
      console.error("Video decrypt error:", err);
      if (loaderText) loaderText.textContent = "Не удалось загрузить видео. Проверьте интернет и попробуйте снова.";
    }
  }

  function closeVideoModal() {
    const modal = $("#videoModal");
    const videoEl = $("#guideVideoEl");
    if (videoEl) {
      videoEl.pause();
    }
    if (modal) modal.hidden = true;
    document.body.style.overflow = "";
  }

  // ==================== HOLIDAY NOTICE (AUTO-EXPIRING 2027-01-08 12:00 MSK) ====================
  const HOLIDAY_EXPIRES_AT = new Date("2027-01-08T12:00:00+03:00").getTime();
  function isHolidayNoticeActive() {
    return Date.now() < HOLIDAY_EXPIRES_AT;
  }

  function initHolidayNotice() {
    const wrap = $("#holidayNoticeWrap");
    if (!wrap) return;
    const DISMISS_KEY = "ns_ny2027_notice_dismissed_v1";
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === "1";
    } catch {}

    if (isHolidayNoticeActive() && !dismissed) {
      wrap.hidden = false;
    } else {
      wrap.hidden = true;
    }

    const closeBtn = $("#holidayNoticeClose");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        wrap.hidden = true;
        try {
          localStorage.setItem(DISMISS_KEY, "1");
        } catch {}
      });
    }

    const asstBtn = $("#holidayOpenAssistantBtn");
    if (asstBtn) {
      asstBtn.addEventListener("click", () => {
        setAssistantOpen(true);
      });
    }
  }

  // ==================== BOOT ====================
  async function init() {
    initTheme();
    renderWebviewBanner();
    initHolidayNotice();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const urlKey = params.get("key");
    if (urlKey) {
      const cleanParams = new URLSearchParams(window.location.search);
      cleanParams.delete("key");
      const qs = cleanParams.toString();
      const newUrl = window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
      try {
        window.history.replaceState({}, "", newUrl);
      } catch {}
      $("#keyInput").value = normalizeKeyInput(urlKey);
      const ok = await attemptUnlock(urlKey, false);
      if (ok) return;
    }

    const savedKey = localStorage.getItem(STORAGE_KEY);
    if (savedKey) {
      $("#keyInput").value = normalizeKeyInput(savedKey);
      const ok = await attemptUnlock(savedKey, true);
      if (ok) return;
    }
  }

  init();
})();
