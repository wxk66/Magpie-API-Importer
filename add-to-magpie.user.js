// ==UserScript==
// @name         Sub2API / NewAPI 添加到 Magpie
// @namespace    local.add-to-magpie
// @version      1.4.0
// @description  在 Sub2API / NewAPI 的每个 API Key 行添加 Magpie 导入按钮，支持选择协议、独立供应商 ID 与站点信息自动填充
// @match        http://*/*
// @match        https://*/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const BUTTON_MARK = 'data-add-to-magpie-row-button';
  const MENU_MARK = 'data-add-to-magpie-menu';
  const STORAGE_KEY = 'add-to-magpie:last-protocol';
  const BUTTON_TEXT = '添加到 Magpie';
  const FULL_KEY_PATTERN = /\bsk-[A-Za-z0-9_-]{8,}\b/g;
  const MASKED_KEY_PATTERN = /\bsk-[^\s"'<>]*(?:\*+|•+|…+|\.{3,}|·{2,})[^\s"'<>]*/i;
  const KEY_LABEL_PATTERN = /api\s*key|api\s*密钥|密钥|令牌|token/i;
  const KEY_PAGE_PATTERN = /(?:api[-_\s]?keys?|tokens?|credentials?|key[-_\s]?management)/i;
  const COPY_PATTERN = /copy|复制|拷贝|clipboard/i;

  // Magpie 官方导入链接支持的端点参数，见 https://usemagpie.ai/docs/import
  const PROTOCOLS = {
    chat: {
      label: 'OpenAI Chat Completions',
      hint: 'Base URL 以 /v1 结尾，Magpie 会拼接 /chat/completions',
    },
    responses: {
      label: 'OpenAI Responses',
      hint: 'Base URL 以 /v1 结尾，Codex 等 Responses 客户端使用',
    },
    anthropic: {
      label: 'Anthropic Messages',
      hint: 'Base URL 为站点根地址，不带 /v1',
    },
    gemini: {
      label: 'Google Gemini',
      hint: 'Base URL 以 /v1beta 结尾',
    },
  };
  const PROTOCOL_ORDER = ['chat', 'responses', 'anthropic', 'gemini'];

  let activeMenu = null;

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' &&
      Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
  }

  function isSupportedPage() {
    const routeLooksLikeKeys = KEY_PAGE_PATTERN.test(location.pathname) || KEY_PAGE_PATTERN.test(document.title);
    if (routeLooksLikeKeys) return true;
    const headings = document.querySelectorAll('h1, h2, h3, h4, label, th, [role="columnheader"]');
    for (const heading of headings) {
      if (KEY_LABEL_PATTERN.test(heading.textContent || '')) return true;
    }
    return false;
  }

  function fullKeyFromText(text) {
    if (!text || MASKED_KEY_PATTERN.test(text)) return null;
    FULL_KEY_PATTERN.lastIndex = 0;
    const match = String(text).match(FULL_KEY_PATTERN);
    FULL_KEY_PATTERN.lastIndex = 0;
    return match ? match[0] : null;
  }

  function fullKeyFromElement(element) {
    const values = [
      element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : '',
      element.getAttribute?.('data-key') || '',
      element.getAttribute?.('data-token') || '',
      element.getAttribute?.('data-clipboard-text') || '',
      element.getAttribute?.('data-value') || '',
      element.getAttribute?.('title') || '',
      element.getAttribute?.('aria-label') || '',
    ];
    for (const value of values) {
      const key = fullKeyFromText(value);
      if (key) return key;
    }
    return null;
  }

  function rowForElement(element) {
    const directRow = element.closest('tr, [role="row"], li');
    if (directRow) return directRow;
    let current = element.parentElement;
    while (current && current !== document.body) {
      const text = current.innerText || '';
      if (text.length <= 1600 && current.querySelector('button, [role="button"], a')) return current;
      current = current.parentElement;
    }
    return element.parentElement;
  }

  function keyDisplayElements() {
    const result = [];
    for (const element of document.querySelectorAll('input, textarea, code, pre, td, [role="cell"], span, p, div')) {
      const text = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
        ? element.value : element.textContent || '';
      if (/\bsk-[A-Za-z0-9_*•·.…xX_-]{3,}\b/.test(text) &&
        (FULL_KEY_PATTERN.test(text) || MASKED_KEY_PATTERN.test(text))) {
        FULL_KEY_PATTERN.lastIndex = 0;
        if (!isVisible(element)) continue;
        const hasKeyDescendant = [...element.children].some((child) =>
          /\bsk-[A-Za-z0-9_*•·.…xX_-]{3,}\b/.test(child.textContent || ''));
        if (!hasKeyDescendant && !result.some((item) => item.contains(element))) result.push(element);
      }
      FULL_KEY_PATTERN.lastIndex = 0;
    }
    return result;
  }

  function copyButtonsInRow(row) {
    return [...row.querySelectorAll('button, [role="button"], a')].filter((button) => {
      if (button.hasAttribute(BUTTON_MARK)) return false;
      const description = [button.textContent, button.getAttribute('title'), button.getAttribute('aria-label')]
        .filter(Boolean).join(' ');
      return COPY_PATTERN.test(description);
    });
  }

  async function readCopiedKey(row) {
    let captured = null;
    let restoreWriteText = null;
    const captureCopy = (event) => {
      const text = event.clipboardData?.getData('text/plain');
      if (text) captured = text;
    };
    document.addEventListener('copy', captureCopy, true);
    // 兼容现代页面只调用 navigator.clipboard.writeText 的复制实现。
    try {
      const clipboard = navigator.clipboard;
      const originalWriteText = clipboard?.writeText;
      if (clipboard && originalWriteText) {
        clipboard.writeText = async (text) => {
          captured = text;
          return originalWriteText.call(clipboard, text);
        };
        restoreWriteText = () => { clipboard.writeText = originalWriteText; };
      }
    } catch {
      // 某些浏览器将 clipboard 属性设为只读，继续使用 copy 事件方案。
    }
    try {
      for (const copyButton of copyButtonsInRow(row)) {
        copyButton.click();
        await new Promise((resolve) => setTimeout(resolve, 80));
        const key = fullKeyFromText(captured);
        if (key) return key;
      }
      try {
        const clipboardText = await navigator.clipboard?.readText();
        const key = fullKeyFromText(clipboardText);
        if (key) return key;
      } catch {
        // 浏览器拒绝剪贴板读取时，交给按钮提示处理。
      }
    } finally {
      document.removeEventListener('copy', captureCopy, true);
      restoreWriteText?.();
    }
    return null;
  }

  function keyFromRow(row) {
    for (const element of row.querySelectorAll('input, textarea, [data-key], [data-token], [data-clipboard-text]')) {
      const key = fullKeyFromElement(element);
      if (key) return key;
    }
    return fullKeyFromText(row.innerText || '');
  }

  function trimTrailingSlashes(pathname) {
    return pathname.replace(/\/+$/, '');
  }

  function findBaseUrl() {
    const candidates = [];
    for (const element of document.querySelectorAll('input, textarea, a')) {
      if (!isVisible(element)) continue;
      const value = element instanceof HTMLAnchorElement ? element.href : element.value;
      if (value) candidates.push(value);
    }
    candidates.push(document.body?.innerText || '');
    for (const text of candidates) {
      const urls = text.match(/https?:\/\/[^\s"'<>`]+/g) || [];
      for (const rawUrl of urls) {
        try {
          const url = new URL(rawUrl.replace(/[),.;，。；]+$/, ''));
          if (url.origin !== location.origin || !/\/v1(?:\/|$)/i.test(url.pathname)) continue;
          url.search = '';
          url.hash = '';
          url.pathname = trimTrailingSlashes(url.pathname);
          return url.toString();
        } catch {
          // 忽略页面中的非 URL 文本。
        }
      }
    }
    return `${location.origin}/v1`;
  }

  // 由站点域名推导供应商 ID：去掉 www.，特殊符号转连字符，只保留小写英文与数字。
  function providerIdFromHost(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
    const id = host.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return id || 'provider';
  }

  const GENERIC_KEY_NAME = /^(?:api\s*(?:key|keys|密钥|令牌)|密钥|令牌|token|tokens|default|默认)$/i;

  function validSiteName(value) {
    const name = String(value || '').trim();
    return name && name.length <= 80 && !GENERIC_KEY_NAME.test(name) ? name : null;
  }

  // 站点级配置：Sub2API 在页面内注入 window.__APP_CONFIG__.site_name，NewAPI 使用 localStorage。
  function configuredSiteName() {
    const sources = [];
    try {
      if (typeof unsafeWindow !== 'undefined' && unsafeWindow.__APP_CONFIG__) sources.push(unsafeWindow.__APP_CONFIG__);
      if (window.__APP_CONFIG__) sources.push(window.__APP_CONFIG__);
    } catch {
      // 跨域或只读时忽略。
    }
    for (const config of sources) {
      const name = validSiteName(config?.site_name || config?.system_name || config?.systemName);
      if (name) return name;
    }
    try {
      const stored = JSON.parse(window.localStorage.getItem('user') || 'null');
      const name = validSiteName(stored?.system_name || stored?.systemName);
      if (name) return name;
    } catch {
      // localStorage 不可用时忽略。
    }
    return null;
  }

  function providerNameForRow() {
    const configured = configuredSiteName();
    if (configured) return configured;

    const metaName = validSiteName(document.querySelector('meta[property="og:site_name"]')?.getAttribute('content'));
    if (metaName) return metaName;

    const titleName = validSiteName(document.title.replace(/\s*[|｜\-–—].*$/, ''));
    if (titleName) return titleName;

    return location.hostname.replace(/^www\./, '') || location.hostname;
  }

  function iconUrlFromAttribute(raw, pageUrl) {
    if (!raw) return null;
    try {
      const url = new URL(raw, pageUrl);
      return url.protocol === 'https:' ? url.toString() : null;
    } catch {
      return null;
    }
  }

  // 优先站点图标（浏览器标签页同款），没有时退回 og:image；Magpie 只接受 https 图片。
  function findIconUrl() {
    const linkSelectors = [
      'link[rel~="icon"][type="image/svg+xml"]',
      'link[rel~="icon"]',
      'link[rel="apple-touch-icon"]',
      'link[rel="apple-touch-icon-precomposed"]',
      'link[rel="mask-icon"]',
    ];
    for (const selector of linkSelectors) {
      for (const link of document.querySelectorAll(selector)) {
        const url = iconUrlFromAttribute(link.getAttribute('href'), location.href);
        if (url) return url;
      }
    }
    const ogImage = document.querySelector('meta[property="og:image"], meta[name="og:image"]');
    return iconUrlFromAttribute(ogImage?.getAttribute('content'), location.href);
  }

  function endpointForProtocol(baseUrl, protocol) {
    const url = new URL(baseUrl);
    if (protocol === 'anthropic') {
      url.pathname = url.pathname.replace(/\/v1$/i, '') || '/';
      if (url.pathname === '/') url.pathname = '';
      return url.toString().replace(/\/$/, '');
    }
    if (protocol === 'gemini') {
      url.pathname = url.pathname.replace(/\/v1$/i, '/v1beta');
      return url.toString();
    }
    return url.toString();
  }

  function createImportUrl(apiKey, row, protocol) {
    const chosen = PROTOCOLS[protocol] ? protocol : 'chat';
    const baseUrl = findBaseUrl();
    const params = new URLSearchParams({
      id: providerIdFromHost(location.hostname),
      name: providerNameForRow(),
      key: apiKey,
      website: location.origin,
    });
    params.set(chosen, endpointForProtocol(baseUrl, chosen));
    const icon = findIconUrl();
    if (icon) params.set('icon', icon);
    return `magpie://import?${params.toString()}`;
  }

  function loadLastProtocol() {
    try {
      const value = window.localStorage.getItem(STORAGE_KEY);
      return PROTOCOLS[value] ? value : 'chat';
    } catch {
      return 'chat';
    }
  }

  function saveLastProtocol(protocol) {
    try {
      window.localStorage.setItem(STORAGE_KEY, protocol);
    } catch {
      // 存储不可用时仅本次会话生效。
    }
  }

  function closeMenu() {
    if (!activeMenu) return;
    activeMenu.remove();
    activeMenu = null;
  }

  function openMenu(button, onPick) {
    if (activeMenu && activeMenu.dataset.owner === button.dataset.owner) {
      closeMenu();
      return;
    }
    closeMenu();
    const menu = document.createElement('div');
    menu.setAttribute(MENU_MARK, 'true');
    menu.dataset.owner = button.dataset.owner || '';
    const rect = button.getBoundingClientRect();
    Object.assign(menu.style, {
      position: 'fixed',
      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 288))}px`,
      top: `${Math.min(rect.bottom + 4, window.innerHeight - 220)}px`,
      zIndex: '2147483647',
      minWidth: '280px',
      padding: '6px',
      background: '#fff',
      color: '#111827',
      border: '1px solid #d1d5db',
      borderRadius: '8px',
      boxShadow: '0 8px 24px rgba(0,0,0,.18)',
      font: '13px/1.4 system-ui, sans-serif',
      textAlign: 'left',
    });
    const title = document.createElement('div');
    title.textContent = '选择 API 协议';
    Object.assign(title.style, { padding: '4px 8px 6px', fontWeight: '600', color: '#6b7280' });
    menu.append(title);
    const last = loadLastProtocol();
    for (const protocol of PROTOCOL_ORDER) {
      const info = PROTOCOLS[protocol];
      const option = document.createElement('button');
      option.type = 'button';
      option.textContent = `${protocol === last ? '✓ ' : ''}${info.label}`;
      option.title = info.hint;
      Object.assign(option.style, {
        display: 'block', width: '100%', padding: '7px 8px', margin: '0', border: '0',
        borderRadius: '6px', background: protocol === last ? '#eef4ff' : 'transparent',
        color: '#111827', font: 'inherit', textAlign: 'left', cursor: 'pointer',
      });
      option.addEventListener('mouseenter', () => { option.style.background = '#eef4ff'; });
      option.addEventListener('mouseleave', () => { option.style.background = protocol === last ? '#eef4ff' : 'transparent'; });
      option.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
        onPick(protocol);
      });
      menu.append(option);
    }
    const hint = document.createElement('div');
    hint.textContent = '悬停查看端点规则；不选时默认 OpenAI Chat Completions';
    Object.assign(hint.style, { padding: '6px 8px 4px', fontSize: '12px', color: '#6b7280' });
    menu.append(hint);
    document.body.append(menu);
    activeMenu = menu;
  }

  document.addEventListener('mousedown', (event) => {
    if (activeMenu && !activeMenu.contains(event.target)) closeMenu();
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
  window.addEventListener('resize', closeMenu);
  window.addEventListener('scroll', closeMenu, true);

  function setButtonMessage(button, message, color = '#b45309') {
    button.textContent = message;
    button.style.background = color;
    window.setTimeout(() => {
      if (button.isConnected) {
        button.textContent = BUTTON_TEXT;
        button.style.background = '#276ef1';
      }
    }, 2600);
  }

  function addRowButton(row) {
    if (!row || row.querySelector(`[${BUTTON_MARK}]`)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(BUTTON_MARK, 'true');
    button.dataset.owner = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    button.textContent = BUTTON_TEXT;
    button.title = '将这一行的完整 API Key 和 /v1 地址导入 Magpie，点击后可选择协议';
    Object.assign(button.style, {
      marginLeft: '8px', padding: '5px 9px', border: '0', borderRadius: '6px',
      background: '#276ef1', color: '#fff', font: '600 12px/1.2 system-ui, sans-serif',
      cursor: 'pointer', whiteSpace: 'nowrap', position: 'relative', zIndex: '2',
    });
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.disabled = true;
      button.textContent = '读取完整 Key…';
      let key = keyFromRow(row);
      if (!key) key = await readCopiedKey(row);
      button.disabled = false;
      if (!key) {
        setButtonMessage(button, '请先用原按钮复制完整 Key');
        return;
      }
      button.textContent = BUTTON_TEXT;
      openMenu(button, (protocol) => {
        saveLastProtocol(protocol);
        window.location.href = createImportUrl(key, row, protocol);
      });
    });
    const actionCell = row.querySelector('td:last-child, [role="cell"]:last-child');
    (actionCell || row).append(button);
  }

  function scanRows() {
    if (!isSupportedPage()) return;
    const rows = new Set();
    for (const element of keyDisplayElements()) {
      const row = rowForElement(element);
      if (row) rows.add(row);
    }
    rows.forEach(addRowButton);
  }

  scanRows();
  let scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = 0;
      scanRows();
    }, 120);
  }

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  window.addEventListener('hashchange', scheduleScan);
  window.addEventListener('popstate', scheduleScan);
})();
