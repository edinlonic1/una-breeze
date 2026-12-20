(() => {
  const S = window.SITE;
  const root = document.documentElement;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const slots = (name) => $$(`[data-slot="${name}"]`);
  // Skipping unchanged HTML keeps the server-rendered hero nodes intact (a rewrite would restart LCP).
  const setHTML = (el, html) => { if (el.innerHTML !== html) el.innerHTML = html; };
  const fillSlot = (name, html) => slots(name).forEach((el) => setHTML(el, html));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const SECTIONS = ['story', 'experience', 'menu', 'gallery', 'reviews', 'location'];
  const STORAGE_KEY = 'lang';
  const waNumber = String(S.contact.whatsapp).replace(/\D/g, '');

  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: choice lasts for this visit only */ } },
  };
  let lang = S.i18n[store.get(STORAGE_KEY)] ? store.get(STORAGE_KEY) : S.defaultLanguage;
  let currentSection = '';
  let activeTab = S.menu[0].id;
  let firstRender = true;

  const L = (v) => (v && typeof v === 'object' ? v[lang] ?? v[S.defaultLanguage] ?? '' : v ?? '');
  const fill = (str, vars = {}) => str.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? { name: S.name, owner: S.owner, city: S.address.city }[k] ?? m);
  const t = (key, vars) => fill(S.i18n[lang][key] ?? S.i18n[S.defaultLanguage][key] ?? key, vars);
  const locale = () => S.locales[lang];
  const price = (n) => `${new Intl.NumberFormat(locale(), { minimumFractionDigits: n % 1 ? 2 : 0 }).format(n)} KM`;

  /* Images: CDN URLs get responsive variants; local files use their optional `variants` ({ width: path }). */
  const imgUrl = (src, w) => {
    if (src.includes('images.pexels.com')) return `${src}?auto=compress&cs=tinysrgb&w=${w}`;
    if (src.includes('images.unsplash.com')) return `${src}?auto=format&fit=crop&q=70&w=${w}`;
    return src;
  };
  const img = (image, { sizes = '100vw', eager = false, widths = [480, 800, 1200, 1800] } = {}) => {
    const cdn = imgUrl(image.src, 1) !== image.src;
    const candidates = cdn
      ? widths.map((w) => `${imgUrl(image.src, w)} ${w}w`)
      : image.variants && [...Object.entries(image.variants).map(([w, src]) => `${src} ${w}w`), `${image.src} ${image.w}w`];
    const srcset = candidates ? ` srcset="${esc(candidates.join(', '))}" sizes="${sizes}"` : '';
    return `<img src="${esc(imgUrl(image.src, 1200))}"${srcset} width="${image.w}" height="${image.h}" alt="${esc(L(image.alt))}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  };

  /* Opening hours */
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const ruleFor = (day) => S.hours.find((r) => r.days.includes(day));
  const nowInVenue = () => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: S.timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map((p) => [p.type, p.value]));
    return { day: parts.weekday.slice(0, 2), min: Number(parts.hour) * 60 + Number(parts.minute) };
  };
  const wraps = (rule) => toMin(rule.closes) <= toMin(rule.opens);
  const openUntil = (day, min) => {
    const prev = ruleFor(DAYS[(DAYS.indexOf(day) + 6) % 7]);
    if (prev && wraps(prev) && min < toMin(prev.closes)) return prev.closes;
    const rule = ruleFor(day);
    if (rule && min >= toMin(rule.opens) && (wraps(rule) || min < toMin(rule.closes))) return rule.closes;
    return null;
  };
  const nextOpening = (day) => {
    for (let i = 0; i < 7; i++) {
      const rule = ruleFor(DAYS[(DAYS.indexOf(day) + i) % 7]);
      if (rule) return rule.opens;
    }
    return '';
  };
  const dayName = (d, style = 'long') => new Date(2024, 0, 1 + DAYS.indexOf(d)).toLocaleDateString(locale(), { weekday: style });
  const daysLabel = (days) => {
    if (days.length === 7) return t('days.all');
    const idx = days.map((d) => DAYS.indexOf(d));
    const consecutive = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
    return consecutive && days.length > 2 ? `${dayName(days[0])}–${dayName(days.at(-1))}` : days.map((d) => dayName(d)).join(', ');
  };

  /* Renderers */
  const langButtons = () => Object.entries(S.languages)
    .map(([code, label]) => `<button type="button" lang="${code}" data-lang="${code}" aria-pressed="${code === lang}">${label}</button>`).join('');

  const navLinks = () => SECTIONS.map((id) => `<li><a href="#${id}">${t(`nav.${id}`)}</a></li>`).join('');

  const heroTitle = () => {
    const words = S.name.split(' ');
    return words.length > 1 ? `${esc(words.slice(0, -1).join(' '))} <em>${esc(words.at(-1))}</em>` : esc(S.name);
  };

  const status = () => {
    const now = nowInVenue();
    const rule = ruleFor(now.day);
    const closes = openUntil(now.day, now.min);
    const open = closes !== null;
    const time = open ? closes : rule && now.min < toMin(rule.opens) ? rule.opens : nextOpening(DAYS[(DAYS.indexOf(now.day) + 1) % 7]);
    return `<span class="status__dot${open ? ' is-open' : ''}" aria-hidden="true"></span>${t(open ? 'status.open' : 'status.closed', { time })}`;
  };

  const storyImages = () => S.images.story.map((im, i) => `<figure class="story__img story__img--${i ? 'b' : 'a'} reveal-img">${img(im, { sizes: i ? '(min-width: 900px) 24vw, 46vw' : '(min-width: 900px) 36vw, 70vw' })}</figure>`).join('');

  const stats = () => S.stats.map((s) => `<div><dt>${esc(L(s.label))}</dt><dd>${esc(s.value)}</dd></div>`).join('');

  const highlights = () => S.highlights.map((h, i) => `
    <li class="card reveal" style="--d:${(i % 2) * 0.12}s">
      ${img(h.image, { sizes: '(min-width: 900px) 58vw, 82vw' })}
      <div class="card__body">
        <span class="card__num">${String(i + 1).padStart(2, '0')}</span>
        <h3>${esc(L(h.title))}</h3>
        <p>${esc(L(h.text))}</p>
      </div>
    </li>`).join('');

  const menuTabs = () => S.menu.map((c) => `<button class="tab" type="button" role="tab" id="tab-${c.id}" aria-controls="panel-${c.id}" aria-selected="${c.id === activeTab}" tabindex="${c.id === activeTab ? 0 : -1}">${esc(L(c.label))}</button>`).join('');

  const menuPanels = () => S.menu.map((c) => `
    <div class="panel" role="tabpanel" id="panel-${c.id}" aria-labelledby="tab-${c.id}" tabindex="0"${c.id === activeTab ? '' : ' hidden'}>
      <ul class="dishes">${c.items.map((d) => `
        <li class="dish">
          <div class="dish__head">
            <h3 class="dish__name">${esc(L(d.name))}</h3>
            <span class="dish__line" aria-hidden="true"></span>
            ${d.price == null ? '' : `<span class="dish__price">${price(d.price)}</span>`}
          </div>
          <p class="dish__desc">${esc(L(d.desc))}${d.tag ? ` <span class="dish__tag">${t(`tag.${d.tag}`)}</span>` : ''}</p>
        </li>`).join('')}
      </ul>
    </div>`).join('');

  const menuVisual = () => S.menu.map((c) => `<figure class="${c.id === activeTab ? 'is-active' : ''}" data-cat="${c.id}">${img(c.image, { sizes: '38vw', widths: [600, 900, 1200] })}</figure>`).join('');

  const gallery = () => S.gallery.map((g, i) => `
    <li class="reveal" style="--d:${(i % 3) * 0.08}s">
      <button class="masonry__item" type="button" data-index="${i}" aria-label="${esc(t('gallery.open'))}: ${esc(L(g.alt))}">${img(g, { sizes: '(min-width: 1200px) 25vw, (min-width: 768px) 33vw, 50vw', widths: [400, 600, 900] })}</button>
    </li>`).join('');

  const stars = (n, cls = '') => `<span class="stars ${cls}" aria-hidden="true">${'<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>'.repeat(Math.round(n))}</span>`;

  const rating = () => {
    const r = S.rating;
    const score = new Intl.NumberFormat(locale(), { minimumFractionDigits: 1 }).format(r.score);
    return `<p class="score__value">${score}</p>${stars(r.score)}<p class="sr-only">${t('reviews.stars', { score })}</p><p class="score__text">${t('reviews.summary', { count: r.count, source: esc(r.source) })}</p>`;
  };

  const reviews = () => S.reviews.map((r, i) => `
    <li class="review reveal" style="--d:${(i % 2) * 0.12}s">
      <figure>
        ${stars(r.rating, 'stars--sm')}<span class="sr-only">${t('reviews.stars', { score: r.rating })}</span>
        <blockquote><p>${esc(L(r.text))}</p></blockquote>
        <figcaption><strong>${esc(r.name)}</strong><span>${esc(L(r.from))}</span></figcaption>
      </figure>
    </li>`).join('');

  const hours = () => {
    const today = nowInVenue().day;
    return S.hours.map((r) => `<li${r.days.includes(today) ? ' class="is-today"' : ''}><span>${daysLabel(r.days)}</span><span>${r.opens}–${r.closes}</span></li>`).join('');
  };

  const address = () => `${esc(S.address.street)}<br>${esc(S.address.postalCode)} ${esc(S.address.city)}<br>${esc(L(S.address.country))}`;

  const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const timeSlots = () => {
    const select = $('#f-time');
    const date = $('#f-date').value;
    const day = date ? DAYS[(new Date(`${date}T12:00`).getDay() + 6) % 7] : nowInVenue().day;
    const rule = ruleFor(day);
    const prev = select.value;
    const earliest = date === localToday() ? nowInVenue().min + 30 : 0;
    let html = '';
    if (rule) {
      let close = toMin(rule.closes);
      if (close <= toMin(rule.opens)) close += 24 * 60;
      for (let m = toMin(rule.opens); m <= close - 60; m += 30) {
        if (m < earliest) continue;
        const v = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        html += `<option${v === (prev || '19:00') ? ' selected' : ''}>${v}</option>`;
      }
    }
    select.innerHTML = html || `<option value="" disabled selected>${esc(t('form.closed'))}</option>`;
  };

  const jsonLd = () => {
    const days = { Mo: 'Monday', Tu: 'Tuesday', We: 'Wednesday', Th: 'Thursday', Fr: 'Friday', Sa: 'Saturday', Su: 'Sunday' };
    const data = {
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: S.name,
      url: S.url,
      image: [S.images.hero, ...S.highlights.map((h) => h.image)].map((im) => new URL(imgUrl(im.src, 1200), document.baseURI).href),
      description: t('meta.description'),
      telephone: S.contact.phone,
      email: S.contact.email,
      priceRange: S.priceRange,
      servesCuisine: S.cuisine,
      acceptsReservations: true,
      hasMenu: `${S.url.replace(/\/$/, '')}/#menu`,
      address: { '@type': 'PostalAddress', streetAddress: S.address.street, addressLocality: S.address.city, postalCode: S.address.postalCode, addressCountry: S.address.countryCode },
      geo: { '@type': 'GeoCoordinates', latitude: S.geo.lat, longitude: S.geo.lng },
      openingHoursSpecification: S.hours.map((r) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: r.days.map((d) => days[d]), opens: r.opens, closes: r.closes })),
      sameAs: S.social.map((s) => s.url),
    };
    let el = $('script[type="application/ld+json"]');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; document.head.append(el); }
    el.textContent = JSON.stringify(data);
  };

  const mapSrc = () => `https://maps.google.com/maps?q=${S.geo.lat},${S.geo.lng}&z=15&hl=${lang}&output=embed`;

  /* Static wiring that does not depend on language */
  const renderOnce = () => {
    for (const [k, v] of Object.entries(S.colors)) root.style.setProperty(`--${k}`, v);
    fillSlot('name', esc(S.name));
    const tel = `tel:${S.contact.phone.replace(/[^+\d]/g, '')}`;
    slots('tel').forEach((a) => { a.href = tel; });
    slots('tel-text').forEach((a) => { a.href = tel; a.textContent = S.contact.phone; });
    slots('email').forEach((a) => { a.href = `mailto:${S.contact.email}`; a.textContent = S.contact.email; });
    slots('whatsapp').forEach((a) => { a.href = `https://wa.me/${waNumber}`; });
    slots('viber').forEach((a) => { a.href = `viber://chat?number=${encodeURIComponent(S.contact.viber)}`; });
    slots('directions').forEach((a) => { a.href = `https://www.google.com/maps/dir/?api=1&destination=${S.geo.lat},${S.geo.lng}`; });
    slots('credit').forEach((a) => { a.href = S.credit.url; a.textContent = S.credit.name; });
    fillSlot('hero-title', heroTitle());
    const date = $('#f-date');
    date.min = date.value = localToday();
    timeSlots();
    if (!$('#f-time').options.length) date.value = new Date(Date.now() + 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    $('#f-guests').innerHTML = Array.from({ length: 12 }, (_, i) => `<option${i === 1 ? ' selected' : ''}>${i + 1}</option>`).join('') + '<option>12+</option>';
  };

  const render = () => {
    root.lang = lang;
    document.title = t('meta.title');
    $('meta[name="description"]').content = t('meta.description');

    const htmlVars = { name: esc(S.name), owner: esc(S.owner), city: esc(S.address.city) };
    $$('[data-i18n]').forEach((el) => { setHTML(el, t(el.dataset.i18n, htmlVars)); });
    $$('[data-i18n-attr]').forEach((el) => el.dataset.i18nAttr.split(',').forEach((pair) => {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }));

    fillSlot('hero-image', img(S.images.hero, { eager: true, widths: [640, 960, 1280, 1920, 2560] }));
    fillSlot('map-image', img(S.images.map, { sizes: '(min-width: 1024px) 60vw, 100vw' }));
    fillSlot('lang', langButtons());
    fillSlot('nav-links', navLinks());
    markNav();
    fillSlot('status', status());
    fillSlot('story-images', storyImages());
    fillSlot('stats', stats());
    fillSlot('highlights', highlights());
    fillSlot('menu-tabs', menuTabs());
    fillSlot('menu-panels', menuPanels());
    fillSlot('menu-visual', menuVisual());
    fillSlot('gallery', gallery());
    fillSlot('gallery-count', t('gallery.count', { count: S.gallery.length }));
    fillSlot('rating', rating());
    fillSlot('reviews', reviews());
    fillSlot('hours', hours());
    fillSlot('address', address());
    fillSlot('parking', esc(L(S.parking)));
    fillSlot('social', S.social.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}<span class="sr-only"> ${t('newTab')}</span></a></li>`).join(''));
    fillSlot('copyright', `© ${new Date().getFullYear()} ${esc(S.name)}. ${t('footer.rights')}`);

    $$('.map iframe').forEach((f) => { if (f.src !== mapSrc()) f.src = mapSrc(); f.title = t('location.map'); });

    $('#f-date').lang = locale();
    timeSlots();
    jsonLd();
    observeReveals(!firstRender);
    firstRender = false;
  };

  /* Scroll reveal */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealer = 'IntersectionObserver' in window && !reduceMotion
    ? new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); revealer.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
    : null;
  function observeReveals(instant) {
    $$('.reveal:not(.is-in), .reveal-img:not(.is-in)').forEach((el) => {
      if (revealer && !instant) revealer.observe(el);
      else el.classList.add('is-in');
    });
  }

  /* Navigation: solid on scroll, active section, mobile action bar */
  const nav = $('#nav');
  const bar = $('#actionbar');
  const hero = $('.hero');
  let ticking = false;
  const onScroll = () => {
    nav.classList.toggle('is-solid', scrollY > 40);
    bar.classList.toggle('is-visible', scrollY > hero.offsetHeight * 0.6);
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    currentSection = e.target.id;
    markNav();
  }), { rootMargin: '-45% 0px -50% 0px' });

  function markNav() {
    $$('.nav__links a').forEach((a) => (a.hash === `#${currentSection}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  }

  /* Mobile drawer */
  const drawer = $('#drawer');
  const burger = $('.burger');
  burger.addEventListener('click', () => { drawer.showModal(); burger.setAttribute('aria-expanded', 'true'); });
  drawer.addEventListener('close', () => burger.setAttribute('aria-expanded', 'false'));
  drawer.addEventListener('click', (e) => {
    if (e.target.closest('a, .drawer__close')) drawer.close();
  });

  /* Language switch */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lang]');
    if (!btn || btn.dataset.lang === lang) return;
    const group = slots('lang').indexOf(btn.parentElement);
    lang = btn.dataset.lang;
    store.set(STORAGE_KEY, lang);
    render();
    $(`[data-lang="${lang}"]`, slots('lang')[group]).focus();
  });

  /* Menu tabs (WAI-ARIA tabs pattern, automatic activation) */
  const selectTab = (id, focus) => {
    activeTab = id;
    $$('.tab').forEach((tab) => {
      const on = tab.id === `tab-${id}`;
      tab.setAttribute('aria-selected', on);
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
      if (on) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    $$('.panel').forEach((p) => { p.hidden = p.id !== `panel-${id}`; });
    $$('.menu__visual figure').forEach((f) => f.classList.toggle('is-active', f.dataset.cat === id));
  };
  const tabs = $('[data-slot="menu-tabs"]');
  tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (tab) selectTab(tab.id.slice(4));
  });
  tabs.addEventListener('keydown', (e) => {
    const ids = S.menu.map((c) => c.id);
    const i = ids.indexOf(activeTab);
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectTab(ids[(next + ids.length) % ids.length], true);
  });

  /* Lightbox */
  const box = $('#lightbox');
  const boxImg = $('img', box);
  let current = 0;
  const show = (i) => {
    current = (i + S.gallery.length) % S.gallery.length;
    const g = S.gallery[current];
    boxImg.src = imgUrl(g.src, 1800);
    boxImg.alt = L(g.alt);
    boxImg.width = g.w;
    boxImg.height = g.h;
    $('figcaption', box).textContent = L(g.alt);
    $('.lightbox__count', box).textContent = `${current + 1} / ${S.gallery.length}`;
    new Image().src = imgUrl(S.gallery[(current + 1) % S.gallery.length].src, 1800);
  };
  $('[data-slot="gallery"]').addEventListener('click', (e) => {
    const item = e.target.closest('[data-index]');
    if (!item) return;
    show(Number(item.dataset.index));
    box.showModal();
  });
  box.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'close' || e.target === box || e.target.classList.contains('lightbox__figure')) box.close();
    if (action === 'prev') show(current - 1);
    if (action === 'next') show(current + 1);
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(current - 1);
    if (e.key === 'ArrowRight') show(current + 1);
  });
  let touchX = null;
  box.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
  });

  /* Google Maps loads only on request: no third-party cookies until the visitor asks for the map */
  $('.map__load').addEventListener('click', (e) => {
    const map = e.currentTarget.parentElement;
    map.innerHTML = `<iframe src="${mapSrc()}" title="${esc(t('location.map'))}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
    map.firstElementChild.focus();
  });

  /* Reservation → WhatsApp */
  const form = $('#reserve-form');
  $('#f-date').addEventListener('change', timeSlots);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const date = new Date(`${f.date}T12:00`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    let msg = t('form.message', { guest: f.name.trim(), phone: f.phone.trim(), date, time: f.time, guests: f.guests });
    if (f.note.trim()) msg += `\n${t('form.messageNote', { note: f.note.trim() })}`;
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  renderOnce();
  render();
  onScroll();
  SECTIONS.forEach((id) => spy.observe(document.getElementById(id)));
  setInterval(() => { fillSlot('status', status()); fillSlot('hours', hours()); }, 60000);
})();
