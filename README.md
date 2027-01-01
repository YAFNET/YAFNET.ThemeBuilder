# YAF.NET Theme Builder

Create a theme for [YetAnotherForum.NET](https://github.com/YAFNET/YAFNET) in the browser:
**<https://yafnet.github.io/YAFNET.ThemeBuilder/>**

* Start from one of the themes of YAF.NET and change the colors, corners, borders, shadows and fonts.
* See real forum pages in light and dark mode while you change them.
* Get a list of the texts that are hard to read (WCAG contrast).
* Download the theme as ZIP file, with preview images, mail templates and a mirrored style sheet for right-to-left languages. Upload it in **Admin > Settings > Themes** of your forum (from YAF.NET 4.2.4), or unpack it into `wwwroot/css/themes`.
* Open a downloaded theme again to change it.

Everything runs in the browser, nothing is uploaded. The mail templates are the ones of the theme you started from.

## How it works

The styles come from the npm package [`@yafnet/theme-kit`](https://www.npmjs.com/package/@yafnet/theme-kit), so a theme is built from the same sources as with the theme kit. Sass runs in a web worker and builds the complete style sheet after each change.

The changed variables are written before the variables of the theme, which are all `!default`. They are in `_variables.scss` of the ZIP file, to continue with the theme kit. The settings are in `package.json`, to open the theme in the builder again.

## Development

Requires Node.js 22 or later.

```bash
npm ci
npm run dev
npm test
npm run build
```

A push to `master` publishes the site to GitHub Pages.

### Update to a new forum version

After the theme kit of a new YAF.NET version is published on npm:

```bash
npm run update
```

It adds the latest theme kit, builds all its themes as a test and updates the pages of the preview. Commit and push the changes to publish them. It can be run again after an error.

The pages are saved from the source of YAF.NET, which must be checked out in the same version, in a folder next to this repository or in the folder of the `YAFNET_DIR` environment variable. Docker (running) and the .NET SDK are required. `npm run update` is not `npm update`, which updates the npm packages.

The two steps can also be run on their own:

### Add a forum version

```bash
npm run add-version
```

It adds the latest theme kit (or a certain one: `npm run add-version -- 4.2.4`) and builds all its themes as a test. Commit and push the change to publish it. To remove an old version: `npm uninstall theme-kit-4.2.3`.

The builder offers every theme kit in `package.json`, the newest one is selected. The tests build all themes of each version.

### Update the pages of the preview

The pages in `public/preview` are saved from a demo forum by the mockup generator of YAF.NET (needs Docker):

```bash
# in the folder yafsrc of YAF.NET
YAF_MOCKUP_PAGES=/path/to/an/existing/folder dotnet test Tests/YAFNET.Tests.UITests --filter Category=Mockup

# in this repository
node scripts/import-preview.mjs /path/to/an/existing/folder
```

`components.html` is written by hand.

## License

[Apache License 2.0](LICENSE.md), see [NOTICE](NOTICE) for the third-party components.
