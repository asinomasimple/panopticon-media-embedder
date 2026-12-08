// Default settings
const DEFAULT_SETTINGS = {
  enableBorder: true,
  borderColor: '#E685D5',
  borderWidth: 2,
  enableSave: true
};

// Where a "Save" link leads: the page on Panopticon that asks which of your
// collections the post goes in. The link only opens that page. This extension
// saves nothing itself, sends nothing anywhere, and needs no permission for
// that site: you choose a collection there, signed in there.
const SAVE_PAGE = 'https://nocitponap.com/collections/save';

// Current settings (will be loaded from storage)
let currentSettings = { ...DEFAULT_SETTINGS };

// Create style element
const style = document.createElement('style');
document.head.appendChild(style);

// Load settings and apply styles
function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
    currentSettings = settings;
    updateStyles();
  });
}

// Update CSS based on current settings
function updateStyles() {
  if (currentSettings.enableBorder) {
    style.textContent = `
      .panopticon-embedder-frame {
        border: ${currentSettings.borderWidth}px solid ${currentSettings.borderColor} !important;
      }
    `;
  } else {
    style.textContent = `
      .panopticon-embedder-frame {
        border: none !important;
      }
    `;
  }
  // The links are always added; the setting only shows or hides them, so
  // turning it on or off needs no reload.
  style.textContent += `
    a.panopticon-save {
      display: ${currentSettings.enableSave ? 'inline' : 'none'};
      margin-left: 8px;
    }
    h1 > a.panopticon-save {
      font-size: 12px;
      font-weight: normal;
      vertical-align: middle;
    }
  `;
}

// Listen for settings updates
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'settingsUpdated') {
    currentSettings = message.settings;
    updateStyles();
  }
});

// Load settings on startup
loadSettings();

// Initial run in case some content is already loaded
processLinks(document);
addSaveLinks(document);

// Setup MutationObserver for dynamically added content
const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      processLinks(node);
      addSaveLinks(node);
    }
  }
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

/**
 * Add a "Save" link to every reply, and to the post that opens a thread, so it
 * can be put in a Panopticon collection.
 *
 * A topic is saved from the link beside the thread's title. A reply is known by its permalink, <a class="created" href="/reply/123/">,
 * in the line under the post. The opening post has no permalink of its own:
 * it is the topic, named by <a name="n123"> at its top, or by the address.
 * @param {HTMLElement|Document} root
 */
function addSaveLinks(root) {
  const all = (selector) => [
    ...(root instanceof Element && root.matches(selector) ? [root] : []),
    ...root.querySelectorAll(selector)
  ];

  for (const permalink of all('a.created[href^="/reply/"]')) {
    const id = (permalink.getAttribute('href').match(/^\/reply\/(\d+)\//) || [])[1];
    if (id) addSaveLink(permalink.closest('.meta'), 'reply', id, permalink);
  }

  // The thread's title, for the topic as a whole. The opening post below is
  // only on the page that holds it, which depends on how the thread is sorted.
  for (const title of all('h1 > a[href^="/topics/"]')) {
    const id = (title.getAttribute('href').match(/^\/topics\/(\d+)/) || [])[1];
    if (id) addSaveLink(title.parentElement, 'topic', id, title);
  }

  for (const post of all('li.news')) {
    const anchor = post.querySelector('a[name^="n"]');
    const id = (anchor && (anchor.getAttribute('name').match(/^n(\d+)$/) || [])[1])
      || (location.pathname.match(/^\/topics\/(\d+)/) || [])[1];
    const meta = post.querySelector('.meta');
    if (id && meta) addSaveLink(meta, 'topic', id, meta.querySelector('a.user'));
  }
}

function addSaveLink(meta, kind, id, after) {
  if (!meta || !after || meta.querySelector('a.panopticon-save')) return;
  const link = document.createElement('a');
  link.className = 'panopticon-save';
  link.href = `${SAVE_PAGE}?${kind}=${id}`;
  link.target = '_blank';
  link.rel = 'noopener';
  link.referrerPolicy = 'no-referrer';
  link.title = `Save this ${kind} to one of your Panopticon collections`;
  link.textContent = 'Save';
  after.after(link);
}

/**
 * Process all anchor links in a given root element
 * @param {HTMLElement|Document} root
 */
function processLinks(root) {
  const links = [...root.querySelectorAll('a[href]')];
  console.log(`[Panopticon Embedder] Found ${links.length} links`);

  for (const link of links) {
    console.log('[Panopticon Embedder] Checking link:', link.href);

    // Skip links inside .notes sections
    if (link.closest('.notes')) {
      console.log('[Panopticon Embedder] Skipping link in .notes section:', link.href);
      continue;
    }

    if (handleInstagramLinks(link)) continue;
    if (handleWebpLinks(link)) continue;
    if (handleAvifLinks(link)) continue;
    if (handleMp4Links(link)) continue;
    if (handleYoutubeShorts(link)) continue;
  }
}

function handleInstagramLinks(link) {
  const url = link.href;
  if (!url.includes('instagram.com/p/')) return false;

  const embed = document.createElement('iframe');
  embed.src = `https://www.instagram.com/p/${url.split('/p/')[1].split('/')[0]}/embed`;
  embed.width = "400";
  embed.height = "480";
  embed.style.border = "none";
  embed.loading = "lazy";
  embed.className = 'panopticon-embedder-frame';

  console.log('[Panopticon Embedder] Embedding Instagram:', url);
  link.replaceWith(embed);
  return true;
}

function handleWebpLinks(link) {
  const url = link.href;
  if (!url.endsWith('.webp')) return false;

  const img = document.createElement('img');
  img.src = url;
  img.style.maxWidth = '100%';
  img.style.display = 'block';
  img.style.margin = '1em 0';
  img.className = 'panopticon-embedder-frame';

  console.log('[Panopticon Embedder] Embedding WebP:', url);
  link.replaceWith(img);
  return true;
}

function handleMp4Links(link) {
  const url = link.href;
  if (!url.endsWith('.mp4')) return false;

  const video = document.createElement('video');
  video.src = url;
  video.controls = true;
  video.style.maxWidth = '100%';
  video.style.display = 'block';
  video.style.margin = '1em 0';
  video.className = 'panopticon-embedder-frame';

  console.log('[Panopticon Embedder] Embedding MP4:', url);
  link.replaceWith(video);
  return true;
}

function handleAvifLinks(link) {
  const url = link.href;
  if (!url.endsWith('.avif')) return false;

  const img = document.createElement('img');
  img.src = url;
  img.style.maxWidth = '100%';
  img.style.display = 'block';
  img.style.margin = '1em 0';
  img.className = 'panopticon-embedder-frame';

  console.log('[Panopticon Embedder] Embedding AVIF:', url);
  link.replaceWith(img);
  return true;
}

function handleYoutubeShorts(link) {
  const url = link.href;
  const match = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/);
  if (!match) return false;

  const videoId = match[1];
  const embed = document.createElement('iframe');
  embed.src = `https://www.youtube.com/embed/${videoId}`;
  embed.width = "560";
  embed.height = "315";
  embed.frameBorder = "0";
  embed.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
  embed.allowFullscreen = true;
  embed.style.display = 'block';
  embed.style.margin = '1em 0';
  embed.className = 'panopticon-embedder-frame';

  console.log('[Panopticon Embedder] Embedding YouTube Shorts:', url);
  link.replaceWith(embed);
  return true;
}
