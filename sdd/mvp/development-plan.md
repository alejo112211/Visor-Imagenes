# Development Plan — Visor y Editor de Imágenes (MVP)

> **Estado:** v1.0 — **APROBADO** (2026-11-16) · **Fases 0–6 completadas** (2026-11-16)
> **Basado en:** `functional-spec.md` v1.1, `technical-spec.md` v1.1 y `designreference.md` v1.0 (aprobados)
> **Fecha:** 2026-11-16

---

## 1. Estrategia

- Construir **de adentro hacia afuera**: primero `procesamiento.py` (lógica), luego `app.py` (API), luego el frontend.
- Cada fase termina con una **verificación** concreta antes de pasar a la siguiente.
- Cada fase se muestra al usuario al terminar; no se avanza sin su visto bueno.
- Regla RNF-08: en `procesamiento.py` solo se hacen los cambios aprobados (§8 del technical-spec). Cualquier otro cambio se pregunta primero.

### Imágenes de prueba
`Gnomo.jpg` y `buho.jpg` (en `Talleres 8 y 9 Modulos/`), ambas de **1920×1080**, sirven para probar la fusión. Para el error de dimensiones (RF-02) se usa una tercera imagen JPG de otro tamaño, generada para la prueba.

## 2. Fases

### Fase 0 — Preparación
| # | Tarea | Resultado |
|---|---|---|
| 0.1 | `pip install flask` (global, T1) | Flask importable |
| 0.2 | Crear `requirements.txt` (`flask`, `numpy`, `matplotlib`) | Archivo creado |
| 0.3 | Crear carpetas `templates/`, `static/css/`, `static/js/` | Estructura del technical-spec §2 |

**Verificación:** `python -c "import flask, numpy, matplotlib"` sin errores.

### Fase 1 — `procesamiento.py` (cambios aprobados)
| # | Tarea | Ref. |
|---|---|---|
| 1.1 | Agregar `umbral=0.5` a `image_binarizar` + docstring | TS §8.1, RF-13 |
| 1.2 | Agregar `rotar_imagen(img, angulo)` vectorizada, debajo de `rotarImg` | TS §8.3, RF-14 |
| 1.3 | Agregar funciones auxiliares al final: `leer_imagen_jpg`, `a_tres_canales`, `recortar_rango`, `normalizar_salida`, `imagen_a_base64`, `imagen_a_bytes_jpg`, `histograma_base64` | TS §8.2 |

**Verificación** (scripts temporales, Q1):
- `image_binarizar(img)` sin umbral da el mismo resultado que antes; con umbral 0.2 / 0.8 cambia la proporción de blancos.
- `rotar_imagen`: 0° y 360° → igual a la original; 90° y 270° → dimensiones intercambiadas sin perder píxeles; 180° → imagen invertida; 45° → lienzo expandido; tiempo < 1 s con 1920×1080.
- `leer_imagen_jpg(Gnomo.jpg)` → `(1080, 1920, 3)`, `float`, rango 0–1.
- `histograma_base64` devuelve un data URL PNG y no deja figuras abiertas.
- `diff` contra el original de `Talleres 8 y 9 Modulos`: **ninguna función existente cambió** salvo `image_binarizar`.

### Fase 2 — `app.py` (backend)
| # | Tarea | Ref. |
|---|---|---|
| 2.1 | Esqueleto Flask: backend Agg antes de importar `procesamiento`, `Lock` de pyplot, estado global, ruta `/` | TS §3, §4, §7 |
| 2.2 | `/api/cargar` y `/api/cargar-secundaria` (validación JPG y dimensiones) | RF-01, RF-02 |
| 2.3 | Tabla `OPERACIONES` + validación de parámetros + etiquetas del historial | TS §6 |
| 2.4 | `/api/previsualizar`, `/api/histograma-previa`, `/api/histograma-actual` | TS §5 |
| 2.5 | `/api/aplicar`, `/api/deshacer`, `/api/reiniciar` | RF-16, RF-19 |
| 2.6 | `/api/descargar` | RF-17 |
| 2.7 | Reglas de fusión (sin secundaria / tamaño distinto) | RF-06, RF-07 |

**Verificación** (con el cliente de pruebas de Flask, sin navegador):
- Cargar Gnomo → 200, dimensiones `[1080, 1920]`.
- Cargar un PNG o un TXT → 400 con mensaje en español.
- Cargar buho como B → 200. Cargar una imagen de otro tamaño como B → 400 con el mensaje de RF-02.
- Cada una de las 14 operaciones en `/api/previsualizar` → 200 y el estado no cambia.
- Parámetros fuera de rango → 400.
- Aplicar ×3 → `pasos` con 3 elementos; Deshacer → 2; Reiniciar → 0 y la imagen igual a la original.
- Aplicar zoom → fusión deshabilitada con el aviso correcto.
- `/api/descargar` → JPG válido.
- `app.py` no importa `numpy` (RNF-03).

### Fase 3 — Maquetación y tema (HTML + CSS)
| # | Tarea | Ref. |
|---|---|---|
| 3.1 | `index.html`: grid de 3 columnas + barra superior, con contenido estático | DR §2 |
| 3.2 | `styles.css`: variables de color, fuentes, botones de 44 px, bordes, estados (hover, foco, deshabilitado) | DR §1, §4 |
| 3.3 | Menú de herramientas con íconos SVG lineales | DR §2.2 |
| 3.4 | Visor: fondo de puntos, selector de vistas, controles de zoom, barra de estado, estado vacío | DR §2.3 |
| 3.5 | Columna derecha: parámetros, histograma, historial | DR §2.4 |
| 3.6 | Los 13 paneles de herramienta (HTML) | DR §3 |
| 3.7 | Responsive (< 1100 px y < 760 px) | DR §2.5 |

**Verificación:** abrir la página en el navegador y revisar con capturas a 1440 px, 1000 px y 400 px de ancho, comparándolas con el diagrama de `designreference.md`.

### Fase 4 — Lógica del frontend (JS)
| # | Tarea | Ref. |
|---|---|---|
| 4.1 | Cliente de la API (`fetch`, errores → toast) | TS §5 |
| 4.2 | Abrir imagen / Cargar imagen B; nombre de archivo; habilitar menú | RF-01, RF-02 |
| 4.3 | Selección de herramienta → mostrar su panel | DR §3 |
| 4.4 | Vista previa en vivo: debounce, `AbortController`, "Procesando…" | TS §9 |
| 4.5 | Histograma al soltar el slider / al hacer clic en una opción | TS §9, RF-15 |
| 4.6 | Aplicar, Restablecer, Deshacer, Reiniciar, Descargar; historial | RF-16, RF-17, RF-19 |
| 4.7 | Habilitar/deshabilitar controles según `Estado` (fusión, deshacer…) | TS §5 |
| 4.8 | Panel Histograma (gráfico grande) | RF-15 |

**Verificación:** recorrer en el navegador cada herramienta con Gnomo + buho.

### Fase 5 — Visor
| # | Tarea | Ref. |
|---|---|---|
| 5.1 | Vistas Resultado / Original / Antes \| Después (divisor arrastrable) | RF-18, TS §9.1 |
| 5.2 | Zoom de la vista (−, +, Ajustar) | RF-18 |
| 5.3 | Barra de estado: tamaño, cursor, RGB bajo el mouse | RF-18 |
| 5.4 | Recuadro del área de zoom | DR §2.3 |
| 5.5 | El histograma sigue a la vista activa | RF-15, D-12 |

**Verificación:** RGB bajo el mouse sobre una zona conocida (±3); el divisor funciona con mouse y táctil; el recuadro coincide con el resultado del zoom.

### Fase 6 — Verificación final
- Recorrer la **lista de aceptación** (§3) completa en el navegador.
- Revisar con el teclado (Tab/Enter) y los `aria-label`.
- Comprobar que `Talleres 8 y 9 Modulos/procesamiento.py` sigue **intacto**.
- Escribir `README.md` con instrucciones de ejecución (Q3).

## 3. Lista de aceptación (Fase 6)

| RF | Prueba | ✓ |
|---|---|---|
| RF-01 | Abrir Gnomo.jpg se muestra con su histograma; un PNG muestra un error | ☑ |
| RF-02 | B de otro tamaño → error con dimensiones; buho → aceptada | ☑ |
| RF-03/04 | R, G, B, C, M, Y coloreados | ☑ |
| RF-05 | Negativo | ☑ |
| RF-06/07 | Fusión simple y ecualizada (25/50/75); fusión deshabilitada tras un zoom | ☑ |
| RF-08 | Las 3 técnicas de grises, con su fórmula visible | ☑ |
| RF-09/10 | Brillo global y por canal, de −1 a +1 | ☑ |
| RF-11 | Contraste claras/oscuras, 0.1–3.0 | ☑ |
| RF-12 | Zoom central ×1–×5 con recuadro | ☑ |
| RF-13 | Binarizar con umbral e "Invertir" | ☑ |
| RF-14 | Rotar ↺90°, ↻90°, 180° y 45° a color, en vivo | ☑ |
| RF-15 | El histograma sigue a la vista; panel grande | ☑ |
| RF-16 | Deshacer y Reiniciar | ☑ |
| RF-17 | Descargar JPG | ☑ |
| RF-18 | Vistas, zoom de vista, barra de estado | ☑ |
| RF-19 | Historial con parámetros | ☑ |
| RNF-03 | `app.py` sin numpy | ☑ |
| RNF-08 | Solo los cambios aprobados en `procesamiento.py` | ☑ |

## 4. Riesgos

| Riesgo | Plan |
|---|---|
| El histograma tarda ~4 s | Ya mitigado en el diseño (solo al soltar / Aplicar) |
| La vista previa de ~0.5 s se siente lenta | Debounce + cancelación; si molesta, se discute con el usuario (no se reduce la imagen sin aprobación) |
| `rotar_imagen` no llega a < 1 s | Medir en la Fase 1; si no se cumple, avisar antes de seguir |
| Google Fonts sin internet | Fuentes de respaldo del sistema (DR §1.2) |

## 5. Orden y entregas

```
Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 → Fase 5 → Fase 6
 prep.    lógica    API      maqueta   JS        visor     cierre
```

Al final de cada fase: resumen al usuario + resultado de la verificación.

## 6. Preguntas abiertas

| ID | Pregunta | Estado |
|---|---|---|
Ninguna.

## 7. Decisiones tomadas

| ID | Decisión |
|---|---|
| Q1 | Las pruebas se ejecutan con **scripts temporales fuera del proyecto**; se muestra el resultado al usuario. Sin `pytest`. |
| Q2 | **Sin git.** La comparación con el original de `procesamiento.py` se hace con `diff` contra `Talleres 8 y 9 Modulos/procesamiento.py`. |
| Q3 | **Sí** se incluye `README.md` (qué es, instalación, ejecución, dónde están los specs). |
| Q4 | Se **para al final de cada fase** para revisión del usuario. |

## 8. Cierre (2026-11-16)

Fases 0–6 completadas. Todas las verificaciones pasan:

| Verificación | Resultado |
|---|---|
| Fase 1 — `procesamiento.py` (24 comprobaciones) | ✓ |
| Fase 2 — API con el cliente de pruebas de Flask (53) | ✓ |
| Fase 4 — interfaz en Chrome (43) | ✓ |
| Fase 5 — visor en Chrome (33) | ✓ |
| Fase 6 — lista de aceptación + accesibilidad (53) | ✓ |
| Original de `Talleres 8 y 9 Modulos/procesamiento.py` | Intacto (última modificación 2026-10-28) |

Cambios menores respecto a los specs, registrados durante el desarrollo:
- El historial del servidor guarda también el histograma de cada paso (Deshacer instantáneo) — technical-spec §4.
- "Abrir imagen" / "Cargar imagen B" son `<button>` (no `<label>`) para poder usarlos con teclado.
- Con la herramienta Histograma activa se oculta el histograma pequeño, para no mostrarlo dos veces.
- En Zoom, al arrastrar "Tamaño del área" se mueve el recuadro al instante y la vista previa se pide al soltar.
