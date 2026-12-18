/* ADAYDREAM blog: on-demand English text and metadata. */
(() => {
  'use strict';

  const html = document.documentElement;
  const params = new URLSearchParams(location.search);
  const normLang = value => /^zh(?:[-_]|$)/i.test(value || '')
    ? 'zh-CN'
    : /^en(?:[-_]|$)/i.test(value || '') ? 'en' : null;
  const lang = normLang(params.get('lang')) || normLang(html.dataset.siteLang) || normLang(html.lang) || 'zh-CN';
  const en = lang === 'en';
  const toggle = document.getElementById('lang-toggle');
  const notice = document.getElementById('en-notice');
  const original = document.getElementById('en-original');

  const withLang = value => {
    const url = new URL(location.href);
    url.searchParams.set('lang', value === 'en' ? 'en' : 'zh');
    return url.href;
  };
  const switchTo = value => {
    try { localStorage.setItem('adaydream-blog-lang', value); } catch (_) {}
    location.assign(withLang(value));
  };
  const toggleLang = event => {
    if (event) event.preventDefault();
    switchTo(en ? 'zh-CN' : 'en');
  };

  if (toggle) {
    toggle.textContent = en ? '中文' : 'EN';
    toggle.setAttribute('aria-label', en ? 'Switch to Chinese' : 'Switch to English');
    toggle.setAttribute('title', en ? 'Switch to Chinese' : 'Switch to English');
    toggle.setAttribute('href', withLang(en ? 'zh' : 'en'));
    toggle.addEventListener('click', toggleLang);
  }
  if (original) {
    original.setAttribute('href', withLang('zh'));
    original.addEventListener('click', toggleLang);
  }

  if (!en) {
    html.classList.remove('blog-en-pending');
    return;
  }

  const UI_URL = '/en/ui.json';
  const PAGE_URL = '/en/pages/p_';
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'content', 'value'];
  const SKIP = 'script,style,noscript,textarea,code,pre,kbd,samp,svg,math,.katex,.MathJax,.katex-display,figure.highlight,[translate="no"],[data-i18n-skip]';
  const CJK = /[\u3400-\u9fff]/;
  const memory = new Map();
  let uiMap = Object.create(null);
  let pageMap = Object.create(null);
  let uiPromise;
  let ready = false;

  // FNV-1a matches work/build-en-data.cjs and tools/build-en-search.mjs.
  const hash = value => {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8);
  };
  const normalizePath = value => {
    let path = value || '/';
    try { path = decodeURI(path); } catch (_) {}
    try { path = encodeURI(path); } catch (_) {}
    path = path.replace(/\/index\.html?$/i, '/');
    if (!path.startsWith('/')) path = '/' + path;
    if (!path.endsWith('/')) path += '/';
    return path;
  };
  const pageKey = () => normalizePath(location.pathname);

  const fetchJson = url => fetch(url, { credentials: 'same-origin' })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);

  const loadUi = () => {
    if (!uiPromise) {
      uiPromise = fetchJson(UI_URL).then(data => {
        uiMap = data && data.ui ? data.ui : Object.create(null);
        return uiMap;
      });
    }
    return uiPromise;
  };

  const loadPage = () => {
    const key = pageKey();
    if (memory.has(key)) return memory.get(key);
    const promise = fetchJson(PAGE_URL + hash(key) + '.json').then(data => {
      if (!data || typeof data !== 'object') return Object.create(null);
      return data;
    });
    memory.set(key, promise);
    return promise;
  };

  const applyPattern = text => {
    let match = text.match(/^(\d+(?:\.\d+)?) 分钟$/);
    if (match) return match[1] + ' min';
    match = text.match(/^(.*) · 唱片封面$/s);
    if (match) return match[1] + ' · Album cover';
    match = text.match(/^塞壬唱片\s*-\s*MSR\s*[・·]\s*(.*)$/s);
    if (match) return 'Monster Siren - MSR · ' + match[1];
    return null;
  };

  const replaceTrimmed = (raw, translated) => {
    const trimmed = raw.trim();
    const start = raw.indexOf(trimmed);
    if (start < 0) return raw;
    return raw.slice(0, start) + translated + raw.slice(start + trimmed.length);
  };

  const translateText = (node, map) => {
    if (!node || node.nodeType !== 3) return;
    const raw = node.nodeValue;
    const trimmed = raw.trim();
    if (!trimmed || !CJK.test(trimmed)) return;
    const translated = map[trimmed] || applyPattern(trimmed);
    if (translated) node.nodeValue = replaceTrimmed(raw, translated);
  };

  const translateAttr = (element, attr) => {
    if (!element.hasAttribute(attr)) return;
    const raw = element.getAttribute(attr);
    if (!raw || !CJK.test(raw)) return;
    const trimmed = raw.trim();
    let translated = uiMap[trimmed] || pageMap[trimmed] || applyPattern(trimmed);
    if (attr === 'title') {
      const date = trimmed.match(/^(创建时间|修改时间)：(.*)$/s);
      if (date) translated = (date[1] === '创建时间' ? 'Created: ' : 'Updated: ') + date[2];
    }
    if (translated) element.setAttribute(attr, replaceTrimmed(raw, translated));
  };

  const inPost = node => {
    const element = node.nodeType === 3 ? node.parentElement : node;
    return Boolean(element && element.closest && element.closest('.post-body'));
  };

  const translateTree = root => {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || !CJK.test(node.nodeValue || '') || parent.closest(SKIP)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (CJK.test(node.nodeValue || '')) nodes.push(node);
    }
    nodes.forEach(textNode => {
      translateText(textNode, inPost(textNode) ? pageMap : uiMap);
    });
  };

  const translateAttributes = root => {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[title],[placeholder],[aria-label],[alt],[content],[value]').forEach(element => {
      if (element.closest(SKIP)) return;
      ATTRS.forEach(attr => translateAttr(element, attr));
    });
  };

  const translateTitle = () => {
    const parts = document.title.split(' | ');
    const translated = parts.map(part => {
      const value = part.trim();
      if (uiMap[value]) return uiMap[value];
      const label = value.match(/^(标签|分类)\s*[:：]\s*(.*)$/s);
      if (label) {
        const name = label[2].trim();
        return (label[1] === '标签' ? 'Tag: ' : 'Category: ') + (uiMap[name] || name);
      }
      return part;
    }).join(' | ');
    if (translated !== document.title) document.title = translated;
  };

  const translateDocument = () => {
    const body = document.body;
    if (!body) return;
    translateTitle();
    translateTree(body);
    translateAttributes(body);
    const head = document.head;
    if (head) {
      translateAttributes(head);
      head.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[property="og:site_name"],meta[property="article:author"],meta[property="article:tag"],meta[name="twitter:title"],meta[name="twitter:description"]').forEach(meta => {
        const raw = meta.getAttribute('content');
        if (!raw) return;
        const trimmed = raw.trim();
        const translated = uiMap[trimmed] || pageMap[trimmed] || applyPattern(trimmed);
        if (translated) meta.setAttribute('content', replaceTrimmed(raw, translated));
      });
      const locale = head.querySelector('meta[property="og:locale"]');
      if (locale) locale.setAttribute('content', 'en_US');
    }
    document.querySelectorAll('article[lang]').forEach(article => article.setAttribute('lang', 'en'));
    if (notice) notice.hidden = false;
  };

  const apply = async () => {
    html.classList.add('blog-en-pending');
    try {
      const [ui, page] = await Promise.all([loadUi(), loadPage()]);
      if (!ui) throw new Error('English interface data unavailable');
      pageMap = page || Object.create(null);
      html.lang = 'en';
      html.dataset.siteLang = 'en';
      translateDocument();
      ready = true;
      html.classList.remove('blog-en-pending');
    } catch (error) {
      html.lang = 'zh-CN';
      html.dataset.siteLang = 'zh';
      html.classList.remove('blog-en-pending');
      if (notice) {
        notice.hidden = false;
        notice.textContent = 'The English version could not load. Showing the Chinese original.';
      }
    }
  };

  const onNavigation = () => {
    if (!ready) return;
    const wrap = document.querySelector('.content-wrap');
    if (wrap) wrap.style.visibility = 'hidden';
    loadPage().then(page => {
      pageMap = page || Object.create(null);
      html.lang = 'en';
      html.dataset.siteLang = 'en';
      translateDocument();
      if (wrap) wrap.style.visibility = '';
    }).catch(() => {
      if (wrap) wrap.style.visibility = '';
    });
  };

  const observe = () => {
    const observer = new MutationObserver(records => {
      if (!ready) return;
      const textRoots = [];
      const elementRoots = [];
      records.forEach(record => {
        if (record.type === 'characterData') {
          textRoots.push(record.target);
        } else if (record.type === 'childList') {
          record.addedNodes.forEach(node => {
            if (node.nodeType === 3) textRoots.push(node);
            else if (node.nodeType === 1) elementRoots.push(node);
          });
        } else if (record.type === 'attributes') {
          elementRoots.push(record.target);
        }
      });
      textRoots.forEach(node => {
        if (node.nodeType === 3) translateText(node, inPost(node) ? pageMap : uiMap);
      });
      elementRoots.forEach(node => {
        if (node.nodeType !== 1) return;
        if (node.closest && node.closest(SKIP)) return;
        if (node.querySelectorAll) node.querySelectorAll('[title],[placeholder],[aria-label],[alt],[content],[value]').forEach(element => {
          if (element.closest(SKIP)) return;
          ATTRS.forEach(attr => translateAttr(element, attr));
        });
        ATTRS.forEach(attr => translateAttr(node, attr));
        translateTree(node);
      });
      translateTitle();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  };

  const start = () => {
    apply().then(() => {
      if (ready) observe();
    });
  };

  window.addEventListener('pjax:success', onNavigation);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
