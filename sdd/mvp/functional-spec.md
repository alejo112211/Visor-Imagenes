# Functional Spec — Visor y Editor de Imágenes (MVP)

> **Estado:** v1.2 — **APROBADO** (v1.2: histograma ampliable, pedido por el usuario) (2026-11-16)
> **Fuente:** `provisional.md` + código existente en `procesamiento.py` (Talleres 8 y 9)
> **Fecha:** 2026-11-16

---

## 1. Propósito

Aplicación web local (Flask) que permite cargar una imagen **JPG** desde el computador, aplicarle **en cadena** operaciones de procesamiento digital de imágenes implementadas con `numpy` (funciones de los Talleres 8 y 9), y ver en tiempo real la imagen original, la imagen procesada y los histogramas de ambas.

El objetivo es **académico** (Computación Gráfica): reutilizar y exponer en una interfaz web las funciones propias de `procesamiento.py`, sin delegar los filtros a librerías de visión (OpenCV, PIL).

## 2. Alcance

### 2.1 Dentro del alcance (MVP)
- Carga de una imagen principal JPG y una segunda imagen JPG opcional (solo para fusiones).
- Las operaciones listadas en la sección 6, aplicadas de forma **acumulativa**.
- Previsualización **en vivo** al mover sliders y botón **Aplicar** para confirmar.
- Botones **Deshacer** y **Reiniciar**.
- Visualización: original · procesada · histograma de la original · histograma de la procesada.
- Descarga de la imagen procesada.

### 2.2 Fuera del alcance (MVP)
- Usuarios, login o base de datos.
- Despliegue en internet (se ejecuta en `localhost`).
- Formatos distintos a JPG (PNG, BMP, etc.).
- Canal K en el aislamiento CMYK.
- Zoom en una posición distinta al centro.
- Rehacer.
- Histograma dibujado en `<canvas>`, pestañas por canal y tabla de estadísticas.
- Procesamiento de video o lotes.
- Uso de OpenCV / PIL para filtros.

## 3. Usuarios

| Usuario | Descripción |
|---|---|
| Estudiante / docente | Ejecuta la app localmente, carga imágenes y experimenta con las técnicas para observar su efecto en la imagen y en el histograma. |

## 4. Modelo de operación (cadena acumulativa)

- Existe una **imagen actual**, que al inicio es igual a la original.
- Cada operación se aplica sobre la **imagen actual**, no sobre la original.
- Mientras el usuario mueve un slider, se muestra una **previsualización** del resultado (imagen + histograma) sin modificar la imagen actual.
- Al pulsar **Aplicar**, el resultado pasa a ser la nueva imagen actual y se guarda en el **historial**.
- **Deshacer:** vuelve a la imagen actual anterior del historial.
- **Reiniciar:** descarta todo el historial y vuelve a la imagen original.
- La imagen original siempre está disponible como referencia (vistas Original y Antes | Después, RF-18).

## 5. Flujo principal

1. El usuario abre la app en el navegador.
2. Sube la **imagen principal** JPG (obligatoria).
3. (Opcional) Sube la **imagen secundaria** JPG. El sistema valida que tenga las mismas dimensiones que la principal; si no, muestra un error y la rechaza.
4. Selecciona una operación y mueve sus parámetros → la previsualización y su histograma se actualizan en vivo.
5. Pulsa **Aplicar** → la operación entra a la cadena; puede seguir con otra operación.
6. Puede **Deshacer**, **Reiniciar** o **Descargar** la imagen procesada en cualquier momento.

## 6. Requerimientos funcionales

> La columna "Función" indica la función de `visorImagenes/procesamiento.py` que implementa cada operación.

### RF-01 — Carga de imágenes
- Solo se aceptan archivos **JPG** (`.jpg` / `.jpeg`).
- Imagen principal obligatoria; imagen secundaria opcional.
- Se leen con `matplotlib.pyplot.imread` y se **dividen entre 255** para trabajar en rango 0–1 (igual que en `taller8.py` y `taller9.py`).
- Si el JPG está en escala de grises (2D), se convierte a 3 canales.

**Criterios de aceptación**
- Al subir un JPG válido, se muestra inmediatamente como "Original" junto a su histograma.
- Al subir un archivo que no es JPG, se muestra un error claro y no se rompe la app.

### RF-02 — Validación de la imagen secundaria
- Al subir la segunda imagen, se compara su tamaño (alto × ancho) con el de la principal.
- Si no coinciden → mensaje de error: *"No se puede cargar la segunda imagen: sus dimensiones (A×B) no coinciden con la imagen principal (C×D)."* y la imagen se rechaza.
- No se redimensiona ni se recorta automáticamente.

### RF-03 — Aislamiento de canales RGB

| Función | Parámetro | Valores |
|---|---|---|
| `capa_rgb(img, capa)` | capa | 0 = R, 1 = G, 2 = B |

- Se muestra **coloreado**: los otros dos canales quedan en 0.

### RF-04 — Aislamiento de canales CMY

| Función | Parámetro | Valores |
|---|---|---|
| `capa_cmyk(img, capa)` | capa | 0 = C, 1 = M, 2 = Y |

- Se muestra **coloreado**: los otros dos canales quedan en 1.
- **Sin canal K** (decisión del usuario; difiere de `provisional.md`).

### RF-05 — Negativo

| Función | Parámetros |
|---|---|
| `negativo(img)` | — |

### RF-06 — Fusión de 2 imágenes

| Función | Parámetros |
|---|---|
| `fusion_images(img1, img2)` | — |

- Suma directa píxel a píxel: `img1 + img2`. `img1` = imagen actual, `img2` = imagen secundaria.

### RF-07 — Fusión ecualizada

| Función | Parámetro | Rango | Default |
|---|---|---|---|
| `fusion_ecualizando(img1, img2, factor)` | factor (peso de img1) | 0.0 – 1.0 | 0.5 |

### Reglas comunes a RF-06 y RF-07
- Si **no hay imagen secundaria** cargada → la fusión está deshabilitada con el aviso *"Carga una segunda imagen para usar la fusión."*
- Si la **imagen actual cambió de tamaño** (por zoom o rotación) y ya no coincide con la secundaria → la fusión se deshabilita con el aviso *"La imagen actual cambió de tamaño y ya no coincide con la segunda imagen. Deshaz o reinicia para poder fusionar."*

### RF-08 — Escala de grises (3 técnicas)

| Técnica | Función | Fórmula |
|---|---|---|
| Promedio | `grises_tecnica_promedio(img)` | `(R + G + B) / 3` |
| Luminosidad | `grises_tecnica_luminosidad(img)` | `0.299·R + 0.587·G + 0.114·B` (ITU-R BT.601) |
| Midgray | `grises_tecnica_midgray(img)` | `(max(R,G,B) + min(R,G,B)) / 2` |

### RF-09 — Brillo global

| Función | Parámetro | Rango | Default |
|---|---|---|---|
| `imagen_con_brillo(img, brillo)` | brillo | −1.0 a +1.0 | 0.0 |

### RF-10 — Brillo por canal

| Función | Parámetro | Valores |
|---|---|---|
| `imagen_con_canal(img, canal, brillo)` | canal | 0 = R, 1 = G, 2 = B |
| | brillo | −1.0 a +1.0 (default 0.0) |

### RF-11 — Contraste (zonas oscuras / claras)

| Función | Parámetro | Valores |
|---|---|---|
| `imagen_con_contraste(img, contraste, tipo_contraste)` | tipo_contraste | 1 = zonas oscuras (`contraste · log10(1 + img)`), 2 = zonas claras (`contraste · exp(img − 1)`) |
| | contraste | 0.1 – 3.0, default 1.0 |

### RF-12 — Zoom (central)

| Función | Parámetro | Rango |
|---|---|---|
| `image_zoom(img, zoom_area, zoom_factor)` | zoom_area | 10 px – menor dimensión de la imagen actual |
| | zoom_factor | 1 – 5 (entero) |

- Recorta una región cuadrada del **centro** y la amplía repitiendo píxeles.
- La función se usa **sin modificaciones**.

### RF-13 — Binarización

| Función | Parámetro | Rango | Default |
|---|---|---|---|
| `image_binarizar(img, umbral=0.5)` | umbral | 0.0 – 1.0 | 0.5 |

- Promedio de canales → píxel > umbral = blanco; si no, negro.
- **Modificación aprobada:** se agrega el parámetro `umbral` con default 0.5 (el comportamiento sin parámetro sigue igual).
- Casilla **"Invertir"**: si está marcada, se aplica `negativo()` sobre el resultado (blanco ↔ negro).

### RF-14 — Rotación

| Función | Parámetro | Rango |
|---|---|---|
| `rotar_imagen(img, angulo)` **(nueva)** | angulo (grados) | 0° – 360° |

- `rotarImg` **no funciona correctamente** (probado: a 90° pierde la mitad de la imagen, a 180° devuelve casi todo negro, solo acepta 0°–180° y tarda ~50 s con 1920×1080). Se deja **intacta** y la app usa una función **nueva** `rotar_imagen` (decisión del usuario).
- `rotar_imagen`: rota **a color** en sentido **antihorario**, expandiendo el lienzo para que no se corte la imagen; las zonas vacías quedan en negro.
- Atajos: ↺ 90° (= 90°), ↻ 90° (= 270°), 180°.
- Tiene **previsualización en vivo** como las demás operaciones.

**Criterios de aceptación**
- 90°, 180° y 270° conservan toda la imagen (sin recortes) y sus dimensiones quedan intercambiadas o iguales según corresponda.
- 0° y 360° devuelven la imagen sin cambios.

### RF-15 — Histogramas
- Se generan con `histograma(img)` de `procesamiento.py` **sin modificarla**: la figura resultante (miniatura de la imagen + histogramas R, G, B) se captura y se muestra en la web en vez de abrir una ventana.
- Se muestra el histograma de la **vista activa**: en "Original", el de la original; en "Resultado" y "Antes | Después", el del resultado (actual o vista previa).
- La herramienta **Análisis → Histograma** muestra el mismo gráfico en tamaño grande.
- **Ampliar (v1.2):** al hacer clic en el histograma de la columna derecha (o en el de Análisis) se abre una **ventana** con el gráfico a tamaño legible. Se cierra con la **X**, con **Esc** o haciendo clic fuera de ella. Si el histograma cambia con la ventana abierta, la ventana se actualiza.
- Para imágenes en gris/binarizadas (convertidas a 3 canales) los tres histogramas salen iguales; es el comportamiento esperado.

### RF-16 — Deshacer / Reiniciar
- **Deshacer:** revierte la última operación aplicada. Deshabilitado si el historial está vacío.
- **Reiniciar:** vuelve a la imagen original y vacía el historial.
- **Sin Rehacer.**

### RF-17 — Descargar
- Botón para descargar la imagen procesada actual en formato **JPG**.

### RF-18 — Vistas del visor
- **Resultado:** imagen procesada (actual o vista previa).
- **Original:** imagen principal sin cambios.
- **Antes | Después:** original y resultado en una misma imagen con un divisor vertical arrastrable. Solo disponible si ambas tienen el mismo tamaño.
- **Zoom de la vista** (acercar, alejar, ajustar): solo visual, no modifica la imagen ni entra al historial.
- **Barra de estado:** tamaño de la imagen, posición del cursor y valor RGB del píxel bajo el mouse.

### RF-19 — Historial visible
- Lista numerada de las operaciones aplicadas, con sus parámetros (p. ej. `1. Brillo +0.20`).
- Solo informativa; Deshacer quita el último elemento y Reiniciar vacía la lista.

## 7. Requerimientos no funcionales

| ID | Requerimiento |
|---|---|
| RNF-01 | Toda la lógica de procesamiento vive **solo** en `visorImagenes/procesamiento.py` (copia de `Talleres 8 y 9 Modulos/procesamiento.py`). |
| RNF-02 | `procesamiento.py` usa únicamente `numpy` y `matplotlib`. Prohibido OpenCV y PIL en el código. (Matplotlib usa Pillow internamente para leer/escribir JPG; eso es interno de la librería y no cuenta como uso de PIL). |
| RNF-03 | `app.py` solo maneja rutas, recibe parámetros, llama a `procesamiento.py` y devuelve resultados. |
| RNF-04 | Previsualización en vivo al mover sliders, sin recargar la página. |
| RNF-05 | Interfaz limpia, en español. |
| RNF-06 | Ejecución local con `python app.py`. |
| RNF-07 | Sin límite de tamaño de imagen. |
| RNF-08 | **Regla de cambios:** `procesamiento.py` no se modifica salvo que el usuario lo pida o lo apruebe explícitamente. Cambios aprobados: parámetro `umbral` en `image_binarizar`, funciones auxiliares nuevas (technical-spec §8.2) y la función nueva `rotar_imagen`. El original en `Talleres 8 y 9 Modulos` nunca se toca. |

## 8. Supuestos

- S1. App local de un solo usuario; las imágenes y el historial se guardan en memoria del servidor.
- S2. Las imágenes se manejan como `float` en rango 0–1 (JPG leído con `plt.imread` y dividido entre 255).
- S3. Las operaciones que devuelven imágenes 2D (grises, binarización, rotación) se convierten a 3 canales iguales para poder seguir encadenando.
- S4. **Valores fuera de rango:** brillo, fusión simple y contraste pueden dar valores > 1 o < 0. Se **recortan a 0–1** (`np.clip`) antes de mostrar, guardar en el historial o descargar; es lo mismo que hace `plt.imshow` al mostrarlas en los talleres. *(Confirmado por el usuario.)*

## 9. Decisiones tomadas

| ID | Decisión |
|---|---|
| P1 | Operaciones **acumulativas**, con Deshacer y Reiniciar. |
| P2 | Previsualización **en vivo** al mover el slider. |
| P3 | Canales mostrados **coloreados**. |
| P4 | La segunda imagen debe tener **las mismas dimensiones**; si no, error y se rechaza. |
| P5 | Luminosidad con BT.601, según `procesamiento.py`. |
| P6 | Contraste logarítmico (oscuras) y exponencial (claras), según `procesamiento.py`. |
| P7 | Zoom central con `zoom_area` y `zoom_factor`, según `procesamiento.py`. |
| P8 | Rotación antihoraria (en v1.1, con `rotar_imagen`). |
| P9 | Solo **JPG** (corregido: inicialmente se dijo PNG). |
| P10 | **Sí** hay botón de descarga (JPG). |
| P11 | **Sin** límite de tamaño. |
| P12 | Histograma de **ambas** imágenes. |
| P13 | `procesamiento.py` copiado en `visorImagenes/`. |
| P14 | Botón **Aplicar** confirma la operación; el slider solo previsualiza. |
| P15 | **Sin canal K.** |
| P16 | Recorte a 0–1 con `np.clip` (S4, confirmado). |
| P17 | Fusión **deshabilitada con aviso** si la imagen actual cambió de tamaño. |
| P18 | Contraste: slider 0.1 – 3.0, default 1.0. |
| P19 | Zoom **solo central**, `image_zoom` sin cambios. |
| P20 | Se agrega parámetro `umbral` a `image_binarizar`. |
| P21 | ~~`rotarImg` tal cual~~ → reemplazada en v1.1 por la función nueva `rotar_imagen` (ver RF-14). |
| P22 | `histograma` **sin cambios**; su figura se captura para mostrarla en la web. |
| P23 | No modificar `procesamiento.py` salvo pedido o aprobación explícita del usuario. |

## 10. Preguntas abiertas

Ninguna.

## 11. Cambios en v1.1 (derivados de `designreference.md`)

| Cambio | Motivo |
|---|---|
| RF-14: `rotar_imagen` nueva (color, 0°–360°, vista en vivo) en lugar de `rotarImg` | `rotarImg` falla a 90°/180° y tarda ~50 s; el diseño pide ↺90°, ↻90° y 180° |
| RF-13: casilla "Invertir" (reutiliza `negativo`) | Diseño del panel Binarizar |
| RF-15: el histograma sigue a la vista activa; vista grande en Análisis → Histograma | Diseño de la columna derecha y del menú |
| RF-18: vistas Resultado / Original / Antes \| Después, zoom de vista y barra de estado | Diseño del visor central |
| RF-19: historial visible (solo informativo) | Diseño de la columna derecha |
| Fuera de alcance: Rehacer, histograma en canvas y estadísticas | Decisiones D-1 y D-3 |
