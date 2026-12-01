# Pulido para uso personal

Este cambio parte de `9f270f0` (PR #4), sobre `3219b6e` (PR #3). La referencia visual se tomó de `main` de Cinemático Studio en `cbcdb51021447747a59b62635c9d95aa92ae75e4`, Diseño v94. Se comprobaron los seis binarios de Manrope, Inter e IBM Plex Mono mediante comparación byte a byte. Acordes conserva sus fuentes locales. [Cinemático Studio v94](https://github.com/flinttgaverdale/cinematico/blob/cbcdb51021447747a59b62635c9d95aa92ae75e4/studio.css)

La interfaz usa el fondo y los degradados de Cinemático, su rueda cromática, el violeta de referencia, el naranja de acción, la menta de propuestas y el azul de análisis. El naranja señala los puntos de la guitarra principal y la menta distingue el acompañamiento. La tonalidad se pliega al inicio en pantallas estrechas para que los primeros diagramas queden en la primera pantalla. En escritorio, afinación, círculo y acorde forman una columna de consulta.

El motor mantiene las cinco afinaciones y el mismo ranking. Muestra hasta cuatro posiciones principales y hasta cuatro alternativas en modo dúo. La segunda guitarra sigue indicando el acorde que resulta al combinarse con la principal. El enlace con el acorde anterior permanece plegable y aparece cuando existe contexto.

## Favoritos

La estrella guarda el acorde seleccionado y su afinación. La lista se guarda en el navegador y puede exportarse e importarse como JSON. La importación valida afinaciones, raíces y tipos, y agrega las consultas que falten. Para quitar una consulta, ábrela y pulsa de nuevo la estrella. Los archivos se leen y generan en el navegador. La última afinación mantiene la misma clave de almacenamiento que las versiones anteriores.

## Verificación

- Pasaron 13 grupos de Node y tres pruebas del extractor. La suite del motor cubre 2.100 consultas principales, 120 dúos mayores y menores, 175 combinaciones adicionales y 25 comparaciones internas de trayectorias. La regresión de favoritos cubre la deduplicación, los acordes con notación enarmónica y las copias inválidas.
- Chromium en anchos de 320, 390, 834 y 1440 px, con teclado, axe-core, piano e inicio offline. Se comprueba que la rueda plegada permite ver el primer diagrama en la primera pantalla en móvil.
- La prueba de diagramas compara puntos y cejillas con el traste absoluto, verifica la sexta a primera cuerda y comprueba la separación de cuerdas abiertas y silenciadas, incluidas las posiciones altas.
- La PWA usa caché v20 y mantiene el mismo identificador de instalación. Se instaló en un perfil temporal de Chromium y se verificó la cadena v17 → v18 → v19 → v20, la afinación persistente y la reapertura sin red.

Las vistas móviles se prueban con Chromium emulado. Las estimaciones de dificultad del motor se mantienen como referencia algorítmica.
