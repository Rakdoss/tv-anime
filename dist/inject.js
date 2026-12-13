// Generado por scripts/build.js: no editar.
(function () {
// TizenBrew puede registrar el script varias veces: solo debe actuar una.
if (window.__aflvTv) return;
window.__aflvTv = true;
var module; // evita que core.js exporte en el navegador
// Lógica pura (sin DOM): se prueba con node. ES5 porque las teles viejas usan Chromium 47.
var SITE_HOST = /(^|\.)animeflv\.at$/i;
var LOCAL_HOST = /^(127\.0\.0\.1|localhost)?$/i;

// Lista blanca: los reproductores sacan sus anuncios de dominios que cambian cada semana.
var SCRIPT_CDNS = [
  'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net',
  'https://ssl.p.jwpcdn.com', 'https://content.jwplatform.com', 'https://cdn.jwplayer.com'
];

function pageKind(hostname) {
  if (LOCAL_HOST.test(hostname)) return 'tizenbrew';
  return SITE_HOST.test(hostname) ? 'site' : 'player';
}

function buildCsp(kind) {
  // En la web sobran todos los iframes (ocultos seguirían cargando anuncios).
  var frames = kind === 'site' ? "; frame-src 'none'" : '';
  return "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: " + SCRIPT_CDNS.join(' ') +
    "; object-src 'none'" + frames;
}

// rects: {left, top, width, height}. Devuelve el índice del mejor vecino en esa dirección, o -1.
function pickNext(current, rects, dir) {
  var horizontal = dir === 'left' || dir === 'right';
  var sign = dir === 'left' || dir === 'up' ? -1 : 1;
  var best = -1;
  var bestScore = Infinity;
  var cx = current.left + current.width / 2;
  var cy = current.top + current.height / 2;
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    var dx = r.left + r.width / 2 - cx;
    var dy = r.top + r.height / 2 - cy;
    var main = (horizontal ? dx : dy) * sign;
    if (main <= 1) continue;
    // Hueco lateral entre bordes: 0 si se solapan en la otra dirección.
    var gap = horizontal
      ? Math.max(0, r.top - (current.top + current.height), current.top - (r.top + r.height))
      : Math.max(0, r.left - (current.left + current.width), current.left - (r.left + r.width));
    var off = Math.abs(horizontal ? dy : dx);
    var score = main + gap * 5 + off * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--';
  var s = Math.floor(seconds);
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
}

// Algunos reproductores ponen un anuncio en el mismo <video>: lo corto no cuenta como episodio.
var MIN_EPISODE = 120;

// Minuto en el que retomar: ni el principio ni los créditos finales.
function resumeAt(saved, duration) {
  if (!(saved > 30)) return 0;
  if (isFinite(duration) && duration - saved < 90) return 0;
  return saved;
}

// Qué guardar mientras se ve: el minuto, 0 para olvidarlo (créditos) o null para no tocar lo guardado.
function positionToSave(time, duration) {
  if (!(duration >= MIN_EPISODE) || !(time > 30)) return null;
  return resumeAt(time, duration);
}

function isEpisodeUrl(url) {
  return /^https:\/\/(www\.)?animeflv\.at\/ver\/[^?#]+-\d+\/?$/.test(url || '');
}

// Lo leído del almacén puede estar corrupto o venir de un enlace ajeno: solo episodios de la web.
function cleanRecent(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(function (e) { return e && isEpisodeUrl(e.url); }).map(function (e) {
    return {
      anime: e.anime, number: e.number, url: e.url, next: isEpisodeUrl(e.next) ? e.next : '',
      title: e.title, image: e.image, when: e.when
    };
  });
}

// '.../ver/naruto-12/' -> {anime: 'naruto', number: 12}
function parseEpisode(url) {
  var m = /\/ver\/(.+)-(\d+)\/?(?:[?#].*)?$/.exec(url || '');
  return m ? { anime: m[1], number: Number(m[2]) } : null;
}

// Lista de "Seguir viendo": una entrada por serie, la más reciente delante.
function addRecent(list, entry, max) {
  return [entry].concat(list.filter(function (e) { return e && e.anime !== entry.anime; })).slice(0, max);
}

if (typeof module !== 'undefined') {
  module.exports = {
    pageKind: pageKind, buildCsp: buildCsp, pickNext: pickNext, formatTime: formatTime,
    resumeAt: resumeAt, parseEpisode: parseEpisode, addRecent: addRecent,
    positionToSave: positionToSave, cleanRecent: cleanRecent, MIN_EPISODE: MIN_EPISODE
  };
}

// Anti-anuncios. Debe ejecutarse antes que los scripts de la página.
function whenExists(selector, callback) {
  var found = document.querySelector(selector);
  if (found) return callback(found);
  var observer = new MutationObserver(function () {
    var node = document.querySelector(selector);
    if (!node) return;
    observer.disconnect();
    callback(node);
  });
  observer.observe(document, { childList: true, subtree: true });
}

function addStyle(css) {
  whenExists('head', function (head) {
    var style = document.createElement('style');
    style.textContent = css;
    head.appendChild(style);
  });
}

function opensWindow(link) {
  var target = link && link.getAttribute('target');
  return !!target && !/^_(self|top|parent)$/i.test(target);
}

function blockPopups() {
  // Devolver un objeto falso evita errores en los scripts que usan la ventana abierta.
  var fakeOpen = function () {
    return { closed: false, focus: function () {}, blur: function () {}, close: function () {}, location: {} };
  };
  // Con getter y setter vacío la página no puede recuperarlo, y asignarlo no da error.
  Object.defineProperty(window, 'open', { get: function () { return fakeOpen; }, set: function () {} });
  window.alert = function () {};
  window.confirm = function () { return false; };
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && opensWindow(e.target.closest('a[target]'))) e.preventDefault();
  }, true);
  // Un enlace que no está en el documento no pasa por el listener anterior.
  var click = HTMLElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!opensWindow(this)) click.call(this);
  };
}

function enforceCsp(kind) {
  whenExists('head', function (head) {
    var meta = document.createElement('meta');
    meta.httpEquiv = 'Content-Security-Policy';
    meta.content = buildCsp(kind);
    head.insertBefore(meta, head.firstChild);
  });
}

// VOE lleva un script que ejecuta `debugger` cada 100 ms. TizenBrew tiene el depurador activo y
// no reanuda: la tele se quedaría congelada. El navegador avisa al observador antes de ejecutar
// cada script de la página, así que da tiempo a quitar la orden.
function defuseDebuggerTraps() {
  new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      for (var j = 0; j < records[i].addedNodes.length; j++) {
        var node = records[i].addedNodes[j];
        var script = node.nodeName === 'SCRIPT' ? node : node.parentNode;
        if (script && script.nodeName === 'SCRIPT' && !script.src && /\bdebugger\b/.test(script.textContent)) {
          script.textContent = script.textContent.replace(/\bdebugger\b/g, '');
        }
      }
    }
  }).observe(document, { childList: true, subtree: true });
}

// Lo que se recuerda entre visitas. Cada dominio tiene su propio almacén: el minuto lo guarda el
// reproductor (por vídeo) y la web guarda qué episodios se han abierto.
function load(key, fallback) {
  try {
    var value = JSON.parse(window.localStorage.getItem(key));
    return value === null ? fallback : value;
  } catch (e) {
    return fallback;
  }
}

function save(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { /* sin sitio o almacén bloqueado: se sigue sin recordar */ }
}

// Mando a distancia: mover el foco con las flechas (el navegador de la tele no lo hace solo).
var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
  PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412
};
var ARROWS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
var FOCUSABLE = 'a[href], button, input:not([type=hidden]), select, textarea, [data-tv]';

function isShown(el) {
  var r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  if (r.right < 0 || r.left > window.innerWidth) return false;
  var style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.opacity !== '0';
}

function focusEl(el) {
  el.focus();
  var r = el.getBoundingClientRect();
  if (r.top < 120 || r.bottom > window.innerHeight - 60) {
    window.scrollBy(0, r.top + r.height / 2 - window.innerHeight / 2);
  }
}

// Marco sobre lo seleccionado, en el propio elemento: una capa flotante encima dejaba el vídeo
// en negro en la tele (por eso ya no hay #tv-ring). Se usa el contorno, que la tele sí pinta.
function markFocus(el) {
  var old = document.querySelector('.tv-sel');
  if (old) old.classList.remove('tv-sel');
  if (!el || el === document.body || el === document.documentElement || !el.classList) return;
  // En una tarjeta se marca entera y por fuera: las imágenes tapan un borde dibujado por dentro.
  if (el.querySelector('img')) el = el.closest('article, li') || el;
  el.classList.add('tv-sel');
}

function followFocus() {
  document.addEventListener('focusin', function (e) { markFocus(e.target); }, true);
  // Si al cargar ya hay algo seleccionado (o el foco se perdió sin aviso), se marca también.
  markFocus(document.activeElement);
  window.addEventListener('load', function () { markFocus(document.activeElement); });
}

function moveFocus(dir) {
  var all = Array.prototype.filter.call(document.querySelectorAll(FOCUSABLE), isShown);
  var active = document.activeElement;
  if (!active || all.indexOf(active) === -1) {
    var first = document.querySelector('[data-tv-first]') || all[0];
    if (first) focusEl(first);
    return;
  }
  var others = all.filter(function (el) { return el !== active; });
  var index = pickNext(active.getBoundingClientRect(), others.map(function (el) {
    return el.getBoundingClientRect();
  }), dir);
  if (index >= 0) focusEl(others[index]);
  else if (dir === 'up' || dir === 'down') window.scrollBy(0, dir === 'up' ? -300 : 300);
}

function onSiteKey(e) {
  var active = document.activeElement;
  var typing = active && active.tagName === 'INPUT';
  // Cualquier tecla detiene la cuenta atrás; Atrás no hace nada más.
  if (cancelAutoPlay) {
    cancelAutoPlay();
    if (e.keyCode === KEY.BACK) return e.preventDefault();
  }
  if (e.keyCode === KEY.BACK) {
    e.preventDefault();
    if (typing) active.blur();
    else window.history.back();
    return;
  }
  if (e.keyCode === KEY.PLAY || e.keyCode === KEY.PLAYPAUSE) {
    // ▶ del mando en un episodio: el servidor elegido o, si no, el primero.
    var play = document.querySelector('#tv-play button:focus') || document.querySelector('#tv-play button');
    if (play) {
      e.preventDefault();
      play.click();
    }
    return;
  }
  var dir = ARROWS[e.keyCode];
  if (dir) {
    // Dentro de un campo con texto, izquierda/derecha mueven el cursor.
    if (typing && active.value && (dir === 'left' || dir === 'right')) return;
    e.preventDefault();
    e.stopPropagation();
    moveFocus(dir);
  } else if (e.keyCode === KEY.ENTER && active && active.hasAttribute('data-tv')) {
    e.preventDefault();
    active.click();
  }
}

// animeflv.at: limpiar, hacer legible desde el sofá y abrir el vídeo sin iframe.
var SITE_CSS = [
  // El contorno del navegador no se ve en las tarjetas (enlaces en línea con bloques dentro):
  // el marco lo dibuja nav.js con esta clase en lo seleccionado.
  '*:focus{outline:none !important}',
  '.tv-sel{outline:5px solid #ffb300 !important;outline-offset:1px !important}',
  'iframe,ins,.adsbygoogle,.twtch-bx,#twitch-chat-embed,#disqus_thread,a[href*="mega.nz"],a[href*="transfer.it"],.fa-download{display:none !important}',
  // El hueco 16:9 del vídeo que ya no hace falta.
  '.tv-box{padding:0 !important;height:auto !important;min-height:0 !important}',
  '.tv-box:before,.tv-box:after{display:none !important}',
  '#tv-play{display:flex;flex-wrap:wrap;justify-content:center;padding:40px 10px;background:#111}',
  '#tv-play button{margin:10px;padding:22px 34px;font-size:24px;color:#fff;background:#24282d;border:0;border-radius:8px;cursor:pointer}',
  '#tv-play button[data-tv-first]{background:#0093b8;font-weight:bold}',
  '#tv-recent{margin:0 0 24px}',
  '#tv-recent h2{font-size:26px;color:#24282d;margin:0 0 12px}',
  '#tv-recent div{display:flex;flex-wrap:wrap}',
  '#tv-recent a{display:block;width:220px;margin:0 16px 16px 0;padding:8px;background:#24282d;border-radius:8px;color:#fff;font-size:18px}',
  '#tv-recent img{display:block;width:100%;height:124px;object-fit:cover;border-radius:6px;margin-bottom:8px}',
  '#tv-count{width:100%;text-align:center;font-size:26px;color:#fff;padding:0 0 20px}'
].join('\n');

// Byse solo funciona dentro de su iframe original y no llega a arrancar: no se ofrece (ADR 0003).
var UNSUPPORTED = /byse/i;

// `videos` es la variable global de la página de episodio: [{server, title, code}].
function episodeServers() {
  var list = window.videos;
  if (!list || !list.length) return [];
  var ok = list.filter(function (v) { return v && /^https:\/\//.test(v.code || '') && !UNSUPPORTED.test(v.server || ''); });
  // VOE el último: su trampa `debugger` puede congelar la tele si el módulo llega tarde (ADR 0004).
  var isVoe = function (v) { return /voe/i.test(v.server || ''); };
  return ok.filter(function (v) { return !isVoe(v); }).concat(ok.filter(isVoe));
}

function buildPlayPanel(box, servers) {
  var panel = document.createElement('div');
  panel.id = 'tv-play';
  servers.forEach(function (server, i) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = (i === 0 ? '▶ Reproducir · ' : '') + (server.title || server.server);
    button.setAttribute('data-tv', ''); // OK lo pulsa nuestro código, no el navegador de la tele
    if (i === 0) button.setAttribute('data-tv-first', '');
    button.setAttribute('data-server', server.server);
    button.addEventListener('click', function () {
      rememberEpisode(server.server);
      window.location.href = server.code;
    });
    panel.appendChild(button);
  });
  box.parentNode.className += ' tv-box';
  box.parentNode.replaceChild(panel, box);
  focusEl(panel.firstChild);
}

function meta(property) {
  var tag = document.querySelector('meta[property="' + property + '"]');
  return tag ? tag.content : '';
}

function nextEpisodeUrl() {
  var link = document.querySelector('a[rel=next][href*="/ver/"]');
  return link ? link.href : '';
}

function rememberEpisode(server) {
  var url = window.location.href.split('#')[0];
  var episode = parseEpisode(url);
  if (!episode) return;
  var heading = document.querySelector('h1');
  var entry = {
    anime: episode.anime, number: episode.number, url: url, next: nextEpisodeUrl(),
    title: (heading && heading.textContent.trim()) || episode.anime, image: meta('og:image'), when: Date.now()
  };
  save('tv-recent', addRecent(cleanRecent(load('tv-recent', [])), entry, 12));
  save('tv-server', server);
}

// La web a veces no enlaza el siguiente episodio aunque exista: se prueba con el número.
function findNext() {
  var url = window.location.href.split('#')[0];
  var episode = parseEpisode(url);
  if (nextEpisodeUrl() || !episode || !window.fetch) return;
  var guess = url.replace(/-\d+\/?$/, '-' + (episode.number + 1) + '/');
  window.fetch(guess).then(function (response) {
    if (!response.ok) return;
    var link = document.createElement('a');
    link.rel = 'next';
    link.href = guess;
    link.style.display = 'none';
    document.body.appendChild(link);
  }).catch(function () {});
}

function showRecent() {
  var list = cleanRecent(load('tv-recent', []));
  var main = document.querySelector('main');
  if (!list.length || !main || document.getElementById('tv-recent')) return;
  var section = document.createElement('section');
  section.id = 'tv-recent';
  var heading = document.createElement('h2');
  heading.textContent = 'Seguir viendo';
  var row = document.createElement('div');
  list.slice(0, 6).forEach(function (entry) {
    var link = document.createElement('a');
    link.href = entry.url;
    if (entry.image) {
      var image = document.createElement('img');
      image.src = entry.image;
      image.alt = '';
      link.appendChild(image);
    }
    link.appendChild(document.createTextNode(entry.title + ' · Episodio ' + entry.number));
    row.appendChild(link);
  });
  section.appendChild(heading);
  section.appendChild(row);
  main.insertBefore(section, main.firstChild);
  if (row.firstChild) row.firstChild.setAttribute('data-tv-first', '');
}

// Vuelta del reproductor tras acabar: la portada salta al episodio siguiente.
function goToNext() {
  var last = cleanRecent(load('tv-recent', []))[0];
  if (window.location.hash !== '#tv-next' || !last) return false;
  if (!last.next || Date.now() - last.when > 6 * 3600 * 1000) {
    window.history.replaceState(null, '', '/');
    return false;
  }
  window.location.replace(last.next + '#tv-auto');
  return true;
}

var cancelAutoPlay;
function autoPlay(panel) {
  if (window.location.hash !== '#tv-auto') return;
  // Sin la marca, volver atrás a esta página no vuelve a arrancar el vídeo.
  window.history.replaceState(null, '', window.location.pathname);
  var server = load('tv-server', '');
  var buttons = Array.prototype.slice.call(panel.querySelectorAll('button'));
  var button = buttons.filter(function (b) { return b.getAttribute('data-server') === server; })[0] || buttons[0];
  focusEl(button);
  var note = document.createElement('div');
  note.id = 'tv-count';
  panel.appendChild(note);
  var left = 8;
  var tick = function () {
    note.textContent = 'Siguiente episodio en ' + left + ' s · Atrás: cancelar';
    if (left-- <= 0) {
      cancelAutoPlay();
      button.click();
    }
  };
  var timer = setInterval(tick, 1000);
  cancelAutoPlay = function () {
    clearInterval(timer);
    panel.removeChild(note);
    cancelAutoPlay = null;
  };
  tick();
}

function startSite() {
  addStyle(SITE_CSS);
  document.addEventListener('keydown', onSiteKey, true);
  followFocus();
  var ready = function () {
    if (goToNext()) return;
    if (window.location.pathname === '/') showRecent();
    var box = document.getElementById('video_box');
    var servers = episodeServers();
    if (box && servers.length) {
      // Las pestañas "Opción N" cargarían el iframe otra vez: los botones las sustituyen.
      var tabs = box.parentNode.parentNode.querySelector('[role=presentation]');
      if (tabs && tabs.parentNode) tabs.parentNode.style.display = 'none';
      buildPlayPanel(box, servers);
      findNext();
      autoPlay(document.getElementById('tv-play'));
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
}

// Página del reproductor (voe, byse, mp4upload...): solo el vídeo, a pantalla completa.
var PLAYER_CSS = [
  'html,body{background:#000 !important;overflow:hidden !important}',
  'video{position:fixed !important;top:0 !important;left:0 !important;width:100vw !important;height:100vh !important;max-width:none !important;max-height:none !important;object-fit:contain;background:#000;z-index:2147483646 !important;visibility:visible !important;opacity:1 !important;display:block !important}',
  '#tv-hud{position:fixed;left:4%;right:4%;bottom:6%;padding:18px 28px;font:28px sans-serif;color:#fff;background:rgba(0,0,0,.75);border-radius:10px;z-index:2147483647;text-align:center}'
].join('\n');
// En orden de preferencia: querySelector con comas elegiría el primero del documento (en JW, "retroceder").
var PLAY_BUTTONS = ['.jw-display-icon-display', '.plyr__control--overlaid', '.vjs-big-play-button',
  'button[aria-label*="Play"]', 'button[aria-label*="play"]', 'button[aria-label*="Reproducir"]'];

// Se guarda antes de que la página pueda sustituirlo.
var nativeBack = typeof window !== 'undefined' && window.history.back.bind(window.history);

// Si la página atrapa el historial y no se sale de ella, se vuelve a la portada.
function goBack() {
  nativeBack();
  if (window !== window.top) return;
  var escape = setTimeout(function () { window.location.replace('https://animeflv.at/'); }, 2500);
  window.addEventListener('beforeunload', function () { clearTimeout(escape); });
}

var hudTimer;
function showHud(text) {
  var hud = document.getElementById('tv-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'tv-hud';
    (document.body || document.documentElement).appendChild(hud);
  }
  hud.textContent = text;
  hud.style.display = 'block';
  clearTimeout(hudTimer);
  hudTimer = setTimeout(function () { hud.style.display = 'none'; }, 3000);
}

function mainVideo() {
  return document.querySelector('video');
}

function status(video) {
  return (video.paused ? '❚❚  ' : '▶  ') + formatTime(video.currentTime) + ' / ' + formatTime(video.duration);
}

function tryPlay() {
  // Si MP4Upload ya había leído su minuto guardado, su botón "Start over" lo descarta.
  var startOver = document.querySelector('.m4v-has-resume .m4v-over');
  if (startOver) return startOver.click();
  var video = mainVideo();
  if (video && video.currentSrc) {
    var promise = video.play();
    if (promise && promise.catch) promise.catch(function () {});
    return;
  }
  // Muchos reproductores no cargan el vídeo hasta que se pulsa su botón.
  if (typeof window.jwplayer === 'function') {
    var jw = window.jwplayer();
    if (jw && jw.play) {
      jw.play();
      return;
    }
  }
  for (var i = 0; i < PLAY_BUTTONS.length; i++) {
    var button = document.querySelector(PLAY_BUTTONS[i]);
    if (button) {
      button.click();
      return;
    }
  }
}

// VOE cambia de dominio pero conserva la ruta, que identifica el vídeo.
function positionKey() {
  return 'tv-pos:' + window.location.pathname;
}

function rememberPosition(video) {
  var resumed = false;
  setInterval(function () {
    if (!(video.duration >= MIN_EPISODE)) return;
    if (!resumed) {
      resumed = true;
      var at = resumeAt(load(positionKey(), 0), video.duration);
      if (at > video.currentTime + 5) {
        video.currentTime = at;
        showHud('Sigues en ' + formatTime(at) + ' · ◀ retrocede');
        return;
      }
    }
    var at = positionToSave(video.currentTime, video.duration);
    if (!video.paused && at !== null) save(positionKey(), at);
  }, 3000);
}

// Al acabar, la portada sabe cuál es el siguiente episodio (el reproductor no).
function onEnded(e) {
  if (!(e.target.duration >= MIN_EPISODE)) return;
  save(positionKey(), 0);
  if (window !== window.top) return goBack();
  window.location.replace('https://animeflv.at/#tv-next');
}

function seek(video, delta) {
  var end = isFinite(video.duration) ? video.duration : video.currentTime + delta;
  video.currentTime = Math.max(0, Math.min(end, video.currentTime + delta));
}

function onPlayerKey(e) {
  var code = e.keyCode;
  e.preventDefault();
  e.stopPropagation();
  if (code === KEY.BACK || code === KEY.STOP) return goBack();
  var video = mainVideo();
  if (!video || !video.currentSrc) return tryPlay();
  if (code === KEY.ENTER || code === KEY.PLAYPAUSE) {
    if (video.paused) tryPlay();
    else video.pause();
  } else if (code === KEY.PLAY) tryPlay();
  else if (code === KEY.PAUSE) video.pause();
  else if (code === KEY.LEFT) seek(video, -10);
  else if (code === KEY.RIGHT) seek(video, 10);
  else if (code === KEY.RW || code === KEY.DOWN) seek(video, -85);
  else if (code === KEY.FF || code === KEY.UP) seek(video, 85); // 85 s = un opening
  showHud(status(video));
}

// Algunos servidores meten el reproductor en otro iframe: se agranda y se le pasa el mando.
function focusInnerPlayer() {
  if (mainVideo()) return;
  var frames = document.querySelectorAll('iframe[src^="https://"]');
  for (var i = 0; i < frames.length; i++) {
    if (frames[i].offsetWidth > window.innerWidth * 0.6 && frames[i].offsetHeight > window.innerHeight * 0.6) {
      addStyle('iframe[data-tv-player]{position:fixed !important;top:0;left:0;width:100vw !important;height:100vh !important;z-index:2147483645}');
      frames[i].setAttribute('data-tv-player', '');
      frames[i].focus();
      return true;
    }
  }
}

// VOE entra por una página puente: al volver atrás hasta ella, se sigue hasta el episodio
// en vez de dejar que reenvíe otra vez al vídeo (bucle).
function skipBridgeOnBack() {
  var nav = window.performance && window.performance.navigation;
  if (window === window.top && nav && nav.type === 2) {
    nativeBack();
    return true;
  }
}

// MP4Upload guarda el minuto con su propia clave y, al dar a play, salta allí sin haber
// cargado nada: en la tele el vídeo se queda en negro para siempre. Se olvida antes de arrancar
// (el minuto lo recuerda este módulo, que espera a que el vídeo esté listo).
function forgetSavedPosition() {
  try {
    var store = window.localStorage;
    for (var i = store.length - 1; i >= 0; i--) {
      if (store.key(i).indexOf('m4p:t:') === 0) store.removeItem(store.key(i));
    }
  } catch (e) {}
}

function startPlayer() {
  if (skipBridgeOnBack()) return;
  forgetSavedPosition();
  addStyle(PLAYER_CSS);
  window.addEventListener('keydown', onPlayerKey, true);
  var attempts = 0;
  var timer = setInterval(function () {
    var video = mainVideo();
    attempts++;
    if (video && !video.paused && video.currentTime > 0) {
      clearInterval(timer);
      video.addEventListener('ended', onEnded);
      showHud('OK: pausa · ◀▶ 10 s · ▲▼ 85 s · Atrás: salir');
      rememberPosition(video);
      return;
    }
    // El iframe se encarga del vídeo: aquí ya no queda nada que vigilar.
    if (focusInnerPlayer()) return clearInterval(timer);
    if (attempts > 20) {
      clearInterval(timer);
      if (video || window === window.top) showHud('No arranca: pulsa OK, o Atrás y elige otra opción');
      return;
    }
    tryPlay();
  }, 1000);
}

(function start() {
  var kind = pageKind(window.location.hostname);
  if (kind === 'tizenbrew') {
    // Un iframe sin dominio (about:blank) de un reproductor también puede abrir ventanas.
    if (window !== window.top && !window.location.hostname) blockPopups();
    return;
  }
  blockPopups();
  enforceCsp(kind);
  if (kind === 'site') startSite();
  else {
    defuseDebuggerTraps();
    startPlayer(); // también en iframes: ahí puede estar el vídeo
  }
})();

})();
