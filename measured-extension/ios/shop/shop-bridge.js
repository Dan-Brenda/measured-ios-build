/**
 * Phase 400: the Shop tab's stand-in for the extension's own messaging and
 * storage, so the extension's files run in the app as they run in Safari.
 *
 * The Shop tab runs the Safari extension's own files, read from the extension
 * inside the app (one engine, no copies): its page scripts in the store page,
 * in an isolated world of their own, and popup.html in the card's sheet.
 * Neither place has the browser's extension API, so this file gives each one
 * the calls the extension makes there, and the app (ios/App/ShopBridge.swift)
 * carries them between the two:
 *
 *   in the store page (role 'page'): chrome.runtime.onMessage and onConnect
 *   (the popup's questions), chrome.runtime.getURL with fetch of the
 *   extension's own brands.json, chrome.storage.local and session;
 *   in the card (role 'popup'): chrome.tabs.query, get, connect, sendMessage
 *   and create, chrome.scripting.executeScript, chrome.runtime.getManifest,
 *   chrome.storage.local and session, and (Phase 418) window.close, which
 *   closes the card's sheet or popover after "Show me on the page".
 *
 * Callbacks and promises both work, and chrome.runtime.lastError is set while a
 * callback runs, as the extension uses them. getURL answers with a
 * safari-web-extension: address, so src/browserCompat.js lays the card out as
 * Safari's own sheet: the phone sheet on iPhone, the popover's card on iPad.
 * Nothing here reads the page. It only carries what the extension's files ask.
 *
 * The app puts `var __measuredShopSetup = {...}` in front of this file: the
 * role, and for the card the extension's manifest. Plain script, no module;
 * exports for ios/shopBridge.test.js.
 */
(function () {
  'use strict';
  const root = typeof globalThis !== 'undefined' ? globalThis : this;
  if (root.__measuredShop) return;
  const setup = root.__measuredShopSetup || {};
  const ROLE = setup.role === 'popup' ? 'popup' : 'page';
  const HANDLER = ROLE === 'popup' ? 'measuredPopup' : 'measuredShop';
  const APP_BASE = 'safari-web-extension://measuredsize-app/';
  // Phase 419: the stand-in for Safari's own extension (below) gives the card an address of its own.
  const BASE = ROLE === 'popup' && /^safari-web-extension:\/\/[a-z0-9-]+\/$/.test(String(setup.base || '')) ? setup.base : APP_BASE;
  const NO_RECEIVER = 'Could not establish connection. Receiving end does not exist.';
  const NO_RESPONSE = 'The message port closed before a response was received.';
  const raise = (err) => setTimeout(() => { throw err; });

  function native(body) {
    try {
      const post = setup.post || root.webkit.messageHandlers[HANDLER].postMessage.bind(root.webkit.messageHandlers[HANDLER]);
      return Promise.resolve(post(body));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // chrome.runtime.lastError is set only while a callback runs, as in the browser.
  function callback(fn, error, ...args) {
    if (typeof fn !== 'function') return;
    runtime.lastError = error ? { message: String((error && error.message) || error) } : undefined;
    try {
      fn(...args);
    } catch (err) {
      raise(err);
    } finally {
      runtime.lastError = undefined;
    }
  }

  // One call: answered by callback when given one, by promise otherwise.
  function api(promise, cb, map) {
    const mapped = promise.then((value) => (map ? map(value) : value));
    if (typeof cb !== 'function') return mapped;
    mapped.then((value) => callback(cb, null, value), (err) => callback(cb, err));
    return undefined;
  }

  function event() {
    const listeners = [];
    return {
      listeners,
      addListener(fn) { if (typeof fn === 'function' && !listeners.includes(fn)) listeners.push(fn); },
      removeListener(fn) { const at = listeners.indexOf(fn); if (at >= 0) listeners.splice(at, 1); },
      hasListener(fn) { return listeners.includes(fn); },
      hasListeners() { return listeners.length > 0; },
    };
  }

  // Values cross to the app as JSON text, one per key, and come back the same way.
  function storageArea(area) {
    const call = (action, extra) => native(Object.assign({ op: 'storage', area, action }, extra));
    return {
      get(keys, cb) {
        if (typeof keys === 'function') { cb = keys; keys = null; }
        let names = null;
        let defaults = {};
        if (typeof keys === 'string') names = [keys];
        else if (Array.isArray(keys)) names = keys.map(String);
        else if (keys && typeof keys === 'object') { defaults = keys; names = Object.keys(keys); }
        return api(call('get', names ? { keys: names } : {}), cb, (found) => {
          const out = {};
          Object.keys(defaults).forEach((key) => { out[key] = defaults[key]; });
          Object.keys(found || {}).forEach((key) => { out[key] = JSON.parse(found[key]); });
          return out;
        });
      },
      set(items, cb) {
        const encoded = {};
        Object.keys(items || {}).forEach((key) => { if (items[key] !== undefined) encoded[key] = JSON.stringify(items[key]); });
        return api(call('set', { items: encoded }), cb, () => undefined);
      },
      remove(keys, cb) {
        return api(call('remove', { keys: [].concat(keys).map(String) }), cb, () => undefined);
      },
      clear(cb) {
        return api(call('clear'), cb, () => undefined);
      },
    };
  }

  // A port. The popup's end and the page's end are each one of these, joined by the app.
  const ports = new Map();
  function makePort(id, name, sender) {
    const port = {
      name,
      sender,
      onMessage: event(),
      onDisconnect: event(),
      postMessage(message) {
        if (!ports.has(id)) throw new Error('Attempting to use a disconnected port object');
        native({ op: 'port.post', portId: id, message: JSON.stringify(message) }).catch(() => {});
      },
      disconnect() {
        if (!ports.delete(id)) return;
        native({ op: 'port.disconnect', portId: id }).catch(() => {});
      },
    };
    ports.set(id, port);
    return port;
  }
  function deliverToPort(id, json) {
    const port = ports.get(id);
    if (!port) return false;
    const message = JSON.parse(json);
    port.onMessage.listeners.slice().forEach((fn) => {
      try { fn(message, port); } catch (err) { raise(err); }
    });
    return true;
  }
  function dropPort(id, error) {
    const port = ports.get(id);
    if (!port) return false;
    ports.delete(id);
    port.onDisconnect.listeners.slice().forEach((fn) => callback(fn, error || null, port));
    return true;
  }
  const dropAll = (error) => { Array.from(ports.keys()).forEach((id) => dropPort(id, error)); };

  const runtime = {
    id: 'measuredsize-app',
    lastError: undefined,
    getURL(file) { return BASE + String(file || '').replace(/^\/+/, ''); },
    getManifest() { return JSON.parse(JSON.stringify(setup.manifest || {})); },
    onMessage: event(),
    onConnect: event(),
  };
  // Phase 419: the UI tests' stand-in for Safari's own extension (ios/App/SharingProbe.swift, Debug builds only)
  // runs the card at an address of its own, so src/browserCompat.js takes it for Safari's extension, not the Shop
  // tab, and answers chrome.runtime.sendNativeMessage as the extension's handler does. The Shop tab's card has neither.
  if (ROLE === 'popup' && setup.nativeMessaging === true) {
    runtime.sendNativeMessage = (application, message, cb) => api(native({ op: 'native', message }), cb);
  }
  const chromeApi = { runtime, storage: { local: storageArea('local'), session: storageArea('session') } };
  const sender = { id: runtime.id, url: `${BASE}popup.html` };
  let exported;

  if (ROLE === 'page') {
    // The extension's own files, fetched as fetch(chrome.runtime.getURL(...));
    // any other address is the page's own fetch, untouched.
    const pageFetch = root.fetch;
    root.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : String((input && input.url) || input || '');
      if (url.startsWith(BASE)) {
        const file = url.slice(BASE.length).split(/[?#]/)[0];
        return native({ op: 'file', path: file }).then(
          (text) => new Response(text, { status: 200, headers: { 'Content-Type': /\.json$/.test(file) ? 'application/json' : 'text/plain' } }),
          () => { throw new TypeError('Failed to fetch'); },
        );
      }
      return pageFetch.call(root, input, init);
    };

    exported = {
      role: ROLE,
      // The popup's chrome.tabs.sendMessage: every listener is asked, as in the
      // browser, and the first sendResponse answers. JSON text both ways.
      dispatch(json) {
        const message = JSON.parse(json);
        const listeners = runtime.onMessage.listeners.slice();
        if (!listeners.length) return Promise.reject(new Error(NO_RECEIVER));
        return new Promise((resolve, reject) => {
          let answered = false;
          let waiting = false;
          const sendResponse = (response) => {
            if (answered) return;
            answered = true;
            resolve(JSON.stringify({ response }));
          };
          listeners.forEach((fn) => {
            let kept;
            try { kept = fn(message, sender, sendResponse); } catch (err) { raise(err); }
            if (kept === true) waiting = true;
          });
          if (!answered && !waiting) reject(new Error(NO_RESPONSE));
        });
      },
      // The popup's chrome.tabs.connect: true when a listener took the port.
      connect(portId, name) {
        const listeners = runtime.onConnect.listeners.slice();
        if (!listeners.length) return false;
        const port = makePort(portId, name, sender);
        listeners.forEach((fn) => {
          try { fn(port); } catch (err) { raise(err); }
        });
        return true;
      },
      portMessage: deliverToPort,
      portDisconnect: (id) => dropPort(id, null),
      disconnectAll: () => dropAll(null),
    };
  } else {
    let nextPort = 1;
    const tabs = {
      query(queryInfo, cb) {
        return api(native({ op: 'tab' }), cb, (tab) => (tab && tab.url ? [tab] : []));
      },
      get(tabId, cb) {
        return api(native({ op: 'tab' }).then((tab) => {
          if (!tab || tab.id !== tabId) throw new Error(`No tab with id: ${tabId}.`);
          return tab;
        }), cb);
      },
      connect(tabId, info) {
        const id = `popup-${Date.now().toString(36)}-${nextPort++}`;
        const port = makePort(id, String((info && info.name) || ''), undefined);
        native({ op: 'connect', portId: id, name: port.name }).then(
          (connected) => { if (!connected) dropPort(id, NO_RECEIVER); },
          () => dropPort(id, NO_RECEIVER),
        );
        return port;
      },
      sendMessage(tabId, message, options, cb) {
        if (typeof options === 'function') cb = options;
        return api(native({ op: 'sendMessage', message: JSON.stringify(message) }), cb, (json) => JSON.parse(json).response);
      },
      create(props, cb) {
        const url = String((props && props.url) || '');
        return api(native({ op: 'open', url }), cb, () => ({ id: 2, url }));
      },
    };
    const scripting = {
      executeScript(details) {
        if (details && typeof details.func === 'function') {
          return native({ op: 'execute', func: details.func.toString(), args: JSON.stringify(details.args || []) })
            .then((json) => [{ frameId: 0, result: JSON.parse(json).result }]);
        }
        if (details && Array.isArray(details.files)) {
          // Phase 450: a file for the page's own world (src/pageScripts.js ensurePageWorldScripts()).
          const world = details.world === 'MAIN' ? { world: 'MAIN' } : {};
          return native({ op: 'inject', files: details.files.map(String), ...world }).then(() => [{ frameId: 0, result: undefined }]);
        }
        return Promise.reject(new Error('executeScript needs func or files'));
      },
    };
    chromeApi.tabs = tabs;
    chromeApi.scripting = scripting;
    // Phase 418: the card closes itself as a popup does (popup.js, after "Show me
    // on the page"); in the app that is its sheet or popover closing.
    root.close = () => { native({ op: 'close' }).catch(() => {}); };
    // Phase 469: the card's messages about Saved bras (src/savedBras.js savedAppAsk()), answered by the app as
    // Safari's extension's handler answers them. Not for the stand-in for Safari, which sends them as Safari does.
    if (BASE === APP_BASE) root.__measuredShopSaved = (message) => native({ op: 'saved', message });
    // Phase 470 (Dan's addendum): her shape, the app's one record (src/shapeGuide.js). Not for the stand-in for Safari either.
    if (BASE === APP_BASE) root.__measuredShopShape = (message) => native({ op: 'shape', message });
    exported = {
      role: ROLE,
      portMessage: deliverToPort,
      portDisconnect: (id, error) => dropPort(id, error || null),
      disconnectAll: (error) => dropAll(error || null),
    };
  }

  root.chrome = chromeApi;
  root.__measuredShop = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = { BASE, NO_RECEIVER, NO_RESPONSE };
})();
