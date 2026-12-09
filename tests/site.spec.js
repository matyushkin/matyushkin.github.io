import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';

// Every page is static and written in one language: English at the root,
// every other language under /<code>/. Scripts are only needed for the theme
// and the language offer, so most checks read the page as a crawler would.

// The analytics counter is not part of the page under test: it slows every
// load several times over and would count test runs as visits.
test.beforeEach(async ({ page }) => {
  await page.route(/mc\.yandex\.ru/, route => route.abort());
});

const SECTIONS = ['', 'science/', 'technology/', 'art/', 'cv/', 'donate/'];
const WORKS = ['art/music/the-jungle-route/', 'art/books/aya-2018/', 'art/behance/126903249/'];

async function i18nOf(request) {
  return (await request.get('/source/i18n.json')).json();
}

function at(i18n, code, path = '') {
  return '/' + (code === i18n.default ? '' : code + '/') + path;
}

// ─── Content is in the HTML itself ──────────────────────────────────────────

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the science page lists its publications', async ({ page }) => {
    await page.goto('/science/');
    await expect(page.locator('h1')).toHaveText('Science');
    expect(await page.locator('#publications .achievement').count()).toBeGreaterThan(10);
  });

  test('the Russian technology page lists 100+ articles', async ({ page }) => {
    await page.goto('/ru/technology/');
    await expect(page.locator('h1')).toHaveText('Технологии');
    expect(await page.locator('#articles li').count()).toBeGreaterThan(100);
  });

  test('the art page lists releases, books and publications', async ({ page }) => {
    await page.goto('/art/');
    await expect(page.locator('#releases .release').first()).toBeVisible();
    await expect(page.locator('#books .work').first()).toBeVisible();
    await expect(page.locator('#publications > *').first()).toBeVisible();
  });

  test('the language menu opens and links every version', async ({ page, request }) => {
    const i18n = await i18nOf(request);
    await page.goto('/science/');
    await page.click('.lang-menu summary');
    await expect(page.locator('.lang-menu a[data-lang]')).toHaveCount(i18n.languages.length);
    await page.click('.lang-menu a[data-lang="ru"]');
    await expect(page).toHaveURL(/\/ru\/science\/$/);
    await expect(page.locator('h1')).toHaveText('Наука');
  });
});

// ─── Home ────────────────────────────────────────────────────────────────────

test.describe('home', () => {
  test('English at the root, Russian under /ru/', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main p').first()).toContainText('Leo Matyushkin');
    await expect(page.locator('#nav-science')).toHaveText('Science');
    await page.goto('/ru/');
    await expect(page.locator('main p').first()).toContainText('Лёва Матюшкин');
    await expect(page.locator('#nav-art')).toHaveText('Искусство');
  });

  test('nav links stay in the page language', async ({ page }) => {
    await page.goto('/ru/');
    await expect(page.locator('#nav-art')).toHaveAttribute('href', '/ru/art/');
    await expect(page.locator('#nav-science')).toHaveAttribute('href', '/ru/science/');
    await expect(page.locator('#nav-technology')).toHaveAttribute('href', '/ru/technology/');
  });

  test('the home page introduces all three sections', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.home-sections li')).toHaveCount(3);
  });
});

// ─── Science ─────────────────────────────────────────────────────────────────

test.describe('science', () => {
  test('RU: profiles include Гугл Академия and eLIBRARY', async ({ page }) => {
    await page.goto('/ru/science/');
    const profiles = page.locator('#profiles');
    await expect(profiles).toContainText('Гугл Академия');
    await expect(profiles).toContainText('eLIBRARY');
    await expect(profiles).toContainText('Стэпик');
    await expect(page.locator('#publications')).toContainText('Гугл Академия');
  });

  test('EN: profiles show Google Scholar, no eLIBRARY', async ({ page }) => {
    await page.goto('/science/');
    const profiles = page.locator('#profiles');
    await expect(profiles).toContainText('Google Scholar');
    await expect(profiles).toContainText('Stepik');
    await expect(profiles).not.toContainText('eLIBRARY');
  });
});

// ─── Art ─────────────────────────────────────────────────────────────────────

test.describe('art', () => {
  test('RU: profiles in Russian', async ({ page }) => {
    await page.goto('/ru/art/');
    await expect(page.locator('#profiles-music')).toContainText('Саундклауд');
    const visual = page.locator('#profiles-visual');
    await expect(visual).toContainText('Телеграм (LMPIX)');
    await expect(visual).toContainText('Дриббл');
    await expect(visual).toContainText('Девиантарт');
  });

  test('EN: profiles in English', async ({ page }) => {
    await page.goto('/art/');
    await expect(page.locator('#profiles-music')).toContainText('SoundCloud');
    await expect(page.locator('#profiles-visual')).toContainText('Telegram (LMPIX)');
  });

  test('books show самиздат in RU', async ({ page }) => {
    await page.goto('/ru/art/');
    await expect(page.locator('#aya-2018')).toContainText('самиздат');
    await expect(page.locator('#o-prostranstve-i-vremeni-2015')).toContainText('самиздат');
  });

  test('EN titles include translation in brackets', async ({ page }) => {
    await page.goto('/art/');
    await expect(page.locator('#publications')).toContainText('[Other Clay]');
  });

  test('RU bio mentions Журнал (formerly На коленке)', async ({ page }) => {
    await page.goto('/ru/art/');
    await expect(page.locator('main > p').first()).toContainText('«Журнале» (бывший «Журнал на коленке»)');
  });

  test('Behance titles read in the page language, once each', async ({ page }) => {
    await page.goto('/ru/art/');
    await expect(page.locator('#behance')).toContainText('Кометы');
    await expect(page.locator('#behance')).not.toContainText('Comets');
    await expect(page.locator('#behance img[alt]:not([alt=""])')).toHaveCount(0);
    await page.goto('/art/');
    await expect(page.locator('#behance')).toContainText('Comets');
  });

  test('a Behance project opens the site’s own copy, with every picture kept here', async ({ page }) => {
    await page.goto('/ru/art/');
    await page.locator('#behance-126903249').click();
    await expect(page).toHaveURL(/\/ru\/art\/behance\/126903249\/$/);
    await expect(page.locator('h1')).toHaveText('Святой Пётр и петух');
    await expect(page.locator('.project')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.project h2').first()).toHaveText('The Subject');
    const sources = await page.$$eval('.project img', imgs => imgs.map(i => i.getAttribute('src')));
    expect(sources.length).toBeGreaterThan(10);
    expect(sources.every(s => s.startsWith('/art/behance/126903249/'))).toBe(true);
    await expect(page.locator('main a[href="https://www.behance.net/gallery/126903249/Saint-Peter-and-the-Rooster"]')).toHaveCount(1);
  });

  test('a video asks nothing of YouTube until the reader clicks it, then plays in place', async ({ page }) => {
    const youtube = [];
    page.on('request', r => { if (/^https?:\/\/[^/]*(youtube|ytimg|googlevideo)/.test(r.url())) youtube.push(r.url()); });
    await page.route(/youtube-nocookie\.com/, route => route.abort());
    await page.goto('/art/behance/126903249/');
    const frame = page.locator('.project-video a.video');
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.locator('img')).toHaveJSProperty('complete', true);
    expect(youtube).toEqual([]);
    await frame.click();
    const player = page.locator('.project-video iframe.video');
    await expect(player).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/Zry9dpM1_n4?autoplay=1');
    await expect(player).toHaveAttribute('title', /Erbarme dich/);
  });

  test('releases are described for search engines', async ({ page }) => {
    await page.goto('/art/');
    const blocks = await page.$$eval('script[type="application/ld+json"]', ss => ss.map(s => JSON.parse(s.textContent)));
    expect(blocks.filter(b => b['@type'] === 'MusicAlbum').length).toBeGreaterThan(0);
  });
});

// ─── Technology ──────────────────────────────────────────────────────────────

test.describe('technology', () => {
  test('EN: shows only English articles', async ({ page }) => {
    await page.goto('/technology/');
    expect(await page.locator('#articles li').count()).toBeGreaterThan(30);
    await expect(page.locator('#articles')).not.toContainText('Python');
  });

  test('RU: bio in Russian', async ({ page }) => {
    await page.goto('/ru/technology/');
    const bio = page.locator('main > p').first();
    await expect(bio).toContainText('Инженер');
    await expect(bio).not.toContainText('Engineer');
  });
});

// ─── Each language: tag, direction, words and dates ─────────────────────────

test.describe('languages', () => {
  test('Hebrew reads right to left with a Hebrew date', async ({ page }) => {
    await page.goto('/he/art/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toHaveText('אמנות');
    await expect(page.locator('main > p').first()).toContainText('אני כותב שירה');
    await page.goto('/he/art/music/the-jungle-route/');
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('main .achievement-meta')).toContainText('ביולי');
    await expect(page.locator('.item-links')).toContainText('האזנה');
  });

  test('French pages read in French with French dates', async ({ page }) => {
    await page.goto('/fr/art/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('main > p').first()).toContainText('J’écris de la poésie');
    await page.goto('/fr/art/music/the-jungle-route/');
    await expect(page.locator('main .achievement-meta')).toContainText('juillet');
    await expect(page.locator('.item-links')).toContainText('Écouter');
  });

  test('Chinese pages carry the zh-Hans tag, wide colons and Chinese dates', async ({ page }) => {
    await page.goto('/zh/art/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
    await expect(page.locator('.release-links').first()).toContainText('收听：');
    await page.goto('/zh/art/music/the-jungle-route/');
    await expect(page.locator('main .achievement-meta')).toContainText('2026年7月31日');
  });

  test('Japanese pages carry the ja tag', async ({ page }) => {
    await page.goto('/ja/science/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.locator('main > p').first()).toContainText(/論文\d+本/);
    await page.goto('/ja/art/books/aya-2018/');
    await expect(page.locator('.item-links')).toContainText('読む：');
  });

  test('Spanish dates and Brazilian Portuguese tag', async ({ page }) => {
    await page.goto('/es/art/music/the-jungle-route/');
    await expect(page.locator('main .achievement-meta')).toContainText('31 de julio de 2026');
    await page.goto('/pt/science/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.locator('main > p').first()).toContainText('pesquisa');
  });

  test('German, Korean and Italian dates', async ({ page }) => {
    await page.goto('/de/art/music/the-jungle-route/');
    await expect(page.locator('main .achievement-meta')).toContainText('31. Juli 2026');
    await page.goto('/ko/art/music/the-jungle-route/');
    await expect(page.locator('main .achievement-meta')).toContainText('2026년 7월 31일');
    expect(await page.evaluate(() => getComputedStyle(document.body).wordBreak)).toBe('keep-all');
    await page.goto('/it/art/music/the-jungle-route/');
    await expect(page.locator('main .achievement-meta')).toContainText('31 luglio 2026');
  });

  test('Arabic reads right to left with Western digits', async ({ page }) => {
    await page.goto('/ar/art/music/the-jungle-route/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('main .achievement-meta')).toContainText('31 يوليو 2026');
  });

  test('on a right-to-left page each link keeps its own direction', async ({ page }) => {
    for (const lang of ['ar', 'he']) {
      await page.goto(`/${lang}/science/`);
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.achievement a')).unicodeBidi)).toBe('plaintext');
    }
  });
});

// ─── Greek, Armenian and Georgian ────────────────────────────────────────────

test.describe('Greek, Armenian and Georgian', () => {
  for (const [code, music, date] of [
    ['el', 'Μουσική', '31 Ιουλίου 2026'],
    ['hy', 'Երաժշտություն', '31 հուլիսի 2026 թ.'],
    ['ka', 'მუსიკა', '2026 წლის 31 ივლისი'],
  ]) {
    test(`${code} reads in its own language with its own dates`, async ({ page }) => {
      await page.goto(`/${code}/art/`);
      await expect(page.locator('html')).toHaveAttribute('lang', code);
      await expect(page.locator('main h2').first()).toHaveText(music);
      await page.goto(`/${code}/art/music/the-jungle-route/`);
      await expect(page.locator('main .achievement-meta')).toContainText(date);
    });
  }

  test('Armenian and Georgian letters come from their own fonts', async ({ page }) => {
    for (const [code, family] of [['hy', 'Noto Sans Armenian'], ['ka', 'Noto Sans Georgian']]) {
      await page.goto(`/${code}/`);
      await page.evaluate(() => document.fonts.ready);
      const loaded = await page.evaluate(
        (f) => [...document.fonts].some((face) => face.family.replace(/"/g, '') === f && face.status === 'loaded'),
        family,
      );
      expect(loaded, family).toBe(true);
    }
  });
});

// ─── Search engines: one address per language, all linked ───────────────────

test.describe('indexing', () => {
  test('every version is canonical to itself and names every other', async ({ page, request }) => {
    const i18n = await i18nOf(request);
    test.setTimeout(i18n.languages.length * (SECTIONS.length + WORKS.length) * 1500 + 10000);
    for (const { code, tag } of i18n.languages) {
      for (const path of [...SECTIONS, ...WORKS]) {
        const url = at(i18n, code, path);
        const res = await page.goto(url);
        expect(res.status(), url).toBe(200);
        await expect(page.locator('html'), url).toHaveAttribute('lang', tag || code);
        await expect(page.locator('link[rel="canonical"]'), url).toHaveAttribute('href', new RegExp(url.replace(/[/.]/g, '\\$&') + '$'));
        await expect(page.locator('link[rel="alternate"][hreflang]:not([hreflang="x-default"])'), url).toHaveCount(i18n.languages.length);
        const description = await page.locator('meta[name="description"]').getAttribute('content');
        expect(description.length, url).toBeGreaterThan(20);
      }
    }
  });

  test('the sitemap lists every version of every page', async ({ request }) => {
    const i18n = await i18nOf(request);
    const xml = await (await request.get('/sitemap.xml')).text();
    const locs = xml.match(/<loc>/g).length;
    expect(locs % i18n.languages.length).toBe(0);
    expect(locs).toBeGreaterThanOrEqual(i18n.languages.length * (SECTIONS.length + WORKS.length));
    for (const { code } of i18n.languages) expect(xml).toContain('<loc>https://matyushkin.github.io' + at(i18n, code, 'science/') + '</loc>');
  });
});

// ─── Language choice: offered, remembered, never forced on a first visit ────

test.describe('language choice', () => {
  test.use({ locale: 'ru-RU' });

  test('a Russian browser on an English page is offered Russian, not redirected', async ({ page }) => {
    await page.goto('/science/');
    await expect(page).toHaveURL(/\/science\/$/);
    const offer = page.locator('.lang-offer a');
    await expect(offer).toHaveText('Читать эту страницу по-русски');
    await offer.click();
    await expect(page).toHaveURL(/\/ru\/science\/$/);
  });

  test('a language picked once opens the next page in it', async ({ page }) => {
    await page.goto('/science/');
    await page.click('.lang-menu summary');
    await page.click('.lang-menu a[data-lang="de"]');
    await expect(page).toHaveURL(/\/de\/science\/$/);
    await page.goto('/art/');
    await expect(page).toHaveURL(/\/de\/art\/$/);
    await expect(page.locator('.lang-offer')).toHaveCount(0);
  });

  test('closing the offer keeps the page language', async ({ page }) => {
    await page.goto('/art/');
    await page.click('.lang-offer button');
    await expect(page.locator('.lang-offer')).toHaveCount(0);
    await page.goto('/science/');
    await expect(page).toHaveURL(/\/science\/$/);
    await expect(page.locator('.lang-offer')).toHaveCount(0);
  });

  test('an old ?lang= link lands on its language version', async ({ page }) => {
    await page.goto('/science/index.html?lang=ru');
    await expect(page).toHaveURL(/\/ru\/science\/$/);
    await expect(page.locator('h1')).toHaveText('Наука');
  });
});

// ─── QR codes for profile links ──────────────────────────────────────────────

test.describe('QR codes', () => {
  test('visitors see no QR signs; ?qr=1 turns them on for good, ?qr=0 off', async ({ page }) => {
    await page.goto('/art/');
    await expect(page.locator('a.qr').first()).toBeHidden();
    await page.goto('/art/?qr=1');
    await expect(page.locator('a.qr').first()).toBeVisible();
    await page.goto('/science/');
    await expect(page.locator('a.qr').first()).toBeVisible();
    await page.goto('/science/?qr=0');
    await expect(page.locator('a.qr').first()).toBeHidden();
  });

  test('every profile link has a QR sign that opens its code large', async ({ page, request }) => {
    await page.goto('/ru/art/?qr=1');
    const links = page.locator('#profiles-music .shared');
    expect(await links.count()).toBeGreaterThan(2);
    const sign = page.locator('#profiles-music a.qr').first();
    const target = await sign.getAttribute('data-url');
    expect((await request.get(await sign.getAttribute('href'))).status()).toBe(200);
    await sign.click();
    const dialog = page.locator('dialog.qr-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('strong')).toHaveText('Спотифай');
    const go = dialog.locator('p a');
    await expect(go).toHaveAttribute('href', target);
    await expect(go).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('a Telegram code carries the t.me address, which phones open in the app', async ({ page, request }) => {
    await page.goto('/?qr=1');
    const sign = page.locator('a.qr[data-url^="https://t.me/"]').first();
    await expect(sign).toHaveCount(1);
    const svg = await (await request.get(await sign.getAttribute('href'))).text();
    expect(svg).toContain('<svg');
  });
});

// ─── Cache: a page never pairs an old script or style with new markup ───────

test.describe('asset fingerprints', () => {
  test('every page loads site.js and style.css by the hash of their content', async ({ page, request }) => {
    const hash = async path => createHash('sha1').update(await (await request.get(path)).body()).digest('hex').slice(0, 10);
    const js = await hash('/source/site.js');
    const css = await hash('/style.css');
    for (const url of ['/', '/ru/art/', '/science/', '/cv/', '/art/music/the-jungle-route/', '/404.html']) {
      await page.goto(url);
      await expect(page.locator(`script[src="/source/site.js?v=${js}"]`)).toHaveCount(1);
      await expect(page.locator(`link[href="/style.css?v=${css}"]`)).toHaveCount(1);
    }
  });
});

// ─── Theme toggle ─────────────────────────────────────────────────────────────

test.describe('theme toggle', () => {
  test('clicking ◑ switches to dark theme and the choice persists', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('theme', 'light-theme'));
    await page.reload();
    await page.click('.theme-button');
    await expect(page.locator('body')).toHaveClass(/dark-theme/);
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/dark-theme/);
  });
});

// ─── Accessibility (axe-core) ────────────────────────────────────────────────

// Every page the sitemap lists, plus the 404 page, in both themes: a colour
// that reads well on white can fail on the dark background.
const PAGES = [
  ...[...readFileSync('sitemap.xml', 'utf8')
    .matchAll(/<loc>https:\/\/matyushkin\.github\.io([^<]*)<\/loc>/g)].map(m => m[1]),
  '/404.html',
];

test.describe('accessibility (WCAG 2.2 AA)', () => {
  for (const theme of ['light-theme', 'dark-theme']) {
    for (const url of PAGES) {
      test(`no a11y violations: ${url} (${theme})`, async ({ page }) => {
        await page.addInitScript(t => localStorage.setItem('theme', t), theme);
        await page.goto(url);
        await expect(page.locator('body')).toHaveClass(new RegExp(theme));
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }

  // axe cannot tell Russian from English: a Russian title on a page in another
  // language must say so, or a screen reader reads it with the wrong voice.
  for (const url of PAGES.filter(u => !u.startsWith('/ru/'))) {
    test(`Russian text is marked lang="ru": ${url}`, async ({ page }) => {
      await page.goto(url);
      const unmarked = await page.evaluate(() => {
        const out = [];
        const walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const text = walk.currentNode.textContent;
          if (/[А-Яа-яЁё]/.test(text) && !walk.currentNode.parentElement.closest('[lang^="ru"]')) out.push(text.trim());
        }
        return out;
      });
      expect(unmarked, url).toEqual([]);
    });
  }
});

// ─── Typing trainer ──────────────────────────────────────────────────────────

test.describe('typing trainer', () => {
  // Playwright presses only the keys of a US keyboard, so a Hebrew key is the
  // event the browser would send for it.
  async function press(page, ch) {
    await page.evaluate(key => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })), ch);
  }

  // The course arrives after the page: wait for its first line.
  async function openTrainer(page, url = '/typing/') {
    await page.goto(url);
    await expect(page.locator('#typing')).toHaveClass(/ready/);
  }

  // Types the line as it stands, one key at a time.
  async function typeLine(page, text) {
    for (const ch of text) await press(page, ch);
  }

  test('starts with six open letters and a line of words made of them', async ({ page }) => {
    await openTrainer(page);
    await expect(page.locator('.typing-letters li')).toHaveCount(27);
    await expect(page.locator('.typing-letters li.open')).toHaveCount(6);
    const open = (await page.locator('.typing-letters li.open').allTextContents()).join('');
    const text = await page.locator('.typing-line').textContent();
    expect(text.split(' ')).toHaveLength(10);
    for (const ch of text.replaceAll(' ', '')) expect(open, text).toContain(ch);
  });

  test('a right key moves on, a wrong one waits, a Latin one asks for the layout', async ({ page }) => {
    await openTrainer(page);
    const first = await page.locator('.typing-line .next').textContent();
    await press(page, 'ט');  // never open at the start
    await expect(page.locator('.typing-line span').first()).toHaveClass(/wrong/);
    await expect(page.locator('.typing-keyboard')).toBeVisible();
    await press(page, 'a');
    await expect(page.locator('.typing-layout')).toContainText('Hebrew');
    await expect(page.locator('.typing-layout a')).toHaveAttribute('href', '/typing/setup/');
    await press(page, first);
    await expect(page.locator('.typing-layout')).toBeHidden();
    await expect(page.locator('.typing-line span').first()).toHaveClass('done');
  });

  test('a finished line shows speed and accuracy and keeps the progress', async ({ page }) => {
    await openTrainer(page);
    await typeLine(page, await page.locator('.typing-line').textContent());
    await expect(page.locator('.typing-accuracy')).toHaveText('100%');
    await expect(page.locator('.typing-speed')).toContainText('wpm');
    await expect(page.locator('.typing-today')).toContainText('min');
    await expect(page.locator('.typing-total')).toContainText('min');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('typing:he')).time.total)).toBeGreaterThan(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('typing:he')));
    const typed = Object.values(saved.stats).reduce((n, s) => n + s.err.length, 0);
    expect(typed).toBeGreaterThan(0);
  });

  test('a new letter opens when every open letter is ready', async ({ page }) => {
    // Every open letter already fast and clean: the next line opens the seventh.
    await page.addInitScript(() => {
      const stats = {};
      for (const l of ['י', 'א', 'ה', 'ו', 'ל', 'ת']) stats[l] = { ms: Array(20).fill(100), err: Array(20).fill(0) };
      localStorage.setItem('typing:he', JSON.stringify({ open: 6, target: 35, stats, fresh: null, shown: null }));
    });
    await openTrainer(page);
    await typeLine(page, await page.locator('.typing-line').textContent());
    await expect(page.locator('.typing-letters li.open')).toHaveCount(7);
    await expect(page.locator('.typing-letters li.fresh')).toHaveText('ש');
    await expect(page.locator('.typing-status')).toContainText('ש');
    await expect(page.locator('.typing-keyboard')).toBeVisible();
  });

  test('a fast, clean letter typed too few times is not ready and says how many it has', async ({ page }) => {
    // A reader's real state (fr page, target 10 wpm): every letter fast and
    // without errors, but 3–15 keystrokes of the 20 a ready letter needs. The
    // tooltip showed only speed and accuracy, so the rule looked broken.
    await page.addInitScript(() => {
      const stats = {};
      const counts = { 'י': 15, 'א': 4, 'ה': 7, 'ו': 5, 'ל': 4, 'ת': 3 };
      for (const [l, n] of Object.entries(counts)) stats[l] = { ms: Array(n).fill(500), err: Array(n).fill(0) };
      localStorage.setItem('typing:he', JSON.stringify({ open: 6, target: 10, stats, fresh: null, shown: null }));
    });
    await openTrainer(page, '/fr/typing/');
    await expect(page.locator('.typing-letters li.open')).toHaveCount(6);
    await expect(page.locator('.typing-letters li.ready')).toHaveCount(0);
    const titles = await page.locator('.typing-letters li.open').evaluateAll(items => items.map(li => li.title));
    expect(titles.map(t => t.split(' · ').pop())).toEqual(['15/20', '4/20', '7/20', '5/20', '4/20', '3/20']);
    expect(titles[0]).toBe('24 mots/min · 100% · 15/20');
  });

  test('the note on every language names the keystrokes and the errors a ready letter may have', async ({ page, request }) => {
    // The numbers live in typing.js; the note must say the same ones.
    const script = await (await request.get('/source/typing.js')).text();
    const samples = script.match(/var SAMPLES = (\d+);/)[1];
    const errors = String(Math.round(100 * Number(script.match(/var ERRORS = ([\d.]+);/)[1])));
    const i18n = await i18nOf(request);
    for (const { code } of i18n.languages) {
      await page.goto(at(i18n, code, 'typing/'));
      await expect(page.locator('.typing-note'), code).toContainText(samples);
      await expect(page.locator('.typing-note'), code).toContainText(new RegExp(errors + '\\s?%'));
    }
  });

  test('an old letter that slips after its mark does not lock the next letter', async ({ page }) => {
    // A reader's report: with every open letter asked to be ready at one
    // moment, two slips in an old letter's 30 keystrokes locked the course.
    // Progress saved before marks existed: seven letters open, the seventh new.
    await page.addInitScript(() => {
      const stats = {};
      for (const l of ['י', 'א', 'ה', 'ו', 'ל', 'ת', 'ש']) stats[l] = { ms: Array(30).fill(100), err: Array(30).fill(0) };
      stats['א'].err = Array(30).fill(0).fill(1, 20);  // ten fresh slips: far from ready
      localStorage.setItem('typing:he', JSON.stringify({ open: 7, target: 10, stats, fresh: 'ש', shown: 'ש' }));
    });
    await openTrainer(page);
    await expect(page.locator('.typing-letters li.open')).toHaveCount(7);
    await typeLine(page, await page.locator('.typing-line').textContent());
    await expect(page.locator('.typing-letters li.open')).toHaveCount(8);
  });

  test('many errors over all open letters keep the next letter locked', async ({ page }) => {
    await page.addInitScript(() => {
      const stats = {}, marked = {};
      for (const l of ['י', 'א', 'ה', 'ו', 'ל', 'ת']) {
        stats[l] = { ms: Array(30).fill(100), err: Array(30).fill(1) };
        marked[l] = true;
      }
      localStorage.setItem('typing:he', JSON.stringify({ open: 6, target: 10, stats, fresh: null, shown: null, marked }));
    });
    await openTrainer(page);
    await typeLine(page, await page.locator('.typing-line').textContent());
    await expect(page.locator('.typing-accuracy')).toHaveText('100%');
    await expect(page.locator('.typing-letters li.open')).toHaveCount(6);
  });

  test('the ⓘ folds how it works, the setup page and the word source', async ({ page }) => {
    await openTrainer(page, '/ru/typing/');
    await expect(page.locator('.typing-about summary h1')).toHaveText('Тренажёр слепой печати на иврите ⓘ');
    const note = page.locator('.typing-note');
    await expect(note).toBeHidden();
    await page.locator('.typing-about summary').click();
    await expect(note).toBeVisible();
    await expect(note.locator('a[href="/ru/typing/setup/"]')).toHaveText('Как добавить раскладку «Иврит»');
    await expect(note).toContainText('FrequencyWords');
    await page.keyboard.press('Escape');
    await expect(note).toBeHidden();
  });

  test('the setup page names the macOS layout in the page language', async ({ page }) => {
    await page.goto('/ru/typing/setup/');
    await expect(page.locator('h1')).toHaveText('Как добавить раскладку «Иврит»');
    await expect(page.locator('.typing-setup')).toContainText('«Иврит – PC»');
    await expect(page.locator('.item-back a')).toHaveAttribute('href', '/ru/typing/');
  });

  test('the technology page links the trainer in its own language', async ({ page }) => {
    await page.goto('/ru/technology/');
    await expect(page.locator('#typing h3 a')).toHaveAttribute('href', '/ru/typing/');
    await expect(page.locator('#typing h3 a')).toHaveText('Тренажёр слепой печати на иврите');
  });
});

// ─── Mobile layout ────────────────────────────────────────────────────────────

test.describe('mobile layout (375px)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('nav fits and pages render', async ({ page }) => {
    for (const url of ['/', '/science/', '/technology/', '/ru/art/']) {
      await page.goto(url);
      await expect(page.locator('#nav-art')).toBeVisible();
      await expect(page.locator('.lang-menu summary')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(375);
    }
  });
});
