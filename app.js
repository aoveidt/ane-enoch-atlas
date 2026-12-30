(() => {
  'use strict';

  const DATA_URL = './data/subjects.json';
  const SITE_TITLE = 'ANE, Enoch & Mythology Atlas';
  const DEFAULT_ID = 's01';

  const RESOURCE_GROUPS = [
    { key: 'primaryTexts', label: 'Primary Texts' },
    { key: 'youtubeChannels', label: 'YouTube Channels' },
    { key: 'archives', label: 'Archives' }
  ];

  const state = {
    subjects: [],
    byId: new Map(),
    activeId: null,
    navGroups: [],
    navLinks: new Map(),
    noResultsEl: null
  };

  const els = {};

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    if (!node) return;
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function normalizeHash(rawHash) {
    return (rawHash || '').replace(/^#/, '').trim().toLowerCase();
  }

  function resolveSubjectId(rawHash) {
    const candidate = normalizeHash(rawHash);
    if (candidate && state.byId.has(candidate)) {
      return candidate;
    }
    if (state.byId.has(DEFAULT_ID)) {
      return DEFAULT_ID;
    }
    return state.subjects.length ? state.subjects[0].id : null;
  }

  function buildSearchHaystack(subject) {
    const parts = [
      subject.num,
      subject.title,
      subject.subtitle,
      subject.clusterName,
      subject.era,
      Array.isArray(subject.languages) ? subject.languages.join(' ') : '',
      subject.overview
    ];
    return parts.filter(Boolean).join(' ').toLowerCase();
  }

  function setNavOpen(isOpen, options) {
    const opts = options || {};
    const open = Boolean(isOpen);
    document.body.classList.toggle('nav-open', open);
    if (els.sidebar) {
      els.sidebar.classList.toggle('is-open', open);
    }
    if (els.mobileBtn) {
      els.mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (!open && opts.focusReader && els.reader) {
      els.reader.focus({ preventScroll: true });
    }
  }

  function renderError(title, detail) {
    if (!els.subjectView) return;
    clear(els.subjectView);

    const box = el('div', 'state-message');
    box.setAttribute('role', 'alert');
    box.appendChild(el('h2', 'state-message-title', title));
    if (detail) {
      box.appendChild(el('p', 'state-message-body', detail));
    }
    els.subjectView.appendChild(box);

    if (els.pager) clear(els.pager);
    if (els.mobileLabel) els.mobileLabel.textContent = 'Unavailable';
  }

  function renderSidebar(subjects) {
    if (!els.domainNav) return;
    clear(els.domainNav);
    state.navGroups = [];
    state.navLinks.clear();

    const clusterOrder = [];
    const grouped = new Map();

    for (const subject of subjects) {
      const clusterKey = subject.cluster || 'I';
      if (!grouped.has(clusterKey)) {
        grouped.set(clusterKey, {
          cluster: clusterKey,
          clusterName: subject.clusterName || `Cluster ${clusterKey}`,
          items: []
        });
        clusterOrder.push(clusterKey);
      }
      grouped.get(clusterKey).items.push(subject);
    }

    const fragment = document.createDocumentFragment();

    for (const clusterKey of clusterOrder) {
      const group = grouped.get(clusterKey);
      const section = el('section', 'cluster-group');
      section.dataset.cluster = group.cluster;

      const heading = el('h2', 'cluster-heading');
      heading.appendChild(el('span', 'cluster-roman', group.cluster));
      heading.appendChild(el('span', 'cluster-name', group.clusterName));
      section.appendChild(heading);

      const list = el('ul', 'domain-list');
      const linkRecords = [];

      for (const subject of group.items) {
        const li = el('li');
        const link = el('a', 'domain-link');
        link.href = `#${subject.id}`;
        link.dataset.id = subject.id;

        link.appendChild(el('span', 'domain-num', subject.num));
        link.appendChild(el('span', 'domain-title', subject.title));

        li.appendChild(link);
        list.appendChild(li);

        state.navLinks.set(subject.id, link);
        linkRecords.push({
          itemEl: li,
          linkEl: link,
          haystack: buildSearchHaystack(subject)
        });
      }

      section.appendChild(list);
      fragment.appendChild(section);
      state.navGroups.push({ sectionEl: section, records: linkRecords });
    }

    const noResults = el('p', 'no-results state-message', 'No matching domains found.');
    noResults.hidden = true;
    fragment.appendChild(noResults);
    state.noResultsEl = noResults;

    els.domainNav.appendChild(fragment);
  }

  function applySearchFilter(query) {
    const q = (query || '').trim().toLowerCase();
    let totalVisible = 0;

    for (const group of state.navGroups) {
      let groupVisible = 0;
      for (const rec of group.records) {
        const matched = !q || rec.haystack.includes(q);
        rec.itemEl.hidden = !matched;
        if (matched) groupVisible += 1;
      }
      group.sectionEl.hidden = groupVisible === 0;
      totalVisible += groupVisible;
    }

    if (state.noResultsEl) {
      state.noResultsEl.hidden = totalVisible > 0;
    }
  }

  function updateActiveNav(activeId) {
    for (const [id, link] of state.navLinks.entries()) {
      const isActive = id === activeId;
      link.classList.toggle('is-active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  }

  function renderHeader(subject) {
    const header = el('header', 'subject-header');

    const eyebrowRow = el('div', 'subject-eyebrow-row');
    eyebrowRow.appendChild(
      el('p', 'cluster-eyebrow', `Cluster ${subject.cluster} · ${subject.clusterName}`)
    );
    eyebrowRow.appendChild(el('span', 'subject-code', subject.num));
    header.appendChild(eyebrowRow);

    header.appendChild(el('h1', 'subject-title', subject.title));

    if (subject.subtitle) {
      header.appendChild(el('p', 'subject-subtitle', subject.subtitle));
    }

    const hasEra = Boolean(subject.era);
    const langs = Array.isArray(subject.languages) ? subject.languages : [];
    if (hasEra || langs.length) {
      const metaRow = el('div', 'meta-row');
      if (hasEra) {
        const eraEl = el('span', 'meta-era', subject.era);
        metaRow.appendChild(eraEl);
      }
      if (langs.length) {
        const langWrap = el('div', 'lang-list');
        for (const lang of langs) {
          langWrap.appendChild(el('span', 'lang-pill', lang));
        }
        metaRow.appendChild(langWrap);
      }
      header.appendChild(metaRow);
    }

    return header;
  }

  function renderOverview(subject) {
    const section = el('section', 'subject-overview');
    section.appendChild(el('h2', 'section-heading', 'Overview'));
    section.appendChild(el('p', 'overview-lead', subject.overview || ''));
    return section;
  }

  function renderStrata(subject) {
    const strata = Array.isArray(subject.strata) ? subject.strata : [];
    if (!strata.length) return null;

    const section = el('section', 'strata-section');
    section.appendChild(el('h2', 'section-heading', 'Textual & Historical Strata'));

    const list = el('div', 'strata-list');
    for (const item of strata) {
      const entry = el('div', 'strata-item');
      if (item.heading) {
        entry.appendChild(el('h3', 'strata-heading', item.heading));
      }
      if (item.detail) {
        entry.appendChild(el('p', 'strata-detail', item.detail));
      }
      list.appendChild(entry);
    }

    section.appendChild(list);
    return section;
  }

  function renderComparisonTable(subject) {
    const tableData = subject.comparisonTable;
    if (
      !tableData ||
      !Array.isArray(tableData.headers) ||
      !tableData.headers.length ||
      !Array.isArray(tableData.rows) ||
      !tableData.rows.length
    ) {
      return null;
    }

    const section = el('section', 'comparison-section');
    section.appendChild(el('h2', 'section-heading', 'Comparative Overview'));

    const wrap = el('div', 'table-wrap');
    const table = el('table', 'comparison-table');

    const thead = el('thead');
    const headRow = el('tr');
    for (const headerText of tableData.headers) {
      const th = el('th', null, headerText);
      th.setAttribute('scope', 'col');
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (const row of tableData.rows) {
      if (!Array.isArray(row)) continue;
      const tr = el('tr');
      for (const cellText of row) {
        tr.appendChild(el('td', null, cellText));
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    wrap.appendChild(table);
    section.appendChild(wrap);
    return section;
  }

  function renderEchoes(subject) {
    const echoes = Array.isArray(subject.echoes) ? subject.echoes : [];
    if (!echoes.length) return null;

    const section = el('section', 'echoes-section');
    section.appendChild(el('h2', 'section-heading', 'Cross-Domain Echoes'));

    const list = el('div', 'echoes-list');
    for (const echo of echoes) {
      if (!echo || !echo.targetId) continue;
      const target = state.byId.get(echo.targetId);
      const label = echo.label || (target ? `${target.title} (${target.num})` : echo.targetId);
      const chip = el('a', 'echo-chip', label);
      chip.href = `#${echo.targetId}`;
      list.appendChild(chip);
    }

    if (!list.childNodes.length) return null;
    section.appendChild(list);
    return section;
  }

  function renderResources(subject) {
    const resources = subject.resources;
    if (!resources || typeof resources !== 'object') return null;

    const grid = el('div', 'resources-grid');
    let hasAny = false;

    for (const group of RESOURCE_GROUPS) {
      const items = Array.isArray(resources[group.key]) ? resources[group.key] : [];
      if (!items.length) continue;
      hasAny = true;

      const card = el('div', 'resource-group');
      card.appendChild(el('h3', 'resource-heading', group.label));

      const ul = el('ul', 'resource-list');
      for (const item of items) {
        ul.appendChild(el('li', null, item));
      }
      card.appendChild(ul);
      grid.appendChild(card);
    }

    if (!hasAny) return null;

    const section = el('section', 'resources-section');
    section.appendChild(el('h2', 'section-heading', 'Sources & Further Study'));
    section.appendChild(grid);
    return section;
  }

  function renderPager(index) {
    if (!els.pager) return;
    clear(els.pager);

    const prev = index > 0 ? state.subjects[index - 1] : null;
    const next = index < state.subjects.length - 1 ? state.subjects[index + 1] : null;

    if (prev) {
      const prevLink = el('a', 'pager-link pager-prev');
      prevLink.href = `#${prev.id}`;
      prevLink.appendChild(el('span', 'pager-dir', '← Previous'));
      prevLink.appendChild(el('span', 'pager-title', `${prev.num} · ${prev.title}`));
      els.pager.appendChild(prevLink);
    } else {
      const spacer = el('span', 'pager-spacer');
      spacer.setAttribute('aria-hidden', 'true');
      els.pager.appendChild(spacer);
    }

    if (next) {
      const nextLink = el('a', 'pager-link pager-next');
      nextLink.href = `#${next.id}`;
      nextLink.appendChild(el('span', 'pager-dir', 'Next →'));
      nextLink.appendChild(el('span', 'pager-title', `${next.num} · ${next.title}`));
      els.pager.appendChild(nextLink);
    } else {
      const spacer = el('span', 'pager-spacer');
      spacer.setAttribute('aria-hidden', 'true');
      els.pager.appendChild(spacer);
    }
  }

  function renderSubject(id) {
    const index = state.subjects.findIndex((s) => s.id === id);
    if (index === -1 || !els.subjectView) {
      renderError('Domain not found', 'The requested atlas entry could not be located.');
      return;
    }

    const subject = state.subjects[index];
    state.activeId = subject.id;

    const card = el('div', 'subject-card');
    card.dataset.cluster = subject.cluster || 'I';

    card.appendChild(renderHeader(subject));
    card.appendChild(renderOverview(subject));

    const strataSection = renderStrata(subject);
    if (strataSection) card.appendChild(strataSection);

    const tableSection = renderComparisonTable(subject);
    if (tableSection) card.appendChild(tableSection);

    const echoesSection = renderEchoes(subject);
    if (echoesSection) card.appendChild(echoesSection);

    const resourcesSection = renderResources(subject);
    if (resourcesSection) card.appendChild(resourcesSection);

    clear(els.subjectView);
    els.subjectView.appendChild(card);

    renderPager(index);
    updateActiveNav(subject.id);

    document.title = `${subject.num} · ${subject.title} — ${SITE_TITLE}`;
    if (els.mobileLabel) {
      els.mobileLabel.textContent = `${subject.num} · ${subject.title}`;
    }

    if (els.reader) {
      els.reader.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function syncFromHash() {
    if (!state.subjects.length) return;
    const nextId = resolveSubjectId(window.location.hash);
    if (!nextId) return;
    renderSubject(nextId);
  }

  function bindEvents() {
    window.addEventListener('hashchange', syncFromHash);

    if (els.domainSearch) {
      els.domainSearch.addEventListener('input', (event) => {
        applySearchFilter(event.target.value);
      });
    }

    if (els.domainNav) {
      els.domainNav.addEventListener('click', (event) => {
        const link = event.target.closest('a.domain-link');
        if (!link) return;
        const targetId = link.dataset.id;
        if (targetId && targetId === state.activeId) {
          if (els.reader) els.reader.scrollTop = 0;
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        if (document.body.classList.contains('nav-open')) {
          setNavOpen(false, { focusReader: true });
        }
      });
    }

    if (els.mobileBtn) {
      els.mobileBtn.addEventListener('click', () => {
        const isOpen = document.body.classList.contains('nav-open');
        setNavOpen(!isOpen, { focusReader: isOpen });
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
        setNavOpen(false, { focusReader: true });
      }
    });
  }

  async function init() {
    els.mobileBtn = document.getElementById('mobile-domains-btn');
    els.mobileLabel = document.getElementById('mobile-active-label');
    els.sidebar = document.getElementById('sidebar');
    els.domainSearch = document.getElementById('domain-search');
    els.domainNav = document.getElementById('domain-nav');
    els.reader = document.getElementById('reader');
    els.subjectView = document.getElementById('subject-view');
    els.pager = document.getElementById('subject-pager');

    bindEvents();

    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
      }
      const data = await response.json();
      if (!Array.isArray(data) || !data.length) {
        throw new Error('Archive dataset is empty or malformed.');
      }

      state.subjects = data;
      state.byId.clear();
      for (const subject of data) {
        if (subject && subject.id) {
          state.byId.set(subject.id, subject);
        }
      }

      renderSidebar(state.subjects);
      syncFromHash();

      if (els.domainSearch && els.domainSearch.value) {
        applySearchFilter(els.domainSearch.value);
      }
    } catch (err) {
      const message = err && err.message ? err.message : 'Unable to load atlas data.';
      renderError('Failed to load archive data', message);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
