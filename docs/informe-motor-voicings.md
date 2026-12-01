# Motor de voicings para dos guitarras

## Estado inicial

La rama `main` partía de `54c2f24b1d7011836e70aa09b078c1d294e3458a`, «Acordes v17: rueda cromática de Cinemático», después del cambio de diseño v16 en `5a4fc67`. El repositorio tenía 68 commits alcanzables, 22 archivos en el árbol de `main`, dos etiquetas (`v15` y `pre-identidad-2026-11-26`) y las ramas remotas siguientes.

| Rama | Punta inicial |
|---|---|
| `main` | `54c2f24` |
| `design/rueda-cromatica-v17` | `24a63b2` |
| `design/cinematico-v91-acordes` | `471dd5f` |
| `review/identidad-cinematico` | `e3cfa56` |

La consulta de GitHub devolvió cero PR abiertas antes de crear `desarrollo/motor-voicings-dos-guitarras`. Las pruebas de navegador existentes pasaron en el árbol de partida con Chromium en 320, 390, 834 y 1440 px.

## Motor e interfaz

- Open G se incorpora con sus octavas MIDI. La guitarra individual y el dúo utilizan la misma representación de cuerdas, afinaciones y trastes.
- Las ventanas de búsqueda permiten cuerdas abiertas en cualquier posición y buscan hasta el traste 16. La guitarra principal conserva todos los grados del acorde siempre que haya una posición plausible. El único recurso para extensiones de cinco o más grados es omitir una quinta justa cuando la fórmula completa carece de digitación plausible, e indicarlo en el cifrado. Un tipo admitido puede carecer de posiciones en una combinación concreta de fundamental y afinación.
- El parser reconoce oncenas, trecenas, sexta con novena, alteraciones admitidas e inversiones explícitas. Las trecenas tienen oncena opcional. Se conservan las terceras y séptimas que establecen la armonía. El piano mantiene sus inversiones y su selector de acordes básicos.
- El acompañamiento admite dos cuerdas y evalúa extensiones, acordes parciales, inversiones, unísonos y bordones sobre las alturas MIDI de la guitarra principal. El cifrado del dúo utiliza el bajo real. Una segunda voz con armonía propia se nombra cuando se identifica de forma inequívoca.
- La evaluación penaliza la densidad grave y distingue una cuarta separada de una segunda menor simultánea. La escala de la rueda aporta contexto tonal. Las ocho categorías se basan en cuerdas abiertas, unísonos y octavas, contorno, registro, extensiones, densidad y tensiones contextuales.
- El usuario puede elegir la posición principal y explorar tres trayectorias. La búsqueda compara pares a lo largo de toda la secuencia mediante programación dinámica. Considera bajo, voz superior, voces interiores, desplazamiento de mano y notas compartidas en la misma octava. Un bordón cuenta cuando la misma cuerda abierta sigue sonando.
- La biblioteca distribuible reúne 35 referencias (17 Standard, una por cada una de Open D, Open G y DADGAD, y 15 CGDGGD). El ID depende de la afinación y los seis trastes. La deduplicación preserva las referencias y el permiso más restrictivo del conjunto. Cada registro aporta MIDI por cuerda, extremos reales, notas, clases de altura, intervalos, cifrado, extensiones, omisiones, cuerdas, cejillas estimadas, dificultad, zona, rasgos, rol, procedencia y validación.
- La app conserva el círculo de quintas, el piano, el Diseño v17, la navegación táctil y por teclado y la caché sin conexión. La vista de prueba usa un prefijo de ruta equivalente a GitHub Pages.

### Resultados del motor por afinación

Se comprobaron 84 combinaciones de acorde principal por afinación (doce fundamentales por siete tipos), 24 combinaciones de dúo mayor y menor y cinco progresiones completas.

| Afinación de 6.ª a 1.ª | Ejemplo sobre G · acompañamiento → conjunto |
|---|---|
| Standard · E2 A2 D3 G3 B3 E4 | `3–2–0–4–X–X`, G2, B2, D3 y B3 → G |
| Open D · D2 A2 D3 F♯3 A3 D4 | Parcial A–D → Gadd9/D |
| Open G · D2 G2 D3 G3 B3 D4 | Em/G → G6 |
| DADGAD · D2 A2 D3 G3 A3 D4 | Parcial G–A–D–F♯ → Gmaj9/A |
| CGDGGD · C2 G2 D3 G3 G3 D4 | `X–0–0–4–0–7`, Gadd9 → Gadd9 |

En Standard, la referencia del usuario conserva el registro inferior y medio y repite B a dos octavas. Las otras opciones en ese contexto incluyen G6, Gadd9 y G6/9/E. Un Gsus4 con B3 y C4 simultáneos se marca como conflicto. La cuarta separada puede dar Gadd11 contextual.

En CGDGGD, `0–0–2–0–0–0` forma Cadd9 con unísono G3 y D4 al aire. Sus notas son C2, G2, E3, G3, G3 y D4. `4–4–0–0–2–2` forma Em7(add11) con bajo E2. Las posiciones propias incluyen mayores, menores, inversiones posibles por generación y bordones en las cuerdas de G y D. Se validaron algorítmicamente las alturas y la ergonomía estimada.

### Trayectorias en CGDGGD

La escala de la primera fundamental se usó como contexto en estas comparaciones. La referencia aislada toma la primera pareja propuesta para cada acorde. El costo interno incluye recompensas por continuidad y puede ser negativo. Es comparable dentro de cada fila.

| Progresión | Costo global | Costo aislado | Melodía superior de la segunda guitarra |
|---|---:|---:|---|
| G – D – Em – C | −26,38 | 3,61 | E4 → E4 → E4 → D4 |
| D – A – Bm – G | 4,48 | 54,63 | D4 → F♯4 → E4 → F♯4 |
| C – G – Am – F | −24,84 | 51,93 | A3 → D4 → D4 → D4 |
| Am – F – C – G | −26,58 | 40,60 | D4 → D4 → A3 → G3 |
| Em – C – G – D | −26,88 | 7,96 | E4 → D4 → E4 → E4 |

## Extracción privada

Se ejecutó [el extractor vectorial](../scripts/extract_voicings.py) con PyMuPDF 1.26.6 y Tesseract 5.5.0. La geometría parte de seis cuerdas paralelas y comprueba la separación de las líneas de traste. Un segundo recuento por rectángulos de fondo de las cuadrículas coincidió página a página. Los indicadores de traste se leen en la fila que les corresponde y deben concordar entre sí y con la cejuela visible. Un arco solo rellena cuerdas intermedias cuando ambos puntos extremos confirman el mismo traste.

Se cotejaron visualmente atlas privados de números, encabezados y cifrados trazados como curvas. Las secciones **Standard Shapes** y **Alternate Shapes** de cada libro usan la afinación alternativa del volumen. Las introducciones especifican su afinación y las notas calculadas de las primeras formas estándar lo corroboran. Se conserva la denominación editorial de cada aparición y se calcula su bajo y nota superior.

| Libro | Páginas | Con diagramas | Cuadrículas | Digitaciones completas extraídas | Únicas por afinación y trastes | Validadas | Únicas validadas | En revisión |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Open D | 92 | 72 | 1.440 | 1.439 | 80 | 1.402 | 78 | 38 |
| Open G | 92 | 72 | 1.440 | 1.437 | 81 | 1.397 | 79 | 43 |
| DADGAD | 92 | 72 | 1.440 | 1.422 | 63 | 1.360 | 62 | 80 |
| **Total** | **276** | **216** | **4.320** | **4.298** | **224** | **4.159** | **219** | **161** |

Cada libro tiene 720 cuadrículas de cada tipo. Las 4.298 digitaciones completas incluyen 139 apariciones con algún conflicto de interpretación. Las 22 restantes tienen marcas inconclusas o contradictorias. La cola de 161 incluye cifrados en conflicto con el MIDI calculado o el grado de referencia, grafías sin interpretación inequívoca y cuerdas ambiguas. Estos criterios explican la diferencia con las cifras preliminares de 4.215 y 105. La validación certifica el contraste algorítmico y la lectura de la geometría, sin afirmar una prueba física.

Archivos de salida privados:

- `summary.json` contiene inventario por página, SHA-256, conteos y razones de revisión.
- `*-occurrences.json` contiene las apariciones con marcas, cuerdas, trastes, procedencia y evaluación.
- `*-unique.json` conserva la forma y todas las referencias de cada ID deduplicado.
- `*-review.json` contiene los casos pendientes con banderas verificables.
- `diagnostics/` y `atlas-*.png` contienen muestras con detecciones superpuestas y material visual de cotejo.

Ejecución con nombres locales. `--atlas` permite preparar la calibración a partir del primer pase. Las opciones de revisión permiten reproducir el pase validado con los JSON privados. Las correcciones de encabezados están vinculadas al SHA-256 del PDF.

```sh
python -m pip install -r scripts/requirements-extractor.txt
python scripts/extract_voicings.py \
  --openD "/ruta/privada/Open D.pdf" \
  --openG "/ruta/privada/Open G.pdf" \
  --dadgad "/ruta/privada/DADGAD.pdf" \
  --out "/ruta/privada/resultados" --atlas \
  --ocr-cache "/ruta/privada/ocr.json" \
  --reviewed-labels "/ruta/privada/reviewed-labels.json" \
  --reviewed-headings "/ruta/privada/reviewed-headings.json"
```

Los PDF, su organización editorial, la extracción, el atlas y las calibraciones se conservan fuera del árbol de Git y fuera de la vista web. La rama retira la tabla de Open D atribuida al libro y el ZIP v15 que la empaquetaba. El historial y las publicaciones anteriores mantienen sus referencias originales. La rama y la vista de prueba distribuyen únicamente los datos públicos e independientes del motor.

## Verificación y alcance

- Ocho grupos de pruebas del motor pasaron en Node 24. La suite examinó 420 casos de generación principal, 120 búsquedas de dúo mayor y menor y 25 comparaciones de progresiones. El último recorrido completo registrado ocupó unos 30 segundos.
- Pruebas de geometría sintética con PyMuPDF para escalas distintas, cifras de traste contradictorias, incoherencia armónica y cejillas.
- Chromium 156 pasó las pruebas en 320, 390, 834 y 1440 px, con teclado, fuentes sin conexión, piano y conservación de cachés de otras apps. axe-core 4.10.3 no detectó incidencias en los estados evaluados. El flujo de arreglo comprobó las tres trayectorias y la reapertura sin red.
- Se instaló v17 en un perfil temporal de Chromium y se abrió con su lanzador. La migración a v18 conservó el ID de aplicación y la afinación. Una versión posterior de prueba confirmó la activación del botón de actualización y el arranque sin red.
- La ergonomía estima alcance y número de dedos, y la selección musical depende del conjunto de candidatos y de la tonalidad escogida. Las digitaciones y categorías requieren juicio artístico. Quedan 161 apariciones de los libros en revisión privada y la autorización de distribución sigue pendiente.
