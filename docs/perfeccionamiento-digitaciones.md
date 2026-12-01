# Perfeccionamiento de las digitaciones

La revisión partió de `main` en `54c2f24` y de la PR #3 en `3219b6e`. Se cotejaron las referencias remotas y la metadata de la PR. Al arrancar, ambas puntas seguían en esos commits. La rama `desarrollo/perfeccionamiento-digitaciones` se creó sobre `3219b6e` y plantea una PR apilada para revisar este cambio por separado.

## Investigación privada

Se comprobaron los SHA-256 de los PDF, el recuento por rectángulos de fondo, la integridad del ZIP y la correspondencia de apariciones y formas únicas. Se recalculó el MIDI cuerda por cuerda en las 4.159 apariciones validadas y se cotejaron seis muestras directamente sobre los PDF, una por tipo editorial y afinación. Los 161 casos en revisión siguen separados. El extractor conserva el tipo editorial y deja el rol instrumental sin asignar al producir datos nuevos.

| Fuente | Cuadrículas | Completas | Únicas | Únicas validadas | Apariciones en revisión |
|---|---:|---:|---:|---:|---:|
| Open D | 1.440 | 1.439 | 80 | 78 | 38 |
| Open G | 1.440 | 1.437 | 81 | 79 | 43 |
| DADGAD | 1.440 | 1.422 | 63 | 62 | 80 |
| **Total** | **4.320** | **4.298** | **224** | **219** | **161** |

Características contadas sobre apariciones validadas. Una forma repetida cuenta en cada aparición. «Abiertas y altas» requiere al menos una cuerda al aire y un primer traste pulsado ≥7. «Bajo alternativo» se mide contra la fundamental de la referencia. «Grados omitidos» compara la forma con la tríada de referencia y puede incluir suspensiones.

| Fuente y tipo | Apariciones | Abiertas y altas | Seis cuerdas | Bajo alternativo | Grados omitidos | Cejillas | Unísonos |
|---|---:|---:|---:|---:|---:|---:|---:|
| Open D · Standard | 719 | 149 | 254 | 210 | 91 | 191 | 161 |
| Open D · Alternate | 683 | 357 | 475 | 333 | 233 | 48 | 289 |
| Open G · Standard | 689 | 94 | 282 | 438 | 0 | 148 | 114 |
| Open G · Alternate | 708 | 335 | 296 | 290 | 143 | 0 | 205 |
| DADGAD · Standard | 678 | 185 | 301 | 235 | 113 | 42 | 267 |
| DADGAD · Alternate | 682 | 268 | 590 | 482 | 117 | 0 | 301 |

Las formas abiertas altas pueden tener poco desplazamiento entre dedos mientras la afinación mantiene un registro grave amplio. En Open G, el bajo alternativo aparece más en *Standard Shapes*. En DADGAD, una muestra de *Standard Shapes* etiquetada como mayor contiene la fundamental y la quinta. Estos casos motivan valorar cada digitación por su sonido y su papel dentro del dúo. Los registros editoriales, el ZIP, los PDF y sus imágenes quedan en el espacio de trabajo privado.

## Selección

- **Guitarra principal.** Se parte de una fórmula completa. La primera opción pondera posición baja, bajo de fundamental, esfuerzo estimado y formas convencionales. Las siguientes añaden opciones de registro y de zona, evitando recortes de una digitación con el mismo cifrado. El conjunto típico tiene cuatro alternativas. La omisión de quinta justa sigue disponible como recurso explícito cuando una extensión carece de forma completa.
- **Guitarra complementaria.** Se admiten entre dos y seis cuerdas sonando. La lista conserva familias de distintas densidades, alturas y zonas antes de puntuar el resultado conjunto. Dos cuerdas al unísono u octava pueden aportar resonancia y se muestran con ese nombre. Un grado añadido se contrasta con la fórmula, el bajo real y los choques de registro. La selección busca una alternativa que conserve la armonía y otra que aporte color cuando ambas tienen calidad suficiente.
- **Ergonomía.** Se buscan combinaciones de contactos y cejillas que se puedan cubrir con cuatro dedos. Los trastes se convierten en distancias con una escala de referencia de 648 mm. El modelo tiene en cuenta cejillas sobre posiciones más altas, cuerdas al aire, cruces diagonales y silenciados intermedios. El usuario ve «A comprobar» en los casos de esfuerzo incierto. En Standard, la F de cejilla obtiene el plan habitual de cuatro dedos con una cejilla en el primer traste. Se reconoce un mínimo teórico de tres si se usa una segunda cejilla.
- **Pesos.** En el dúo, una nota de color puede aportar 2,45 puntos y más de una aporta 1,70. La incorporación de alturas distintas aporta hasta 4,05. El coste de esfuerzo se multiplica por 1,35 y un choque grave por 2,70. Para la principal, las dos primeras cuerdas al aire aportan como máximo 2,40 puntos, mientras que la primera posición útil puede aportar 5. El conjunto favorece posiciones tranquilas y deja espacio al interés musical.
- **CGDGGD.** La generación parte de C2, G2, D3, G3, G3 y D4. Preserva familias abiertas con ambas G3, familias que desplazan una G mientras la otra resuena y posiciones cerradas para tonalidades donde esas cuerdas introducen tensión ajena. Por ejemplo, sobre F♯ menor se silencian o pisan ambas cuerdas G. El código genera y valida los doce mayores y los doce menores con sus propias notas.
- **Conducción de voces.** El motor de trayectorias se conserva y sus pruebas siguen activas. En la consulta, el acorde anterior en la misma afinación añade como máximo un punto de ajuste al ranking complementario. La única presentación es el enlace desplegable cuando hay contexto.
- **Diagramas.** Los puntos se sitúan por cuerda y traste absoluto. Se muestran de la sexta a la primera, con la posición inicial al margen y las cuerdas abiertas por encima de la rejilla, incluso en posiciones altas. Se usan entre tres y cinco filas en el rango del generador. El detalle de notas por cuerda y digitación queda desplegable.

## Comparativa con `3219b6e`

Se consultaron los doce mayores y los doce menores en cada una de las cinco afinaciones, sin historial de navegación. Ambos motores mostraron 480 propuestas principales y 480 complementarias.

| Medida | Anterior | Revisado |
|---|---:|---:|
| Principales casi repetidas según la regla nueva | 41 | 0 |
| Consultas cuyo primer diagrama empieza en los trastes 0 a 3 | 62 | 106 |
| Consultas con una alternativa que conserva la armonía | 60 | 114 |
| Consultas con una alternativa de color | 120 | 120 |
| Complementarias de dos o tres cuerdas | 93 | 227 |
| Complementarias de seis cuerdas | 3 | 70 |
| Complementarias con abiertas y primer traste pisado ≥7 | 80 | 206 |
| Complementarias CGDGGD con las dos G3 abiertas | 30 | 27 |
| Complementarias CGDGGD con una G3 abierta y la otra pisada | 6 | 9 |

Las seis cuerdas ganan cuando sostienen el acorde con poco esfuerzo. Las formas ligeras también crecen. El peso de las extensiones se redujo y las listas conservan alternativas de color sin saturar todas las primeras opciones.

| Afinación y acorde consultado | Principal | Complementaria | Sonoridad conjunta |
|---|---|---|---|
| Standard · G | 3–2–0–0–0–3 | 3–2–0–4–×–× · G | G |
| Open D · D | 0–0–0–0–0–0 | 0–0–0–0–7–7 · Dadd9 | Dadd9 |
| Open G · G | ×–0–0–0–0–0 | 0–0–0–0–0–7 · Gadd9/D | Gadd9/D |
| DADGAD · D | 0–0–0–2–0–4 | 0–0–0–7–7–7 · Dsus2 | Dadd9 |
| CGDGGD · C | 0–0–2–0–0–2 | 0–0–0–0–0–0 · Csus2 | Cadd9 |

En DADGAD, las seis notas de la segunda guitarra forman una suspensión. La principal aporta F♯ y el dúo se cifra como Dadd9. En CGDGGD, el mismo principio produce Cadd9 con las dos cuerdas G3 abiertas. En Open G, el D2 de la segunda guitarra cambia el bajo conjunto aunque la primera toque G en posición fundamental.

## Verificación

Pasaron los 11 grupos de Node. Se revisaron 2.100 consultas principales, tres o más posiciones completas en cada una, 120 dúos mayores y menores, 175 combinaciones de fórmula y afinación sobre C y 25 comparaciones internas de trayectorias. La matriz comprueba notas por cuerda, extremos reales, cejillas, acordes parciales, unísonos y diagramas. Pasaron también las tres pruebas sintéticas del extractor.

Chromium pasó las regresiones de teclado, círculo, guitarra individual, dúo, piano, axe-core y arranque sin conexión en anchos de 320, 390, 834 y 1440 px. La prueba de instalación verificó la actualización v17 → v18 → v19, incluido el ID de la PWA y la afinación persistente.

## Reproducción

```sh
mkdir -p /tmp/acordes-v18
git archive 3219b6e | tar -x -C /tmp/acordes-v18
node scripts/compare-voicings.mjs /tmp/acordes-v18 /tmp/acordes-comparativa
node --test --test-isolation=none tests/engine.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
```

El comparador escribe un JSON con las medidas y ejemplos, y una galería HTML con diagramas de las 24 consultas CGDGGD. Ambos artefactos usan únicamente las posiciones generadas por el motor. Para comprobar la migración en Chromium, `ACORDES_V18_DIR` apunta al árbol de referencia. Se puede añadir `ACORDES_V17_DIR` para recorrer la cadena completa desde producción.

La validación de dificultad y sonoridad es algorítmica y razonada a partir de afinación, posiciones y alturas. La longitud de escala, ancho del mástil, apertura de la mano y ataque real pueden cambiar la sensación de cada digitación. La prueba física y de escucha sigue pendiente.
