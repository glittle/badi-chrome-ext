# Badíʿ Calendar Chrome Extension

[![Install now from the Chrome webstore.](https://developer.chrome.com/webstore/images/ChromeWebStore_BadgeWBorder_v2_206x58.png)
](https://chrome.google.com/webstore/detail/bad%C3%AD-calendar/egekinjjpolponbbfjimifpgfdmphomp)


### Development

The extension is built with [WXT](https://wxt.dev). One source tree produces Chrome, Edge, and Firefox packages. The popup and service worker stay plain JavaScript (no UI framework). Load the built folder, not the repository root.

```bash
npm install
npm run dev            # Chrome, with reload while you work
npm run dev:edge
npm run dev:firefox
npm run build          # .output/chrome-mv3, edge-mv3, and firefox-mv3
npm run build:chrome
npm run build:edge
npm run build:firefox
npm run zip            # store zips for Chrome and Edge in .output/
npm run zip:firefox    # builds, not published
npm test               # date conversion and a popup load check
```

Stylesheets are compiled from the Less files in `styles/` during dev, build, and zip. Do not commit the generated CSS. `extras/` (store listing text, old art sources) is not copied into the package. `MakeZip.cmd` is gone; `npm run zip` replaces it.

`npm run dev` is for working on the extension. Its manifest adds WXT's reload helpers and is not the store package. Use `npm run build` or `npm run zip` for that. Recent Chrome releases ignore `--load-extension`. If the dev window opens without the extension, load `.output/chrome-mv3-dev` from the extensions page, or point web-ext at Chromium.

Firefox release builds keep extension service workers locked off (Nightly only), so the Firefox manifest uses `background.scripts` with the same files the Chrome service worker loads. Publishing to Firefox is deferred. `npm run zip:firefox` writes `.output/badi-calendar-<version>-firefox.zip` and, because WXT builds a sources archive for Firefox, `.output/badi-calendar-<version>-sources.zip`. Nothing is uploaded to addons.mozilla.org.

The Firefox manifest sets `browser_specific_settings.gecko.id` to `badi-calendar@glittle.org` (strict minimum 121). No older manifest in this repository contains a gecko id, and the public addons.mozilla.org download for the `wondrous-calendar` listing did not return an xpi, so this id is the unsigned testing id already in the WXT config. It is not confirmed as the id previously used on addons.mozilla.org. Chrome and Edge do not get a gecko id, so existing installs keep their extension id, permissions, `_locales`, and storage keys. The shared scripts treat Firefox as Firefox (store links and the `body.Firefox` rules) and treat Chrome and Edge as Chrome.

### To be done

* Do you have ideas or suggestions? Please let me know.
* Feel free to make a Pull Request with improvements!

### Current Features

* See http://bit.ly/BadiChrome

### Who do I talk to?

* Glen Little
