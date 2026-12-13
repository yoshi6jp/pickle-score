# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Deploying to GitHub Pages

The `Deploy to GitHub Pages` workflow builds the app and deploys it whenever changes are pushed to `main`. To enable it, open the repository's **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. Open the published app: [Pickleball Score](https://yoshi6jp.github.io/pickle-score/).

## Tablet and offline use

Open the app once while online and wait for it to finish loading so its app files can be cached. After that, the app can be reopened without a connection. New releases are applied automatically when the device is online.

- **iPad:** Open the app in Safari, tap **Share**, then **Add to Home Screen**.
- **Android tablet:** Open the app in Chrome and choose **Install app** or **Add to Home screen** from the browser menu.

The current match and undo history are saved only in that browser on that device. They are restored after a reload, but are not synced to other devices; clearing browser data removes them. Score announcements use the device's speech feature, so offline voice availability depends on its installed voices.

Use **SHARE** in the top bar to share the app link, or the current score, serving team and court during a match, through the device's share menu. This requires a supported browser and HTTPS; if unavailable, the button is disabled.

The **SCREEN ON** setting uses the [Screen Wake Lock API](https://developer.mozilla.org/ja/docs/Web/API/Screen_Wake_Lock_API) to prevent the display from dimming while Pickleball Score is visible. It is off by default, and the preference is saved on the device. Browsers may release the lock when the app is hidden or due to power-saving policies; it is requested again when the app becomes visible. The setting turns off automatically when a match ends. This feature requires a supported browser and a secure context (HTTPS).
