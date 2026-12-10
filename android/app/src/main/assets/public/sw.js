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
define(['./workbox-43e44e5a'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "05396d3e8e8f32c9433de94f5778a91d"
  }, {
    "url": "pwa-512x512.png",
    "revision": "653946c27a8ee2c4f4c8af97662f8945"
  }, {
    "url": "pwa-192x192.png",
    "revision": "06b5240a8fe337ee9e1c268afe217133"
  }, {
    "url": "index.html",
    "revision": "a80a097409815bfc69941be49461514f"
  }, {
    "url": "icon.svg",
    "revision": "378c433cca4e3362914a68f3789baa4c"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "03aca9a084b09cbf1b60f55a6774dd63"
  }, {
    "url": "src/assets/images/map_sandstorm_thumb_1796377763685.jpg",
    "revision": "ba73539260d03f6f7681df587a0caa43"
  }, {
    "url": "src/assets/images/map_mirage_thumb_1796294759475.jpg",
    "revision": "c1d52365b202cfed055e3d6027bb52ea"
  }, {
    "url": "src/assets/images/map_kasbah_thumb_1796377767014.jpg",
    "revision": "7096ac9a68565c921982d1a02807b174"
  }, {
    "url": "src/assets/images/map_jade_ruins_thumb_1796377765890.jpg",
    "revision": "432d4648bcd47d5b2c5259a9b3da5e23"
  }, {
    "url": "src/assets/images/map_iceworld_thumb_1796290629852.jpg",
    "revision": "17891c479fb89640ee7060aeb6be2b9e"
  }, {
    "url": "src/assets/images/map_frostbite_thumb_1796377766210.jpg",
    "revision": "bbee6b6825f08f6f2b71113dbd6aac45"
  }, {
    "url": "src/assets/images/map_dust2_thumb_1796290629886.jpg",
    "revision": "fdea727cc7f1e3960c6d380dd75ea170"
  }, {
    "url": "src/assets/images/map_aztec_thumb_1796290629806.jpg",
    "revision": "4772fed989cda57820ae67690f93f054"
  }, {
    "url": "src/assets/images/hero_cs_mobile_1796290628946.jpg",
    "revision": "5d827bfac719a37fce507f91c2736e27"
  }, {
    "url": "src/assets/images/app_icon_cs_1796290630050.jpg",
    "revision": "7e51b0c538e5f782426e516fb47d6d08"
  }, {
    "url": "assets/map_terminal_thumb.svg",
    "revision": null
  }, {
    "url": "assets/map_hangar_nexus_thumb.svg",
    "revision": null
  }, {
    "url": "assets/map_dust2_classic_thumb.svg",
    "revision": null
  }, {
    "url": "assets/index-GiHSPjCc.js",
    "revision": null
  }, {
    "url": "assets/index-Cwlm2cK9.css",
    "revision": null
  }, {
    "url": "assets/maps/de_dust2.glb",
    "revision": null
  }, {
    "url": "assets/aistudio/maxresdefault_2dc8f39b.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1_unsil-2_302d2b8a.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1_unsil-1_302d2b8a.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1_silencer_on_bc0c9eef.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1_clipout_92b70329.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1_clipin_1f5165c8.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1_boltpull_2df3bf6e.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/m4a1-1_3ab705f8.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/is-1-6-dead-v0-iax4w2jess9d1_a149f8c7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/de_dust2_59c959b8.html",
    "revision": null
  }, {
    "url": "assets/aistudio/cs2-buy-menu-with-all-weapons-v0-p6m113gczoob1_01d0cdf4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/bombpl_38fc6541.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/bombdef_b86e5bcf.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/ak47_clipout_d38dfd63.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/ak47_clipin_eaab9edd.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/ak47-2_9b4441e4.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/ak47-1_9b4441e4.wav",
    "revision": null
  }, {
    "url": "assets/aistudio/a48d412d-42d7-459e-8636-0fd684d77f52_w960_r1_948605b6.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-163352_146f7716.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-161901_9cb58683.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-161535_c44c8fb6.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-160814_bdce30dc.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261205-172830_98f17bf5.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261205-165124_0fcf49db.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-191644_798f5d65.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-190412_6923114c.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-184608_d627c548.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-184212_88603683.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-183652_de8dcce7.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-182704_3150ffc3.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-180926_3e64e733.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-180252_9a0f255d.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-171115_398bbd7a.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261204-170542_94a227f4.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261203-192919_34456363.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/M4A1_CS16_3D_Preview_c09887f6.html",
    "revision": null
  }, {
    "url": "assets/aistudio/M4A1_CS16_3D_Preview-1_c09887f6.html",
    "revision": null
  }, {
    "url": "assets/aistudio/Chibi_T_3D__gaya_CS_1.6__f2933e72.html",
    "revision": null
  }, {
    "url": "assets/aistudio/Chibi_CT_3D_ab2116a9.html",
    "revision": null
  }, {
    "url": "assets/aistudio/AK47_CS16_3D_Preview_f22944df.html",
    "revision": null
  }, {
    "url": "assets/aistudio/1796393501950_7db06ef5.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/1796301929623_7f6f7ed6.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "03aca9a084b09cbf1b60f55a6774dd63"
  }, {
    "url": "icon.svg",
    "revision": "378c433cca4e3362914a68f3789baa4c"
  }, {
    "url": "pwa-192x192.png",
    "revision": "06b5240a8fe337ee9e1c268afe217133"
  }, {
    "url": "pwa-512x512.png",
    "revision": "653946c27a8ee2c4f4c8af97662f8945"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "05396d3e8e8f32c9433de94f5778a91d"
  }, {
    "url": "manifest.webmanifest",
    "revision": "9b96eded43b7bb745fd7b6fd34c09627"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api/, /^\/ws/]
  }));
  workbox.registerRoute(/^\/(api|ws)(\/|$)/i, new workbox.NetworkOnly(), 'GET');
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
