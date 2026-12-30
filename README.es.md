# Fábrica de Stickers

[English](README.md) · **Español**

Convertí una foto en un sticker, directo en tu navegador. Recortá una cara con IA, sumale gorros, anteojos y texto, elegí un borde y exportalo para WhatsApp o para imprimir.

No hay servidor: las fotos se procesan en tu propio dispositivo y nunca se suben a ningún lado.

## Qué hace

- **Recorte con IA.** Quita el fondo, con un pincel para borrar o restaurar detalles a mano. Los PNG transparentes se usan tal cual.
- **24 accesorios.** Gorros, coronas, anteojos con opacidad de vidrio ajustable, moños, globos, texto y más, con colores y textos editables. También podés sumar tus propios PNG.
- **Bordes y fondos.** Silueta o círculo, con diez decoraciones (confeti, flores, estrellas, destellos…) y varias paletas de colores.
- **Exportación.** PNG a 300 dpi en el tamaño que elijas, o WebP de 512×512 para WhatsApp.
- **Hojas para imprimir.** Acomodá varios stickers en una hoja A4 o Carta y descargala en PDF o PNG, con línea de corte opcional.
- **Colección.** Guardá los stickers en alta resolución, volvé a editarlos cuando quieras, y exportá o importá toda la colección en un solo archivo.
- **Inglés y español.** La app sigue el idioma de tu navegador, y usa inglés si no está configurado ninguno de los dos.

## Cómo usarla

Necesitás Node.js 20.19+ o 22.12+.

```bash
git clone https://github.com/nachodd/StickerFactory.git
cd StickerFactory
npm install
npm run dev
```

Después abrí la dirección que aparece en la terminal, normalmente <http://localhost:5173>.

Para generar la versión de producción en `dist/`:

```bash
npm run build
```

## Para tener en cuenta

- **El primer recorte tarda más.** El modelo de IA (unos 40 MB) se descarga una sola vez y queda en la caché del navegador.
- **Tu colección vive en tu navegador** (IndexedDB). Está atada a ese navegador y a esa dirección exacta, puerto incluido, y se borra si limpiás los datos del sitio. Usá **Mi colección → Exportar** para tener un respaldo.
- **Al imprimir**, elegí “Tamaño real / 100%” para que las medidas sean exactas.

## Agregar un idioma

1. Copiá `src/i18n/en.tsx` a un archivo nuevo, por ejemplo `pt.tsx`, declaralo como `export const pt: Messages` y traducí los textos.
2. Sumalo a `MESSAGES` en `src/i18n/index.ts`.

TypeScript avisa al compilar si falta algún texto.

## Hecho con

React, TypeScript, Vite, [Konva](https://konvajs.org/), [jsPDF](https://github.com/parallax/jsPDF) y [@imgly/background-removal](https://github.com/imgly/background-removal-js), que tiene su propia licencia (AGPL).
