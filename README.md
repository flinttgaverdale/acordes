# Acordes

Acordes es una PWA para explorar tonalidades, digitaciones de guitarra e inversiones de piano. Comparte la paleta oscura de Cinemático Studio. Manrope, Inter e IBM Plex Mono se sirven con la app y sus licencias SIL OFL se incluyen en `assets/fonts/`.

La caché v15 instala los estilos, las fuentes y los instrumentos como un conjunto. Cierra las pestañas antiguas para que se active la actualización. En Android, abre la web en el navegador y usa la opción de instalar la aplicación. [Abrir Acordes](https://flinttgaverdale.github.io/acordes/)

## Descarga

[ZIP de Acordes v15](downloads/Acordes-Web-v15.zip) · [Suma SHA-256](downloads/SHA256SUMS-Acordes-v15.txt)

## Verificación

Con Playwright y Chromium disponibles, sirve la raíz con `python3 -m http.server 4253` y ejecuta `node tests/browser-smoke.cjs`. La prueba recorre guitarra individual, dúo, conducción de voces y piano en cuatro tamaños, además de comprobar el foco del círculo, los selectores, la carga sin conexión y la conservación de la caché de Cinemático. Puedes indicar un archivo local de axe-core con `ACORDES_AXE_SCRIPT` para medir accesibilidad.

Guitarra y piano conservan sus acordes admitidos. Al pasar de una digitación de guitarra a un tipo que el piano no admite, el selector muestra un valor compatible y conserva la fundamental.

## Vuelta atrás

`fbfa2dd` conserva la versión anterior. Para restaurar la interfaz en un commit nuevo, usa la caché v16 con el mecanismo de limpieza de v15, limitado a Acordes. La versión anterior limpiaba todas las cachés del origen compartido.
