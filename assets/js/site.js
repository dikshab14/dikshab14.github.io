/* Site behaviour: theme, mobile menu, scroll reveals, project filter. */
(function () {
  'use strict';
  var root = document.documentElement;

  /* Theme toggle */
  var themeBtn = document.querySelector('[data-theme-toggle]');
  function labelTheme() {
    if (!themeBtn) return;
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    themeBtn.setAttribute('aria-label', 'Switch to ' + next + ' theme');
  }
  if (themeBtn) {
    labelTheme();
    themeBtn.addEventListener('click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch (e) {}
      labelTheme();
    });
  }

  /* Header border once the page has scrolled */
  var header = document.querySelector('[data-header]');
  function onScroll() { if (header) header.classList.toggle('is-scrolled', window.scrollY > 8); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Mobile menu */
  var navBtn = document.querySelector('[data-nav-toggle]');
  var nav = document.getElementById('site-nav');
  function setNav(open) {
    if (!navBtn || !nav) return;
    nav.classList.toggle('is-open', open);
    navBtn.setAttribute('aria-expanded', String(open));
    navBtn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
  }
  if (navBtn && nav) {
    navBtn.addEventListener('click', function () { setNav(navBtn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navBtn.getAttribute('aria-expanded') === 'true') { setNav(false); navBtn.focus(); }
    });
    window.matchMedia('(min-width: 56.3125em)').addEventListener('change', function () { setNav(false); });
  }

  /* Scroll reveals, staggered within each group */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      var shown = 0;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.style.setProperty('--i', Math.min(shown++, 6));
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* Project filter */
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var cards = Array.prototype.slice.call(document.querySelectorAll('[data-kind]'));
  var status = document.querySelector('[data-filter-status]');
  function applyFilter(kind) {
    var count = 0;
    cards.forEach(function (card) {
      var show = kind === 'all' || card.dataset.kind === kind;
      card.hidden = !show;
      if (show) { count++; card.classList.add('is-in'); }
    });
    chips.forEach(function (chip) { chip.setAttribute('aria-pressed', String(chip.dataset.filter === kind)); });
    if (status) status.textContent = count + (count === 1 ? ' project shown' : ' projects shown');
  }
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var kind = chip.dataset.filter;
      if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.startViewTransition(function () { applyFilter(kind); });
      } else {
        applyFilter(kind);
      }
    });
  });
})();
