# Acordes Studio

PWA para explorar tonalidades, arreglar dos guitarras y consultar inversiones de piano. Conserva el Diseño v17 de Cinemático Studio v91, la rueda cromática de quintas y las fuentes Manrope, Inter e IBM Plex Mono servidas desde la propia app.

Elige una afinación y un acorde para consultar los diagramas. En **Dos guitarras** puedes cambiar la posición principal y comparar cada acompañamiento con la sonoridad conjunta. Al cambiar de acorde, el enlace desplegable indica si la segunda guitarra conserva notas comunes.

La caché v19 incluye la app, los módulos y las fuentes. Para actualizar una instalación v17, cierra las ventanas de Acordes que sigan abiertas y vuelve a abrirla. Las versiones posteriores muestran **Actualizar Acordes** cuando el nuevo contenido está listo. [Versión publicada](https://flinttgaverdale.github.io/acordes/)

## Desarrollo y pruebas

Sirve la raíz del proyecto mediante HTTP. GitHub Pages puede servir los mismos archivos estáticos sin compilación.

```sh
python3 -m http.server 4253
```

Con Node 24, Playwright y Chromium disponibles:

```sh
node --test --test-isolation=none tests/engine.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
ACORDES_TEST_URL=http://127.0.0.1:4253/ node tests/browser-smoke.cjs
ACORDES_TEST_URL=http://127.0.0.1:4253/ node tests/browser-arrangement.cjs
```

Las pruebas de navegador aceptan `ACORDES_CHROMIUM` para usar un Chromium existente, `ACORDES_AXE_SCRIPT` para cargar axe-core y `ACORDES_SCREENSHOTS` para guardar capturas. Con `ACORDES_V18_DIR` apuntando a un árbol de `3219b6e` se prueba la actualización a v19. Añade `ACORDES_V17_DIR` con un árbol de `54c2f24` para probar también el paso inicial desde v17.

El extractor se ejecuta con PyMuPDF, Pillow y Tesseract. El procedimiento, las cifras agregadas y los criterios de revisión están en el [informe técnico](docs/informe-motor-voicings.md).

La [auditoría de digitaciones](docs/perfeccionamiento-digitaciones.md) documenta la comparación con el motor anterior, la selección y la galería CGDGGD.
