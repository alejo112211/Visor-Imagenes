# Technical Spec — Visor y Editor de Imágenes (MVP)

> **Estado:** v1.1 — **APROBADO** (2026-11-16)
> **Basado en:** `functional-spec.md` v1.1 y `designreference.md` v1.0
> **Fecha:** 2026-11-16

---

## 1. Stack

| Capa | Tecnología | Notas |
|---|---|---|
| Lenguaje | Python 3.13 (instalado: 3.13.7) | |
| Servidor web | Flask 3.x | Se instala **globalmente** con `pip install flask` (aún no instalado) |
| Procesamiento | `numpy` (instalado 2.5.1) | Solo dentro de `procesamiento.py` |
| Gráficos / E/S de imágenes | `matplotlib` (instalado 3.11.1), backend **Agg** | Lee/escribe JPG usando Pillow internamente (instalado 12.3.0, dependencia de matplotlib) |
| Frontend | Plantilla Flask (Jinja2) + HTML + CSS + JavaScript puro | Sin frameworks. El diseño visual se define en `designreference.md` |

## 2. Estructura de carpetas

```
visorImagenes/
├── app.py                 # Flask: rutas, parámetros, estado, respuestas
├── procesamiento.py       # Funciones de los Talleres 8 y 9 (copia) + funciones nuevas aprobadas
├── requirements.txt       # flask, numpy, matplotlib
├── templates/
│   └── index.html         # Página única (render_template)
├── static/
│   ├── css/styles.css
│   └── js/app.js          # Sliders, debounce, llamadas a la API
├── provisional.md
└── sdd/mvp/
    ├── functional-spec.md
    ├── technical-spec.md
    ├── designreference.md
    └── development-plan.md
```

## 3. Arquitectura

```
Navegador (index.html + app.js)
   │  fetch JSON / multipart
   ▼
app.py (Flask)
   ├─ Estado en memoria (original, secundaria, actual, historial)
   ├─ Tabla OPERACIONES: nombre → llamada a procesamiento.py
   ├─ Validación de parámetros y respuestas JSON
   ▼
procesamiento.py (numpy + matplotlib)
   ├─ Funciones de los talleres (sin cambios, salvo image_binarizar)
   └─ Funciones auxiliares NUEVAS (lectura, 3 canales, clip, codificación)
```

- Una sola página; todo lo demás son endpoints JSON.
- `app.py` **no usa numpy directamente**: todo cálculo sobre arrays pasa por `procesamiento.py` (RNF-03).
- Las imágenes viajan al navegador como **data URL en base64** dentro del JSON (sin archivos temporales en disco).

## 4. Estado en el servidor

Un único diccionario global en `app.py` (app local de un solo usuario, S1):

```python
estado = {
    "original":   None,  # np.ndarray float (h, w, 3) en 0–1
    "secundaria": None,  # np.ndarray float (h, w, 3) en 0–1 o None
    "actual":     None,  # np.ndarray float (h', w', 3) en 0–1
    "hist_original": None,  # histograma de la original (data URL, en caché)
    "hist_actual":   None,  # histograma de la actual (data URL, en caché)
    "historial":  [],    # lista de {"imagen", "histograma"} (estados anteriores de "actual")
    "pasos":      [],    # lista de str con la descripción de cada paso (RF-19)
    "nombre_archivo": None,
    "nombre_secundaria": None,
}
```

- **Aplicar:** `historial.append({actual, hist_actual})`, `pasos.append("Brillo +0.20")` → `actual = resultado`.
- **Deshacer:** `actual, hist_actual = historial.pop()`, `pasos.pop()`. Al guardar también el histograma, deshacer es instantáneo (no recalcula los ~4 s).
- **Reiniciar:** `actual = original`, `hist_actual = hist_original`, `historial = []`, `pasos = []`.
- Cargar una **nueva imagen principal** reinicia todo, **incluida la secundaria**.
- **Sin límite** de pasos en el historial (app local, coherente con RNF-07).

## 5. API

Todas las respuestas son JSON salvo `/` y `/api/descargar`. Errores: HTTP 400 con `{"error": "mensaje en español"}`.

| Método | Ruta | Entrada | Efecto | Salida |
|---|---|---|---|---|
| GET | `/` | — | — | `index.html` |
| POST | `/api/cargar` | multipart `imagen` (.jpg/.jpeg) | Carga la principal, reinicia estado | `Estado` + `original`, `hist_original`, `imagen`, `histograma` |
| POST | `/api/cargar-secundaria` | multipart `imagen` | Valida dimensiones vs. principal (RF-02) | `Estado` + `secundaria` (para las miniaturas de Fusión) o error |
| POST | `/api/histograma-actual` | — | **Ninguno** | `histograma` de la imagen actual (al cancelar una vista previa o para Análisis → Histograma) |
| POST | `/api/previsualizar` | `{"operacion", "params"}` | **Ninguno** | `imagen` |
| POST | `/api/histograma-previa` | `{"operacion", "params"}` | **Ninguno** | `histograma` |
| POST | `/api/aplicar` | `{"operacion", "params"}` | Agrega a la cadena | `Estado` + `imagen`, `histograma` |
| POST | `/api/deshacer` | — | Pop del historial | `Estado` + `imagen`, `histograma` |
| POST | `/api/reiniciar` | — | Vuelve a la original | `Estado` + `imagen`, `histograma` |
| GET | `/api/descargar` | — | — | Archivo `imagen_procesada.jpg` |

Objeto `Estado` (para que el frontend habilite/deshabilite controles):

```json
{
  "nombre_archivo": "gnomo.jpg",
  "dimensiones": [alto, ancho],
  "puede_deshacer": true,
  "pasos": ["Brillo +0.20", "Escala de grises (luminosidad)"],
  "tiene_secundaria": true,
  "fusion_habilitada": false,
  "aviso_fusion": "La imagen actual cambió de tamaño y ya no coincide con la segunda imagen. Deshaz o reinicia para poder fusionar."
}
```

- `imagen`: `data:image/jpeg;base64,...` · `histograma`: `data:image/png;base64,...`.
- El histograma de la original se calcula **una sola vez** al cargar y el frontend lo conserva.

## 6. Tabla de operaciones

`app.py` traduce `operacion` + `params` a una llamada de `procesamiento.py`. Los parámetros se convierten (`int`/`float`) y se validan contra los rangos del functional-spec. Tras cada operación, el resultado pasa por `pro.normalizar_salida(...)` (3 canales + clip, ver §8).

| `operacion` | `params` | Llamada |
|---|---|---|
| `capa_rgb` | `capa` ∈ {0,1,2} | `pro.capa_rgb(img, capa)` |
| `capa_cmy` | `capa` ∈ {0,1,2} | `pro.capa_cmyk(img, capa)` |
| `negativo` | — | `pro.negativo(img)` |
| `fusion` | — | `pro.fusion_images(img, secundaria)` |
| `fusion_ecualizada` | `factor` ∈ [0, 1] | `pro.fusion_ecualizando(img, secundaria, factor)` |
| `gris_promedio` | — | `pro.grises_tecnica_promedio(img)` |
| `gris_luminosidad` | — | `pro.grises_tecnica_luminosidad(img)` |
| `gris_midgray` | — | `pro.grises_tecnica_midgray(img)` |
| `brillo` | `brillo` ∈ [−1, 1] | `pro.imagen_con_brillo(img, brillo)` |
| `brillo_canal` | `canal` ∈ {0,1,2}, `brillo` ∈ [−1, 1] | `pro.imagen_con_canal(img, canal, brillo)` |
| `contraste` | `tipo` ∈ {1,2}, `contraste` ∈ [0.1, 3] | `pro.imagen_con_contraste(img, contraste, tipo)` |
| `zoom` | `zoom_area` ∈ [10, min(h,w)], `zoom_factor` ∈ {1..5} | `pro.image_zoom(img, zoom_area, zoom_factor)` |
| `binarizar` | `umbral` ∈ [0, 1], `invertir` ∈ {true, false} | `pro.image_binarizar(img, umbral)`; si `invertir`: `pro.negativo(pro.a_tres_canales(resultado))` |
| `rotar` | `angulo` ∈ [0, 360] | `pro.rotar_imagen(img, angulo)` |

- `fusion` / `fusion_ecualizada` → error 400 si no hay secundaria o si `actual.shape != secundaria.shape`.
- Cada operación tiene además una **etiqueta** para el historial (p. ej. `"Brillo +0.20"`, `"Rotar 90°"`), generada en `app.py`.

## 7. Histograma sin modificar `histograma()`

- En `app.py`, **antes** de importar `procesamiento`: `import matplotlib; matplotlib.use("Agg")`. Con Agg, el `plt.show()` dentro de `histograma` no abre ventana (solo emite un `UserWarning`, que se silencia).
- La función auxiliar nueva `histograma_base64` llama a `histograma(img)`, toma la figura activa (`plt.gcf()`), la guarda con `savefig` en memoria y la cierra con `plt.close(fig)`.
- `pyplot` no es seguro entre hilos y Flask atiende peticiones en paralelo → todo uso de `pyplot` va dentro de un `threading.Lock` en `app.py`.

## 8. Cambios aprobados en `procesamiento.py`

### 8.1 Modificación: `image_binarizar`
Se agrega el parámetro `umbral` con default 0.5 (el comportamiento sin parámetro no cambia):

```python
def image_binarizar(img, umbral=0.5):
    gris = (img[:, :, 0] + img[:, :, 1] + img[:, :, 2]) / 3
    img_binarizada = gris > umbral
    return img_binarizada
```

### 8.2 Funciones auxiliares nuevas
Se agregan **al final** del archivo, bajo un comentario `# Funciones auxiliares para la aplicación web`. No se toca ninguna función existente.

| Función | Qué hace |
|---|---|
| `leer_imagen_jpg(archivo)` | `plt.imread(archivo, format="jpg") / 255`; si es 2D → 3 canales |
| `a_tres_canales(img)` | Convierte bool → float y, si `img.ndim == 2`, `np.dstack([img, img, img])` |
| `recortar_rango(img)` | `np.clip(img, 0, 1)` |
| `normalizar_salida(img)` | `recortar_rango(a_tres_canales(img))` |
| `imagen_a_base64(img)` | `plt.imsave(BytesIO, img, format="jpg")` → data URL base64 |
| `imagen_a_bytes_jpg(img)` | Igual que la anterior pero devuelve los bytes (para descargar) |
| `histograma_base64(img)` | Llama `histograma(img)`, captura la figura, `savefig` PNG → data URL base64 |

### 8.3 Función nueva: `rotar_imagen`
`rotarImg` queda **intacta** (no funciona bien: a 90° pierde la mitad, a 180° casi todo negro, ~50 s con 1920×1080). Se agrega una función nueva, también en el grupo de funciones del taller 9:

```python
def rotar_imagen(img, angulo):
    """Rota una imagen (gris o color) en sentido antihorario, expandiendo el lienzo."""
```

- **Mapeo inverso vectorizado** con `numpy` (sin `for`): se crea la malla de coordenadas del lienzo de salida con `np.indices`, se rota con la matriz inversa alrededor del centro y se toma el píxel más cercano (`np.round`) de la imagen original.
- Lienzo de salida: `alto' = ceil(|h·cos θ| + |w·sin θ|)`, `ancho' = ceil(|w·cos θ| + |h·sin θ|)`.
- Píxeles que caen fuera de la imagen original → negro (0).
- Funciona con imágenes 2D y 3D (aplica el mismo mapeo a todos los canales).
- 0° y 360° devuelven una copia sin cambios; 90°/180°/270° no pierden píxeles.
- Objetivo: < 1 s con 1920×1080, para permitir la vista en vivo.

## 9. Previsualización en vivo (frontend)

Tiempos medidos con `Gnomo.jpg` (1920×1080): procesar + codificar ≈ **0.5 s**; `histograma` ≈ **4 s**.

- Evento `input` del slider → **debounce ~150 ms** → `POST /api/previsualizar` → se actualiza **solo la imagen**.
- Evento `change` (al **soltar** el slider) → `POST /api/histograma-previa` → se actualiza el histograma de la procesada.
- Cada nueva petición cancela la anterior del mismo tipo con `AbortController`, para que una respuesta vieja no pise a una nueva.
- Indicador "Procesando…" mientras hay una petición en curso (imagen e histograma por separado).
- Operaciones sin parámetros (negativo, grises, fusión): la previsualización se dispara al seleccionarlas.
- **Aplicar** → `POST /api/aplicar` (devuelve imagen + histograma); luego los controles vuelven a sus valores por defecto.
- **Restablecer** → los controles vuelven a sus valores por defecto y el visor vuelve a la imagen actual (descarta la vista previa).
- Botones de opción (canal, técnica, tipo de contraste, factor de zoom, atajos de rotación) disparan la vista previa **y** el histograma al hacer clic.

### 9.1 Visor (solo frontend)
- **Antes | Después:** dos `<img>` superpuestas; la de "después" se recorta con `clip-path: inset(0 0 0 X%)` según la posición del divisor (eventos `pointer`).
- **Zoom de la vista:** `transform: scale()` sobre el contenedor de la imagen; "Ajustar" calcula la escala para que quepa.
- **Barra de estado:** la imagen mostrada se dibuja en un `<canvas>` oculto; en `mousemove` se calcula `x, y` en píxeles de la imagen (considerando la escala) y se lee `getImageData(x, y, 1, 1)`.
- **Recuadro de Zoom:** `<div>` absoluto sobre la imagen con tamaño `zoom_area` escalado y centrado.

## 10. Rendimiento (riesgos conocidos)

| Riesgo | Causa | Mitigación |
|---|---|---|
| `histograma` tarda ~4 s | `plt.hist` sobre ~2 M valores × 3 canales + `imshow` | Solo al soltar el slider / Aplicar; indicador de carga |
| Vista en vivo ~0.5 s con fotos de 1920×1080 (más con fotos más grandes) | Procesa la imagen completa y la codifica a JPEG | Debounce + cancelación |
| Rotación lenta | `rotarImg` usa dos `for` anidados (~50 s) | Se usa `rotar_imagen` vectorizada (§8.3) |
| Memoria del historial | Una copia completa por paso | Aceptado (app local) |

## 11. Ejecución

```bash
pip install flask
python app.py     # http://127.0.0.1:5000
```

- `requirements.txt` documenta `flask`, `numpy` y `matplotlib`.
- Puerto **5000** (default de Flask), `app.run(debug=True)`.
- `MAX_CONTENT_LENGTH` sin definir (sin límite de tamaño, RNF-07).

## 12. Decisiones tomadas

| ID | Decisión |
|---|---|
| T1 | Flask instalado **globalmente** con `pip install flask`. |
| T2 | Funciones auxiliares como funciones **nuevas** en `procesamiento.py` (§8.2), sin tocar las existentes. |
| T3 | Imagen en vivo; histograma de la procesada al **soltar el slider** o al **Aplicar**. `histograma` sin cambios. |
| T4 | Flask con plantilla HTML + CSS + JS puro, sin frameworks. Diseño en `designreference.md`. |
| T5 | Puerto 5000 *(default, no preguntado)*. |
| T6 | Nueva imagen principal → se borra la secundaria *(default, no preguntado)*. |
| T7 | Historial sin límite *(default, no preguntado)*. |

## 13. Preguntas abiertas

Ninguna.

## 14. Cambios en v1.1 (derivados de `designreference.md`)

| Cambio | Sección |
|---|---|
| Estado con `pasos` y `nombre_archivo`; `Estado` JSON con `pasos` y `nombre_archivo` | §4, §5 |
| `/api/cargar-secundaria` devuelve la miniatura; nueva ruta `/api/histograma-actual` | §5 |
| `binarizar` con `invertir`; `rotar` con `rotar_imagen` (0°–360°, con vista en vivo) | §6 |
| Función nueva `rotar_imagen` | §8.3 |
| Restablecer, botones de opción y visor (Antes \| Después, zoom de vista, barra de estado, recuadro de zoom) | §9 |
