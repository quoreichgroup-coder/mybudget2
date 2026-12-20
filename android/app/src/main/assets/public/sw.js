/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "9173c21359ce679e219683e98de44c11"
  }, {
    "url": "pwa-512x512.png",
    "revision": "694003139b95ae8b20bdc46c86090835"
  }, {
    "url": "pwa-192x192.png",
    "revision": "49605325c82474bffa4558484fe4e536"
  }, {
    "url": "index.html",
    "revision": "fc84e92cbcbb0dd7d1b08b659ff27574"
  }, {
    "url": "icon.svg",
    "revision": "3cc3814bf7c9c89a8c73c2d57b0dff8c"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "34986118efde1769081215775cf7716f"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-Dl_DZoUm.js",
    "revision": null
  }, {
    "url": "assets/react-vendor-BFAWoHvX.js",
    "revision": null
  }, {
    "url": "assets/index-CihEBOpk.js",
    "revision": null
  }, {
    "url": "assets/index-BMhEbcSJ.css",
    "revision": null
  }, {
    "url": "assets/firebase-Zacw8uZv.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "34986118efde1769081215775cf7716f"
  }, {
    "url": "icon.svg",
    "revision": "3cc3814bf7c9c89a8c73c2d57b0dff8c"
  }, {
    "url": "pwa-192x192.png",
    "revision": "49605325c82474bffa4558484fe4e536"
  }, {
    "url": "pwa-512x512.png",
    "revision": "694003139b95ae8b20bdc46c86090835"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9173c21359ce679e219683e98de44c11"
  }, {
    "url": "manifest.webmanifest",
    "revision": "94506679ab390ea5693a4a4bee83ec2b"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/__/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
