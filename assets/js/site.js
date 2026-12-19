/* Saltys Beach House — plain JavaScript, no dependencies.
   1 header (solid on scroll, hides on the way down)   2 mobile drawer
   3 menu sub-nav (scroll-spy, sliding pill)            4 today: hours + ritual   5 reveal on scroll
   5b title text: words rise in, one after another (text stays in the HTML; split only in the browser)
   6 footer lake: ski boat + glints (boat.js, fetched only when the footer comes near; ripple.js is kept but not loaded) */
(() => {
  const root = document.documentElement;
  const header = document.querySelector('[data-header]');
  const menubar = document.querySelector('[data-menubar]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPLIT = '.hero__title, h1.display, .display[style*="--red"], .two .title, .intro__text';   // keep in step with site.css section 10
  let lastY = scrollY, lockUntil = 0, ticking = false, spy = () => {};

  /* 1 ─ header */
  const onScroll = () => {
    ticking = false;
    const y = scrollY;
    header.classList.toggle('is-solid', y > 24);
    if (!root.classList.contains('drawer-open') && performance.now() > lockUntil && Math.abs(y - lastY) > 4) {
      root.classList.toggle('header-hidden', y > lastY && y > 260);
    }
    lastY = y;
    spy();
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  /* 2 ─ mobile drawer */
  const burger = document.querySelector('[data-burger]');
  const drawer = document.querySelector('[data-drawer]');
  const setDrawer = (open) => {
    drawer.hidden = !open;
    root.classList.toggle('drawer-open', open);
    burger.setAttribute('aria-expanded', String(open));
    if (open) root.classList.remove('header-hidden');
  };
  burger.addEventListener('click', () => setDrawer(drawer.hidden));
  drawer.addEventListener('click', (ev) => { if (ev.target.closest('a')) setDrawer(false); });
  addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !drawer.hidden) { setDrawer(false); burger.focus(); } });
  matchMedia('(min-width: 960px)').addEventListener('change', (m) => { if (m.matches) setDrawer(false); });

  /* 3 ─ menu sub-nav */
  if (menubar) {
    const strip = menubar.querySelector('[data-strip]');
    const ink = menubar.querySelector('[data-ink]');
    const chips = [...menubar.querySelectorAll('.menubar__chip')];
    const byId = new Map(chips.map((c) => [c.hash.slice(1), c]));
    const sections = [...document.querySelectorAll('[data-section]')];
    let active;

    const place = (smooth) => {
      const chip = byId.get(active);
      chips.forEach((c) => {
        c.classList.toggle('is-active', c === chip);
        if (c === chip) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current');
      });
      if (!chip) { ink.style.opacity = 0; return; }
      ink.style.opacity = 1;
      ink.style.width = chip.offsetWidth + 'px';
      ink.style.transform = `translateX(${chip.offsetLeft}px)`;
      strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2, behavior: smooth && !reduce ? 'smooth' : 'auto' });
    };

    spy = () => {
      const line = menubar.getBoundingClientRect().bottom + 48;
      let current;
      for (const s of sections) { if (s.getBoundingClientRect().top <= line) current = s.id; else break; }
      if (current !== active) { active = current; place(true); }
    };

    chips.forEach((chip) => chip.addEventListener('click', (ev) => {
      const target = document.getElementById(chip.hash.slice(1));
      if (!target) return;
      ev.preventDefault();
      lockUntil = performance.now() + 1100;                 // keep the header tucked away while we travel
      root.classList.add('header-hidden');
      const top = target.getBoundingClientRect().top + scrollY - menubar.offsetHeight + 1;
      scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
      history.replaceState(null, '', chip.hash);
    }));

    addEventListener('resize', () => place(false));
    if (document.fonts) document.fonts.ready.then(() => place(false));
  }

  /* 4 ─ today: opening hours and the daily ritual, in Penticton time */
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', weekday: 'short', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).reduce((o, p) => (o[p.type] = p.value, o), {});
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday.slice(0, 3));
  const now = Number(parts.hour) * 60 + Number(parts.minute);
  const md = parts.month + '-' + parts.day;
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const clock = (t) => { const [h, m] = t.split(':').map(Number); const hh = h % 12 || 12; return hh + (m ? ':' + String(m).padStart(2, '0') : '') + (h % 24 < 12 ? 'am' : 'pm'); };

  document.querySelectorAll('[data-open-now]').forEach((el) => {
    try {
      const list = JSON.parse(el.dataset.hours);           /* special days (Christmas) carry a date and win */
      const today = list.find((h) => h.date === md) || list.find((h) => h.days && h.days.includes(dow));
      if (!today) return;
      if (today.closed) { el.textContent = 'Closed today'; return; }
      const open = now >= mins(today.open) && now < mins(today.close);
      el.textContent = open ? `Open now until ${clock(today.close)}` : `Today ${today.text}`;
    } catch (err) { /* keep the fallback text already in the page */ }
  });
  document.querySelectorAll('.hours__row[data-days]').forEach((row) => row.classList.toggle('is-today', row.dataset.days.split(',').includes(String(dow))));
  document.querySelectorAll('.ritual[data-dow]').forEach((li) => li.classList.toggle('is-today', Number(li.dataset.dow) === dow));

  /* 5 ─ reveal on scroll */
  const reveals = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach((el) => io.observe(el));
  } else reveals.forEach((el) => el.classList.add('is-in'));

  /* 5b ─ title text reveal: hero titles on load, red titles when they scroll in */
  const splits = document.querySelectorAll(SPLIT);
  if (!reduce && 'IntersectionObserver' in window) {
    splits.forEach((el) => {
      const words = el.textContent.trim().split(/\s+/);
      el.setAttribute('aria-label', words.join(' '));
      el.innerHTML = words.map((w, i) => `<span class="sw" aria-hidden="true"><span style="--i:${i}">${w.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</span></span>`).join(' ');
      el.classList.add('is-split');
    });
    const tio = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); tio.unobserve(en.target); } }), { rootMargin: '0px 0px -10% 0px' });
    requestAnimationFrame(() => splits.forEach((el) => tio.observe(el)));
  }

  /* 6 ─ footer lake: nothing is downloaded until the footer is about a screen away */
  const foot = document.querySelector('.site-footer');
  if (foot && 'IntersectionObserver' in window && !reduce) {
    const near = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      near.disconnect();
      const s = document.createElement('script');
      s.src = document.querySelector('script[src*="/site.js"]').src.replace('/site.js', '/boat.js');   // same folder and ?v= stamp, also on the preview's sub-path
      document.body.append(s);
    }, { rootMargin: '600px 0px' });
    near.observe(foot);
  }

  onScroll();
})();
