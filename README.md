# Sticker Factory

**English** · [Español](README.es.md)

Turn a photo into a sticker, right in your browser. Cut out a face with AI, add hats, glasses and text, choose a border, and export it for WhatsApp or for printing.

There is no server: photos are processed on your own device and are never uploaded.

## Features

- **AI cutout.** Removes the background, with a brush to erase or restore details by hand. Transparent PNGs are used as they are.
- **24 accessories.** Hats, crowns, glasses with adjustable lens opacity, bows, balloons, text and more, with editable colors and texts. You can also add your own PNGs.
- **Borders and backgrounds.** Silhouette or circle, with ten decorations (confetti, flowers, stars, sparkles…) and several color palettes.
- **Export.** PNG at 300 dpi in the size you choose, or a 512×512 WebP for WhatsApp.
- **Printable sheets.** Arrange several stickers on an A4 or Letter page and download it as PDF or PNG, with an optional cut line.
- **Collection.** Save stickers in high resolution, edit them again later, and export or import the whole collection as a single file.
- **English and Spanish.** The app follows your browser language, and uses English if neither one is set.

## Getting started

You need Node.js 20.19+ or 22.12+.

```bash
git clone https://github.com/nachodd/StickerFactory.git
cd StickerFactory
npm install
npm run dev
```

Then open the address shown in the terminal, usually <http://localhost:5173>.

To create a production build in `dist/`:

```bash
npm run build
```

## Good to know

- **The first cutout takes longer.** The AI model (about 40 MB) is downloaded once and then cached by the browser.
- **Your collection lives in your browser** (IndexedDB). It is tied to that browser and that exact address, including the port, and clearing the site data deletes it. Use **My collection → Export** to keep a backup.
- **Printing.** Choose “Actual size / 100%” in the print dialog so the measurements are exact.

## Adding a language

1. Copy `src/i18n/en.tsx` to a new file, for example `pt.tsx`, declare it as `export const pt: Messages`, and translate the texts.
2. Add it to `MESSAGES` in `src/i18n/index.ts`.

TypeScript reports any missing text when you build.

## Built with

React, TypeScript, Vite, [Konva](https://konvajs.org/), [jsPDF](https://github.com/parallax/jsPDF) and [@imgly/background-removal](https://github.com/imgly/background-removal-js), which has its own license (AGPL).
