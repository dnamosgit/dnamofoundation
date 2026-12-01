// Dnamo Football Club inner pages: the markup of a page, and the rules for what
// may be saved. The same markup function writes the files in /public/fc
// (tools/build-club.mjs) and redraws a page once it has been edited in the admin.
import { CLUB_PAGES, keyOf } from './club-content.js';
import { BEHOLD_FEED } from './instagram.js';
import { focus, href, image, list, multiline, obj, paragraphs, text, video } from './valid.js';

// How tall the banner across the top of a page is (empty is the standard height)
export const BANNER_HEIGHTS = [
  { id: '', label: 'Standard' },
  { id: 'compact', label: 'Compact (slim strip)' },
  { id: 'tall', label: 'Tall' },
  { id: 'xl', label: 'Extra tall' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = (s) => esc(s).replace(/\n/g, '&#10;');
// Text where **double stars** mark bold
// The part of a photo kept in view when it is cropped: an inline style, or nothing for the middle
const at = (pos) => (pos ? ` style="object-position:${esc(pos)}"` : '');
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

// (kept for pages that still use the profile panel)
const CLOSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function buttons(items) {
  if (!items.length) return '';
  return '<div class="row-wrap g12 club-btns">' + items.map((b, i) => {
    const out = /^https?:/i.test(b.href) ? ' target="_blank" rel="noopener"' : '';
    return `<a class="btn${i ? ' s' : ''}" href="${esc(b.href)}"${out}>${esc(b.label)}</a>`;
  }).join('') + '</div>';
}

const rows = (items) => !items.length ? '' : '<div class="rows">' + items.map((r) =>
  `<div class="rw"><span class="rw-l">${esc(r.label)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</span>${r.value ? `<strong class="rw-v">${esc(r.value)}</strong>` : ''}</div>`).join('') + '</div>';

// People in order of title, then name. Directors come first.
const rank = (m) => (/director/i.test(m.role) ? 0 : 1);
export function sortPeople(people) {
  return people.slice().sort((a, b) => rank(a) - rank(b) || a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
}
// A person saved before the license had its own field has it at the end of the title
const withLicense = (m) => {
  if (m.license !== undefined) return m;
  const [role, ...rest] = String(m.role || '').split(' · ');
  return { ...m, role, license: rest.join(' · ') };
};

// The heading, text, points, table and buttons of one section
function sectionInner(s) {
  let inner = s.title ? `<h2 class="h">${esc(s.title)}</h2>` : '';
  if (s.text.length) inner += '<div class="prose">' + s.text.map((x) => `<p>${rich(x)}</p>`).join('') + '</div>';
  if (s.points.length) inner += '<ul class="goals">' + s.points.map((x) => `<li>${rich(x)}</li>`).join('') + '</ul>';
  return inner + rows(s.rows) + buttons(s.buttons);
}

// A banner video: a muted, looping player behind the title. A YouTube or Vimeo link becomes
// an embedded player; anything else is played as a video file. The photo stays underneath
// (and is the picture shown while the video loads, or to visitors who ask for reduced motion).
function bannerVideo(url, poster, pos) {
  const frame = (src) => `<iframe src="${src}" title="Banner video" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" tabindex="-1" aria-hidden="true"></iframe>`;
  let player;
  let m = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (m) player = frame(`https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&amp;mute=1&amp;loop=1&amp;playlist=${m[1]}&amp;controls=0&amp;playsinline=1&amp;rel=0&amp;disablekb=1`);
  else if ((m = url.match(/^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,20}))?/i))) player = frame(`https://player.vimeo.com/video/${m[1]}?${m[2] ? 'h=' + m[2] + '&amp;' : ''}background=1&amp;autoplay=1&amp;muted=1&amp;loop=1`);
  else player = `<video src="${esc(url)}"${poster ? ` poster="${esc(poster)}"` : ''} autoplay muted loop playsinline preload="metadata"${at(pos)}></video>`;
  return `<div class="ph-vid" aria-hidden="true">${player}</div>`;
}

// The inner HTML of <main> for one page. all holds every page's content plus the home page's.
// live holds what is fetched at the moment a page is asked for: { instagram: [{ img, href, alt }] }.
export function pageMain(slug, all, live) {
  const meta = CLUB_PAGES.find((p) => p.slug === slug);
  const p = all[keyOf(slug)];
  const group = meta.group ? CLUB_PAGES.filter((x) => x.group === meta.group) : [];
  let out = '';

  // The banner across the top: the page photo with the title over it
  const family = group.length ? group[0].menu || group[0].label : '';
  const tall = BANNER_HEIGHTS.some((b) => b.id && b.id === p.bannerHeight) ? ' bh-' + p.bannerHeight : '';
  out += `<section class="pagehero${p.photo || p.bannerVideo ? '' : ' plain'}${tall}">`;
  if (p.photo) out += `<img src="${esc(p.photo)}" alt="" width="2000" height="1125" fetchpriority="high"${at(p.photoPos)}>`;
  if (p.bannerVideo) out += bannerVideo(p.bannerVideo, p.photo, p.photoPos);
  out += '\n  <div class="w ph-in">';
  if (family || p.eyebrow) out += `<p class="eyebrow">${esc(family || p.eyebrow)}</p>`;
  out += `<h1 class="h">${esc(p.title)}</h1>`;
  if (p.lead) out += `<p class="ph-lead">${esc(p.lead)}</p>`;
  out += '</div>\n</section>\n';

  // Links to the sister pages (all programs, all camps, the About pages)
  if (group.length) {
    out += `<section class="w club-chips">\n  <nav class="row-wrap g12" aria-label="${esc(family)}">`;
    for (const g of group) {
      const on = g.slug === slug ? ' on" aria-current="page' : '';
      out += `<a class="sub${on}" href="${g.slug}.html">${esc(g.index ? 'Overview' : g.label)}</a>`;
    }
    out += '</nav>\n</section>\n';
  }

  // When an introduction has a photo beside it and the first section is a table (age groups, fees),
  // the table moves up under the introduction text, so the photo sits beside both and no space is left empty.
  const first = p.sections[0];
  const merged = !!(!meta.index && (p.sidePhoto || p.body.length) && first && !first.highlight && !first.photo && first.rows.length >= 3);
  const sections = merged ? p.sections.slice(1) : p.sections;

  // The introduction: quick facts, text and buttons, with a photo beside them
  if (p.facts.length || p.body.length || p.buttons.length || p.sidePhoto) {
    out += `<section class="w ${p.sidePhoto ? 'split2 ' : ''}club-top${merged ? ' merged' : ''}${p.sidePhoto ? '' : ' centered'}">\n  <div>`;
    if (p.facts.length) out += '<dl class="facts">' + p.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('') + '</dl>';
    if (p.body.length) out += '<div class="prose">' + p.body.map((x) => `<p>${rich(x)}</p>`).join('') + '</div>';
    out += buttons(p.buttons);
    if (merged) out += '<div class="club-sec merged">' + sectionInner(first) + '</div>';
    out += '</div>';
    if (p.sidePhoto) out += `\n  <img class="shot" src="${esc(p.sidePhoto)}" alt="${esc(p.title)} at Dnamo FC, San Francisco youth soccer" width="2000" height="1125" loading="lazy"${at(p.sidePhotoPos)}>`;
    out += '\n</section>\n';
  }

  // Sections take turns between the dark band and the plain page
  // After an introduction the first section is dark; with none it starts on the plain page
  let dark = !!(p.facts.length || p.body.length || p.buttons.length || p.sidePhoto);
  const band = (inner, id, ctr) => {
    const tag = id ? ` id="${id}"` : '';
    const cls = 'club-sec' + (ctr ? ' ctr' : '');
    const html = dark ? `<section class="dark"${tag}><div class="w pad-l ${cls}">${inner}</div></section>\n` : `<section class="w pad-l ${cls}"${tag}>${inner}</section>\n`;
    dark = !dark;
    return html;
  };

  // An overview page lists its pages as cards
  if (meta.index) {
    const kids = group.filter((g) => !g.index);
    // Rows are kept even: 6 cards are 3 and 3, 8 cards are 4 and 4, so no card is left alone on the last row
    const rowsNeeded = Math.ceil(kids.length / 5);
    const cols = Math.max(1, Math.ceil(kids.length / rowsNeeded));
    out += band(`<div class="grid cols" style="--cols:${cols}">` + kids.map((g, i) => {
      const k = all[keyOf(g.slug)];
      // The ages come from the home page's level cards, so they are changed in one place
      const level = ((all.home && all.home.levels) || []).find((l) => l.href === g.slug + '.html');
      const age = level && level.age ? `<p class="lv-age">${esc(level.age)}</p>` : '';
      return `<a class="card d" href="${g.slug}.html"><span class="num">${String(i + 1).padStart(2, '0')}</span><h3 class="h">${esc(k.title)}</h3>${age}<p>${esc(k.lead)}</p><span class="more">Learn more <span class="arr" aria-hidden="true">&rarr;</span></span></a>`;
    }).join('') + '</div>');
  }

  let flip = false;
  for (const s of sections) {
    let inner = sectionInner(s);
    // A call to action stands apart: large and centred on its own dark band
    if (s.highlight) {
      out += `<section class="club-cta"><div class="w">${inner}</div></section>\n`;
      dark = false;
      continue;
    }
    // A section's photo sits beside it, on the right and the left in turn
    if (s.photo) {
      inner = `<div class="sec-split${flip ? ' flip' : ''}"><div>${inner}</div><img class="shot" src="${esc(s.photo)}" alt="${esc(s.title || p.title)} at Dnamo FC, San Francisco youth soccer" width="2000" height="1125" loading="lazy"${at(s.photoPos)}></div>`;
      flip = !flip;
    }
    out += band(inner, '', meta.index);   // on an overview page the sections under the cards are centred
  }

  if (p.people.length) {
    let inner = p.peopleTitle ? `<h2 class="h">${esc(p.peopleTitle)}</h2>` : '';
    if (p.peopleIntro) inner += `<p class="lead">${esc(p.peopleIntro)}</p>`;
    // Each coach is a card: photo, name, title, license. Selecting one opens the profile under the name.
    const staff = p.people.map(withLicense);
    inner += '<div class="coaches">' + (p.peopleOrder === 'manual' ? staff : sortPeople(staff)).map((m, i) => {
      const id = `<span class="h">${esc(m.name)}</span><span class="red">${esc(m.role)}</span>${m.license ? `<span class="lic">${esc(m.license)}</span>` : ''}`;
      const bio = String(m.bio || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
      const img = `<img src="${esc(m.photo || '/person.svg')}" alt="${m.photo ? esc(m.name + (m.role ? ', ' + m.role : '') + ' at Dnamo FC') : ''}"${m.photo ? '' : ' class="none"'} width="400" height="500" loading="lazy"${m.photo ? at(m.photoPos) : ''}>`;
      if (!bio.length) return `<article class="coach">${img}<div class="coach-body"><div class="coach-head">${id}</div></div></article>`;
      return `<article class="coach">${img}<div class="coach-body"><button class="coach-head" type="button" aria-expanded="false" aria-controls="coach-${i}">${id}<span class="coach-more" aria-hidden="true"></span></button>`
        + `<div class="coach-bio" id="coach-${i}" hidden>${bio.map((x) => `<p>${esc(x)}</p>`).join('')}</div></div></article>`;
    }).join('') + '</div>';
    out += band(inner, 'team');
  }

  // The gallery: the latest Instagram posts when that is switched on and they could
  // be fetched, otherwise the photos uploaded in the admin.
  const posts = p.gallerySource === 'instagram' && live && Array.isArray(live.instagram) ? live.instagram : [];
  if (posts.length || p.gallery.length) {
    let inner = p.galleryTitle ? `<h2 class="h">${esc(p.galleryTitle)}</h2>` : '';
    if (p.galleryIntro) inner += `<p class="lead">${esc(p.galleryIntro)}</p>`;
    if (posts.length) {
      inner += '<div class="gallery insta">' + posts.map((m) =>
        `<a href="${esc(m.href)}" target="_blank" rel="noopener"><img src="${esc(m.img)}" alt="${attr(m.alt)}" loading="lazy" referrerpolicy="no-referrer"></a>`).join('') + '</div>';
      const profile = all.footer && all.footer.instagram;
      if (profile) inner += `<div class="row-wrap g12 club-btns"><a class="btn s" href="${esc(profile)}" target="_blank" rel="noopener">See more on Instagram</a></div>`;
    } else {
      inner += '<div class="gallery">' + p.gallery.map((u) => `<img src="${esc(u)}" alt="Dnamo FC youth soccer in San Francisco" loading="lazy">`).join('') + '</div>';
    }
    out += band(inner, 'gallery');
  }

  // The closing invitation is the home page's, shown on every page
  const h = all.home;
  out += `<section class="band${dark ? ' dk' : ''}">\n  <div class="w">\n    <h2 class="h" data-t="home.joinTitle">${esc(h.joinTitle)}</h2>\n    <p data-t="home.joinText">${esc(h.joinText)}</p>\n`;
  if (h.joinButton.label) out += `    <a class="btn" data-link="home.joinButton" href="${esc(h.joinButton.href)}">${esc(h.joinButton.label)}</a>\n`;
  out += '  </div>\n</section>\n';
  return out;
}

// --- What may be saved ------------------------------------------------------

function buttonList(v, what) {
  return list(v || [], 3, `${what} buttons`).map((b) => {
    const o = obj(b);
    const label = text(o.label, 40, 'A button label');
    return { label, href: href(o.href, `"${label}"`) };
  });
}

function galleryCount(v) {
  const n = v === undefined || v === '' || v === null ? 12 : Number(v);
  if (!Number.isInteger(n) || n < 3 || n > 24) throw new Error('Show between 3 and 24 Instagram posts.');
  return n;
}
function feedAddress(v) {
  const s = String(v == null ? '' : v).trim();
  if (s && !BEHOLD_FEED.test(s)) throw new Error('The Behold feed address should look like https://feeds.behold.so/ followed by its code.');
  return s;
}

export function cleanPage(v) {
  const title = text(v.title, 80, 'The page title');
  return {
    eyebrow: text(v.eyebrow, 60, 'The small label', false),
    title,
    lead: text(v.lead, 200, 'The line under the title', false),
    photo: image(v.photo, 'The banner photo'),
    photoPos: focus(v.photoPos),
    bannerVideo: video(v.bannerVideo),
    bannerHeight: BANNER_HEIGHTS.some((b) => b.id === v.bannerHeight) ? String(v.bannerHeight || '') : '',
    sidePhoto: image(v.sidePhoto, 'The photo beside the introduction'),
    sidePhotoPos: focus(v.sidePhotoPos),
    facts: list(v.facts || [], 4, 'Quick facts').map((f) => {
      const o = obj(f);
      return { label: text(o.label, 30, 'A quick fact label'), value: text(o.value, 60, 'A quick fact') };
    }),
    body: paragraphs(v.body || [], 8, 1500, 'the introduction'),
    buttons: buttonList(v.buttons, 'Page'),
    sections: list(v.sections || [], 12, 'Sections').map((s) => {
      const o = obj(s);
      const name = text(o.title, 80, 'A section title', false);
      return {
        title: name,
        text: paragraphs(o.text || [], 8, 1500, `"${name || 'a section'}"`),
        points: list(o.points || [], 16, 'Bullet points').map((x) => text(x, 400, 'A bullet point', false)).filter(Boolean),
        rows: list(o.rows || [], 30, 'Table rows').map((r) => {
          const q = obj(r);
          return { label: text(q.label, 80, 'A table row name'), value: text(q.value, 60, 'A table figure', false), note: text(q.note, 300, 'A table note', false) };
        }),
        buttons: buttonList(o.buttons, 'Section'),
        photo: image(o.photo, `The photo for "${name || 'a section'}"`),
        photoPos: focus(o.photoPos),
        highlight: !!o.highlight,
      };
    }),
    peopleTitle: text(v.peopleTitle, 80, 'The team heading', false),
    peopleIntro: text(v.peopleIntro, 600, 'The team introduction', false),
    peopleOrder: v.peopleOrder === 'manual' ? 'manual' : 'title',
    people: list(v.people || [], 40, 'Team members').map((m) => {
      const o = withLicense(obj(m));
      const name = text(o.name, 80, 'A name');
      return { name, role: text(o.role, 80, `The title of ${name}`, false), license: text(o.license, 80, `The license of ${name}`, false), photo: image(o.photo, `The photo of ${name}`), photoPos: focus(o.photoPos), bio: multiline(o.bio, 2500, `The profile of ${name}`, false) };
    }),
    galleryTitle: text(v.galleryTitle, 80, 'The gallery heading', false),
    galleryIntro: text(v.galleryIntro, 300, 'The gallery introduction', false),
    gallerySource: v.gallerySource === 'instagram' ? 'instagram' : 'photos',
    galleryCount: galleryCount(v.galleryCount),
    galleryFeed: feedAddress(v.galleryFeed),
    gallery: list(v.gallery || [], 30, 'Gallery photos').map((u) => image(u, 'A gallery photo')).filter(Boolean),
  };
}
