# Una Breeze: restaurant landing page demo

A static, single-page restaurant site (HTML + CSS + vanilla JS, no build step). It is a sales demo for a fictional riverside restaurant in Bihać. Everything you change per client lives in **`content.js`**.

```
index.html     page skeleton (rarely edited)
styles.css     design; theme defaults as CSS custom properties
main.js        rendering, language switch, tabs, lightbox, reservation form
content.js     ALL content: name, colours, contact, hours, menu, photos, reviews, translations
assets/        favicon (put the client's own photos here if not using a CDN)
tools/smoke.js optional dev check: screenshots at 390px and 1440px, tests the interactions
```

To preview, open `index.html` directly in a browser, or run any static server, for example `npx serve .`.

## Rebranding for a new client

All of this is in `content.js`:

| What | Where |
| --- | --- |
| Restaurant name | `name` (the last word is shown in italics in the hero), `owner` (family name in the story) |
| Colours | `colors` (forest, emerald, water, sand, stone, paper, ink, muted) |
| Phone, WhatsApp, Viber, e-mail | `contact`. `whatsapp` is digits only with the country code (`38761123456`); `viber` starts with `+` |
| Address, map pin | `address`, `geo` (lat/lng; right-click the place in Google Maps to copy them) |
| Opening hours | `hours`. Add a row per group of days, e.g. `{ days: ['Sa','Su'], opens: '09:00', closes: '00:00' }` |
| Menu | `menu`: categories with `items` (`price` in KM, optional `tag: 'signature'` or `'veg'`) |
| Photos | `images.hero`, `images.story`, `highlights[].image`, `menu[].image`, `gallery` |
| Reviews and rating | `reviews`, `rating`. **The demo reviews are placeholders: replace them with real ones before going live.** |
| Every other text (BS / EN / DE) | `i18n` |
| Your credit in the footer | `credit` |

Keep the structure of the existing entries. Only these fields are optional: a dish's `tag` and `price`, an image's `variants`, and the `desc` text. Category `id`s must be simple slugs like `grill`. Closed days are allowed: leave them out of every `hours` row. A closing time after midnight (`'02:00'`) works too.

### Photos

Each photo is `{ src, w, h, alt: { bs, en, de } }`.

- **Client's own photos:** export them as JPG or WebP at about 1600–2000px on the long side, put them in `assets/img/`, and use `src: 'assets/img/terrace.jpg'`. Set `w`/`h` to the real pixel size (this prevents layout shift). For the hero, also add a smaller copy for phones: `variants: { 960: 'assets/img/hero-960.webp' }`.
- **Unsplash / Pexels URLs:** use the bare URL without `?…`. The site adds responsive sizes and AVIF/WebP automatically.
- Write a real `alt` text for each photo, in all three languages.

### Fonts

Headings use Instrument Serif and body text uses Manrope. Both are open-source Google Fonts, self-hosted in `assets/fonts/` for speed and privacy (Latin plus Latin Extended, so č ć š ž đ and ä ö ü ß are covered). To change a font, download its `.woff2` files (for example from google-webfonts-helper), replace the `@font-face` rules at the top of `styles.css`, update `--serif` / `--sans`, and update the two `preload` links in `index.html`.

### Link previews (one manual step)

WhatsApp, Viber and Facebook previews do not run JavaScript. So the `<title>`, `description` and `og:*` tags at the top of `index.html` must be edited by hand for each client. Everything else, including the schema.org JSON-LD, is generated from `content.js`.

The hero text (name, tagline, buttons) is also written directly into `index.html`, so the first screen paints before any JavaScript runs (good for speed scores). `content.js` overwrites it straight away, so the page is correct even if you skip this. Updating it avoids a brief flash of the old name.

## Privacy

The site sets no cookies and has no trackers. Google Maps loads only when the visitor taps "Show map", and the language choice is stored in `localStorage`. No cookie banner is needed.

## Deploying

The site is plain static files. Upload the folder anywhere:

- **Hetzner / any VPS with nginx:** copy the files to `/var/www/<site>` and point a `server { root /var/www/<site>; }` block at it. Add HTTPS with `certbot --nginx`.
- **Shared hosting (cPanel / FTP):** upload everything into `public_html/`.
- **Netlify / Cloudflare Pages / GitHub Pages:** connect the repository. Leave the build command empty and set the publish directory to `/`.

`tools/`, `README.md` and `screenshots/` are not needed on the server.

## Checks

```
node tools/smoke.js
```

This needs Playwright. It serves the site, takes screenshots at 390px and 1440px into `screenshots/`, and checks for overflow, broken images, the tabs, the lightbox, the language switch and the WhatsApp message.
