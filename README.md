# Acordes Studio

PWA para explorar tonalidades, arreglar dos guitarras y consultar inversiones de piano. Comparte la identidad visual Senda 2 de SendaHarmonic, con portada inicial, con rueda cromática de quintas y fuentes Manrope, Inter e IBM Plex Mono servidas desde la propia app.

Elige una afinación y un acorde para consultar los diagramas. En **Dos guitarras** puedes cambiar la posición principal y comparar cada acompañamiento con la sonoridad conjunta. Al cambiar de acorde, el enlace desplegable indica si la segunda guitarra conserva notas comunes.

En móvil, toca **Tonalidad** para abrir la rueda. La estrella guarda una consulta por acorde y afinación. **Favoritos** permite volver a una consulta o transferir la lista con un JSON local. La importación suma las entradas nuevas a la lista existente.

La caché v21 incluye la app, los módulos y las fuentes. Para actualizar una instalación v17, cierra las ventanas de Acordes que sigan abiertas y vuelve a abrirla. Las versiones posteriores muestran **Actualizar Acordes** cuando el nuevo contenido está listo. También puedes abrir [la página de actualización](https://flinttgaverdale.github.io/acordes/actualizar.html). La portada abre siempre primero; regresar a ella conserva la consulta de la sesión. [Versión publicada](https://flinttgaverdale.github.io/acordes/)

## Desarrollo y pruebas

Sirve la raíz del proyecto mediante HTTP. GitHub Pages puede servir los mismos archivos estáticos sin compilación.

```sh
python3 -m http.server 4253
```

Con Node 24, Playwright y Chromium disponibles:

```sh
node --test --test-isolation=none tests/engine.test.mjs tests/favorites.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
ACORDES_TEST_URL=http://127.0.0.1:4253/ node tests/browser-smoke.cjs
ACORDES_TEST_URL=http://127.0.0.1:4253/ node tests/browser-arrangement.cjs
```

Las pruebas de navegador aceptan `ACORDES_CHROMIUM` para usar un Chromium existente, `ACORDES_AXE_SCRIPT` para cargar axe-core y `ACORDES_SCREENSHOTS` para guardar capturas. Con `ACORDES_V20_DIR` apuntando a un árbol de `cb1bf12` se prueba la actualización a v21 desde una PWA instalada. Para probar también v19, usa `ACORDES_V19_DIR` apuntando a `9f270f0`. Añade `ACORDES_V17_DIR` y `ACORDES_V18_DIR` con árboles de `54c2f24` y `3219b6e` para probar toda la cadena desde v17.

El extractor se ejecuta con PyMuPDF, Pillow y Tesseract. El procedimiento, las cifras agregadas y los criterios de revisión están en el [informe técnico](docs/informe-motor-voicings.md).

La [auditoría de digitaciones](docs/perfeccionamiento-digitaciones.md) documenta la comparación con el motor anterior, la selección y la galería CGDGGD.

La [nota de pulido y validación](docs/pulido-personal-v94.md) registra la referencia visual y el alcance de las pruebas.
