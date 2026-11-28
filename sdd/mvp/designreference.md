# Design Reference — Visor y Editor de Imágenes (MVP)

> **Estado:** v1.0 — **APROBADO** (2026-11-16)
> **Basado en:** `provisional.md` (sección "Para la interfaz"), `functional-spec.md` v1.1 y `technical-spec.md` v1.1
> **Fecha:** 2026-11-16

---

## 1. Tema

Tema **oscuro** único.

### 1.1 Paleta (variables CSS)

```css
:root {
  --color-fondo:            #121418;  /* fondo de la página */
  --color-panel:            #1A1D23;  /* paneles (barra superior, columnas) */
  --color-superficie:       #22262E;  /* tarjetas, inputs, botones secundarios */
  --color-borde:            #2E333C;  /* bordes y divisores */
  --color-texto:            #E8EAED;  /* texto principal */
  --color-texto-secundario: #A0A7B4;  /* etiquetas, ayudas, barra de estado */
  --color-acento:           #6AA5FF;  /* botón Aplicar, slider, foco, herramienta activa */
  --color-error:            #FF6B6B;  /* avisos de error */

  /* Colores de los botones de canal */
  --canal-r: #FF5C5C;  --canal-g: #4CD07D;  --canal-b: #5C8DFF;
  --canal-c: #3FD8E0;  --canal-m: #E05CD8;  --canal-y: #F2D23C;
}
```

> `--color-error` y los colores de canal no venían en `provisional.md`; son una propuesta.

### 1.2 Tipografía

| Uso | Fuente |
|---|---|
| Interfaz (títulos, etiquetas, botones) | **Inter** |
| Números y fórmulas (valores de sliders, dimensiones, cursor, RGB, fórmulas) | **JetBrains Mono** |

Cargadas desde Google Fonts, con respaldo `system-ui, sans-serif` y `ui-monospace, monospace`.

### 1.3 Íconos y forma
- Íconos **SVG lineales** en línea (trazo ~1.5 px, sin relleno, `stroke="currentColor"`). **Sin emojis.**
- Bordes redondeados de **8–12 px** (8 px en controles, 12 px en paneles y tarjetas).
- Botones e inputs de **mínimo 44 px de alto**.

## 2. Layout (CSS Grid)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [logo] Visor de Imágenes │ gnomo.jpg │ [Abrir imagen] [Cargar imagen B] [↶] [⟲] [Descargar] │
├────────────┬─────────────────────────────────────────────┬───────────────────┤
│ COLOR      │ [Resultado | Original | Antes|Después] [− 100% + Ajustar] │ PARÁMETROS        │
│  RGB       │ ┌─────────────────────────────────────────┐ │  (herramienta     │
│  CMY       │ │ · · · · · · · · · · · · · · · · · · · · │ │   activa)         │
│  Negativo  │ │ · · · ·  ┌───────────────┐ · · · · · ·  │ │                   │
│  Grises    │ │ · · · ·  │    IMAGEN     │ · · · · · ·  │ │ [Restablecer]     │
│ AJUSTES    │ │ · · · ·  └───────────────┘ · · · · · ·  │ │ [Aplicar]         │
│  Brillo    │ │ · · · · · · · · · · · · · · · · · · · · │ ├───────────────────┤
│  Canal+br. │ └─────────────────────────────────────────┘ │ HISTOGRAMA        │
│  Contraste │  1920×1080 px │ x: 512 y: 300 │ RGB(120,45,200) │  (imagen de       │
│  Binarizar │                                             │   matplotlib)     │
│ FUSIÓN     │                                             ├───────────────────┤
│  2 imágenes│                                             │ HISTORIAL         │
│  Ecualiz.  │                                             │  1. Brillo +0.20  │
│ TRANSFORMAR│                                             │  2. Grises (lum.) │
│  Zoom      │                                             │                   │
│  Rotar     │                                             │                   │
│ ANÁLISIS   │                                             │                   │
│  Histograma│                                             │                   │
└────────────┴─────────────────────────────────────────────┴───────────────────┘
     250 px                      1fr                              320 px
```

```css
.app {
  display: grid;
  grid-template-columns: 250px 1fr 320px;
  grid-template-rows: auto 1fr;
  grid-template-areas:
    "barra  barra  barra"
    "menu   visor  lateral";
  height: 100vh;
}
```

### 2.1 Barra superior
- Logo SVG lineal (marco con montaña) + **"Visor de Imágenes"**.
- Nombre del archivo cargado (JetBrains Mono, texto secundario); "Sin imagen" si no hay.
- **Abrir imagen** (imagen A, `.jpg/.jpeg`).
- **Cargar imagen B** (deshabilitado sin imagen A). Cuando B está cargada, muestra un punto de estado y el nombre de B en `title`.
- **Deshacer** (ícono ↶) y **Reiniciar** (ícono ⟲), con `aria-label` y `title`. **Sin Rehacer.**
- **Descargar** (botón con acento).

### 2.2 Columna izquierda — menú de herramientas (250 px)

| Grupo | Herramientas |
|---|---|
| Color | RGB, CMY, Negativo, Escala de grises |
| Ajustes | Brillo, Canal + brillo, Contraste, Binarizar |
| Fusión | Fusión de 2 imágenes, Fusión con ecualizador |
| Transformar | Zoom, Rotar |
| Análisis | Histograma |

- Título de grupo en mayúsculas pequeñas, texto secundario.
- Cada ítem: ícono SVG + nombre, 44 px de alto. Activo: fondo `--color-superficie` + barra izquierda de 3 px `--color-acento`.
- Herramientas de Fusión deshabilitadas (opacidad 0.4 + `title` con el aviso) si no hay imagen B o si la imagen actual cambió de tamaño.
- Sin imagen cargada: todo el menú deshabilitado.

### 2.3 Centro — visor
- Fondo con **patrón de puntos**: `radial-gradient(var(--color-borde) 1px, transparent 1px)` cada 16 px sobre `--color-fondo`.
- **Selector segmentado:**
  - **Resultado:** imagen procesada (actual o vista previa).
  - **Original:** imagen A sin cambios.
  - **Antes | Después:** una sola imagen partida por un **divisor vertical arrastrable**: a la izquierda la original y a la derecha el resultado. Solo está disponible cuando ambas tienen el mismo tamaño; si no, el botón queda deshabilitado con `title` explicativo.
- **Zoom de la vista** (solo visual, CSS `transform`, no modifica la imagen): `−`, porcentaje en JetBrains Mono, `+` y **Ajustar** (cabe en el visor).
- **Barra de estado** inferior (JetBrains Mono, texto secundario): `W×H px` · `x, y` del cursor · `RGB(r, g, b)` del píxel bajo el mouse. Los valores se leen de la imagen mostrada (JPEG), así que pueden diferir ±1–3 del valor real.
- **Estado vacío** (sin imagen): ícono grande + texto "Abre una imagen JPG para empezar" + botón **Abrir imagen**.
- **"Procesando…"**: capa semitransparente con spinner sobre la imagen mientras hay una petición en curso.
- **Zoom (herramienta):** al estar activa, se dibuja sobre la imagen un recuadro con borde `--color-acento` que marca el área central que se va a ampliar.

### 2.4 Columna derecha (320 px)
1. **Parámetros:** título de la herramienta activa, sus controles (§3) y los botones **Restablecer** (secundario: vuelve los controles a sus valores por defecto) y **Aplicar** (acento), en una misma fila.
2. **Histograma:** la imagen generada por `histograma()` de `procesamiento.py`, ajustada al ancho de la columna. Corresponde a la vista activa (Original → histograma de la original; Resultado y Antes|Después → histograma del resultado). Se actualiza al soltar un slider o al Aplicar; mientras tanto se ve atenuado con "Actualizando…".
   - **Ampliable (v1.1):** cursor de lupa y borde de acento al pasar el mouse; al hacer clic se abre una ventana (`<dialog>`) de hasta 1100 px de ancho con fondo `--color-panel`, título "Histograma" + origen (Original / Resultado / Vista previa) y botón **X** (`aria-label="Cerrar"`). Se cierra con X, Esc o clic en el fondo oscurecido.
3. **Historial:** lista numerada de las operaciones aplicadas, con sus parámetros en JetBrains Mono (p. ej. `1. Brillo +0.20`). La última está resaltada. **Solo informativa**: para volver atrás se usan Deshacer y Reiniciar.

### 2.5 Pantallas angostas
- `< 1100 px`: la columna derecha pasa debajo del visor (grid de 2 columnas).
- `< 760 px`: una sola columna: barra superior (botones en dos filas) → menú de herramientas (fila horizontal con scroll) → visor → parámetros → histograma → historial.

## 3. Panel de cada herramienta

| Herramienta | Controles | Función (`procesamiento.py`) |
|---|---|---|
| **RGB** | 3 botones de canal (R, G, B) con su color; el seleccionado queda relleno | `capa_rgb` |
| **CMY** | 3 botones de canal (C, M, Y) con su color | `capa_cmyk` |
| **Negativo** | Botón "Invertir colores" (muestra la vista previa) | `negativo` |
| **Escala de grises** | Radios Promedio / Luminosidad / Midgray; debajo de cada uno, su fórmula en JetBrains Mono | `grises_tecnica_*` |
| **Brillo** | Deslizador **−1.00 a +1.00** (default 0) + campo numérico sincronizado | `imagen_con_brillo` |
| **Canal + brillo** | Botones R / G / B con su color + deslizador **−1.00 a +1.00** + campo numérico | `imagen_con_canal` |
| **Contraste** | Botones Zonas claras / Zonas oscuras + deslizador de intensidad **0.1–3.0** (default 1.0); fórmula activa en JetBrains Mono | `imagen_con_contraste` |
| **Binarizar** | Deslizador de umbral **0.00–1.00** (default 0.50) + campo numérico + casilla **"Invertir"** (aplica `negativo()` sobre el resultado) | `image_binarizar` (+ `negativo`) |
| **Fusión de 2 imágenes** | Miniaturas A y B con un "+" entre ellas + botón "Fusionar" (muestra la vista previa). Sin alpha | `fusion_images` |
| **Fusión con ecualizador** | Miniaturas A y B + **un** deslizador "Peso de A" **0.00–1.00** (default 0.50) con etiquetas "B" y "A" en los extremos + preajustes **25 / 50 / 75** | `fusion_ecualizando` |
| **Zoom** | Deslizador "Tamaño del área" (10 px – lado menor de la imagen) + botones de factor **×1 ×2 ×3 ×4 ×5** + recuadro sobre la imagen | `image_zoom` |
| **Rotar** | Botones **↺ 90°**, **↻ 90°**, **180°** + deslizador "Ángulo" **0°–360°** con campo numérico; los botones fijan el ángulo (↺90° = 90°, ↻90° = 270°, 180° = 180°) | `rotar_imagen` (nueva) |
| **Histograma** | Gráfico grande: la misma imagen de `histograma()` a todo el ancho del panel, sobre el resultado actual. Sin botón Aplicar (es solo de análisis) | `histograma` |

## 4. Estados de los controles
- **Hover:** fondo un tono más claro. **Foco:** anillo de 2 px `--color-acento`.
- **Deshabilitado:** opacidad 0.4 + `title` explicando por qué.
- **Aplicar:** deshabilitado mientras no haya una vista previa válida o haya una petición en curso.
- **Errores** (archivo no JPG, dimensiones de B distintas, etc.): aviso tipo *toast* abajo a la derecha con borde `--color-error`; se cierra solo a los 5 s o con su botón ×.

## 5. Accesibilidad
- Contraste de texto AA sobre los fondos definidos.
- Todo usable con teclado; botones de solo ícono con `aria-label`.
- Los botones de canal muestran también la letra (R, G, B…), no solo el color.

## 6. Decisiones tomadas

| ID | Decisión |
|---|---|
| D-1 | Barra superior con **Deshacer y Reiniciar**; **sin Rehacer**. |
| D-2 | **Antes \| Después** con divisor arrastrable (izquierda original, derecha resultado). |
| D-3 | Histograma: **solo `histograma()` original** (imagen de matplotlib). Sin `<canvas>`, sin pestañas RGB/R/G/B/Lum y sin tabla de estadísticas. Por eso tampoco se dibuja la línea del umbral sobre el histograma en Binarizar. |
| D-4 | Brillo y Canal + brillo son **aditivos**, de −1 a +1 (no ×0–×3). |
| D-5 | Fusión simple **sin alpha**; ecualizador con **un solo** deslizador + preajustes 25/50/75. |
| D-6 | Rotar con la **función nueva `rotar_imagen`** (a color, 0°–360°, rápida); `rotarImg` queda intacta. |
| D-7 | "Invertir" en Binarizar reutiliza `negativo()`. |
| D-8 | Historial **solo informativo**. |
| D-9 | El RGB bajo el mouse se lee de la imagen mostrada (puede diferir ±1–3). |
| D-10 | Nombre: **"Visor de Imágenes"**, logo SVG lineal de marco con montaña. |
| D-11 | Colores de canal y de error propuestos en §1.1. |
| D-12 | El histograma de la columna derecha sigue a la vista activa. |

## 7. Preguntas abiertas

Ninguna.
