<p align="center">
<a href="https://barassistant.app" target="_blank">
  <picture>
      <source media="(prefers-color-scheme: dark)" srcset="art/logo_dark.png">
      <source media="(prefers-color-scheme: light)" srcset="art/logo.png">
      <img src="art/logo.png" width="450" alt="Logo" />
  </picture>
</a>
</p>

<p align="center">
    <a href="https://hub.docker.com/r/barassistant/salt-rim"><img src="https://img.shields.io/docker/v/barassistant/salt-rim?style=for-the-badge&sort=semver" alt="Docker image"></a>
    <img src="https://img.shields.io/github/license/karlomikus/vue-salt-rim?style=for-the-badge" alt="License">
    <img src="https://img.shields.io/github/actions/workflow/status/karlomikus/vue-salt-rim/build-image.yml?style=for-the-badge" alt="Build">
    <img src="https://img.shields.io/docker/pulls/barassistant/salt-rim?style=for-the-badge" alt="Pulls">
</p>

# 🍹 Salt Rim - Bar Assistant Web Client

Salt Rim is a web client used for connecting to your [Bar Assistant](https://github.com/karlomikus/bar-assistant) server. It's made with Vue 3 and it builds to a static webpage that can be easily hosted anywhere.

<p align="center">
    <a href="https://demo.barassistant.app" target="_blank">Click here to view frontend demo.</a>
    <br>
    <a href="https://demo.barassistant.app/bar/docs" target="_blank">Click here to view API demo.</a>
    <br>
    <strong>Email:</strong> admin@example.com &middot; <strong>Password:</strong> password
</p>

<p align="center">
    <picture>
      <img src="./art/herov4.png" alt="Landing image" />
    </picture>
</p>

## Features

* **Always up-to-date:** Syncs with the latest Bar Assistant features.
* **Multi-platform:** Works seamlessly on both desktop and mobile devices.
* **Instant search:** Find recipes fast with powerful filtering.
* **Smart tools:** Manage shopping lists, calculate recipe costs, and scale batches with ease.
* **Customizable:** Supports multiple measurement units, dark theme, and on-the-fly language changes.
* **Sharing & organization:** Create personal recipe collections, and easily copy and share recipes.
* **Importing:** Review and import scraped recipe data before adding it to your collection.
* **QR codes:** Generate QR codes for your cocktail menus instantly.
* **PWA-ready:** Install it as a **Progressive Web App** for an app-like experience.

## Documentation

[Official documentation is available here.](https://bar-assistant.github.io/docs/)

## Docker installation

Once you have your BA api instance running, you just need to set `API_URL` env variable:

``` bash
$ docker run -d \
    --name salt-rim \
    -e API_URL=http://your-bar-assistant-url \
    -e MEILISEARCH_URL=http://your-meilisearch-url \
    -p 8080:8080 \
    barassistant/salt-rim
```

[For a complete docker compose setup click here](https://github.com/bar-assistant/docker/).

## Manual installation

*This steps will build Salt Rim into a static webpage.*

1. Clone this repository. From its root, check out the starter knowledge used by the recipe catalog and Academy.

```bash
git clone --depth 1 --filter=blob:none --sparse --branch v5 https://github.com/bar-assistant/data.git resources/data
git -C resources/data sparse-checkout set knowledge
```

2. Install the dependencies

``` bash
$ bun install
```

3. Add configuration

Create a new config file in `public/config.js`, with the following content

``` js
window.srConfig = {};
window.srConfig.API_URL = "$API_URL"; // Your API URL: https://api.example.com/
window.srConfig.MEILISEARCH_URL = "$MEILISEARCH_URL"; // Your search engine URL: https://search.example.com/
window.srConfig.DEFAULT_LOCALE = "en-US";
window.srConfig.MAILS_ENABLED = false;
window.srConfig.ALLOW_REGISTRATION = true;
```

4. Run the build commands

``` bash
$ bun run build
```

This will create a `dist/` folder with ready to use static files.

5. Or run a dev server with the following command

``` bash
$ bun run dev
```

## Contributing

Fork the respository, follow manual installation steps and make your changes. Issues and PR's are appreciated.

This project is tested with BrowserStack.

### Internationalization

You can use Crowdin Bar Assistant project, and this will automaticall pull new languages.

<a title="Crowdin" target="_blank" href="https://crowdin.com/project/bar-assistant"><img src="https://badges.crowdin.net/bar-assistant/localized.svg"></a>

### Catalog and Academy checks

Salt Rim uses the same [starter knowledge](https://github.com/bar-assistant/data/tree/v5/knowledge) as the API. Only the `knowledge/` directory is needed for the client. The Docker build argument `BAR_ASSISTANT_DATA` accepts a Git URL ending in `#<ref>:knowledge`. Use the same data revision for both builds. The client bundles its catalog assets and makes no runtime requests to GitHub.

Run `bun run type-check`, `bun run test:unit --run` and `bun run build` after installing dependencies. The language checks are `node scripts/audit-ui.mjs` and `node scripts/audit-content.mjs`.

For browser checks, use a disposable local installation with registration enabled, `DEFAULT_LOCALE=zh-CN` and same-origin routes for `/bar` and `/search`. Set `BAR_TEST_URL` to its origin including the port. The tests create users, bars, recipes and inventory. Use Node.js 24 and a Playwright Chromium installation, or set `BAR_BROWSER=chrome` to use Chrome.

```sh
bunx playwright test --config playwright.config.ts
node tests/languages.e2e.ts
node tests/academy-settings.e2e.ts
```

The Academy demonstrations and bar studio use [Three.js](public/licenses/three.txt). The models and sound effects are generated at runtime. The counter textures can be regenerated with `scripts/bake-counter.mjs`. The home page still life is an AI-generated illustration. The application does not require an image generation service.

## License

Salt Rim is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
