# Visor de Imágenes

Aplicación web local (Flask) para cargar imágenes **JPG** y aplicarles, en cadena, técnicas de procesamiento digital de imágenes implementadas con `numpy` y `matplotlib`. Las funciones de procesamiento vienen de los Talleres 8 y 9 de Computación Gráfica.

Muestra la imagen original, la imagen procesada y sus histogramas, con vista previa en vivo mientras se mueven los controles.

## Requisitos

- Python 3.10 o superior (probado con 3.13)
- `flask`, `numpy`, `matplotlib` (ver `requirements.txt`)

## Instalación y ejecución

```bash
pip install -r requirements.txt
python app.py
```

Abre **http://127.0.0.1:5000** en el navegador.

## Uso

1. **Abrir imagen**: carga la imagen principal (A), solo `.jpg` / `.jpeg`.
2. **Cargar imagen B** (opcional): segunda imagen para las fusiones. Debe tener **el mismo tamaño** que A.
3. Elige una herramienta en el menú de la izquierda y mueve sus controles: la imagen se actualiza en vivo y el histograma se actualiza al soltar el control.
4. **Aplicar** agrega la operación a la cadena. **Restablecer** descarta la vista previa.
5. **Deshacer** quita la última operación y **Reiniciar** vuelve a la imagen original.
6. **Descargar** guarda la imagen procesada como `imagen_procesada.jpg`.

### Herramientas

| Grupo | Herramienta | Función en `procesamiento.py` |
|---|---|---|
| Color | RGB, CMY | `capa_rgb`, `capa_cmyk` |
| | Negativo | `negativo` |
| | Escala de grises (promedio, luminosidad, midgray) | `grises_tecnica_*` |
| Ajustes | Brillo (−1 a +1) | `imagen_con_brillo` |
| | Canal + brillo | `imagen_con_canal` |
| | Contraste (zonas oscuras / claras) | `imagen_con_contraste` |
| | Binarizar (umbral, invertir) | `image_binarizar` (+ `negativo`) |
| Fusión | Fusión de 2 imágenes | `fusion_images` |
| | Fusión con ecualizador | `fusion_ecualizando` |
| Transformar | Zoom central (área + factor ×1–×5) | `image_zoom` |
| | Rotar (0°–360°, antihorario) | `rotar_imagen` |
| Análisis | Histograma | `histograma` |

### Visor

- **Resultado / Original / Antes | Después**: en Antes | Después, arrastra el divisor (o usa las flechas del teclado) para comparar la original con el resultado.
- **− / + / Ajustar**: zoom de la vista; no modifica la imagen.
- **Barra de estado**: tamaño, posición del cursor y valor RGB del píxel bajo el mouse.
- **Histograma**: haz clic sobre él (columna derecha o Análisis → Histograma) para verlo ampliado en una ventana; ciérrala con la **X**, con **Esc** o haciendo clic fuera.

## Estructura

```
visorImagenes/
├── app.py               # Flask: rutas, parámetros y estado (sin cálculos sobre la imagen)
├── procesamiento.py     # Toda la lógica de procesamiento (numpy + matplotlib)
├── requirements.txt
├── templates/index.html
├── static/css/styles.css
├── static/js/app.js     # Interfaz: vista previa en vivo, visor, historial
└── sdd/mvp/             # Especificaciones (Spec Driven Development)
```

## Notas sobre `procesamiento.py`

Es una copia de `Talleres 8 y 9 Modulos/procesamiento.py`, cuyo original no se modifica. La copia tiene estos cambios, aprobados en las especificaciones:

- `image_binarizar(img, umbral=0.5)`: se agregó el parámetro `umbral`. Sin el parámetro funciona igual que antes.
- `rotar_imagen(img, angulo)`: función **nueva**, vectorizada, a color y para 0°–360°. Se agregó porque `rotarImg` (que sigue intacta) pierde parte de la imagen a 90° y 180° y es muy lenta.
- Funciones auxiliares nuevas al final del archivo (lectura de JPG, conversión a 3 canales, recorte a 0–1, codificación base64 y captura del histograma).

## Rendimiento

Con imágenes de 1920×1080:

- La vista previa tarda entre 0.3 y 0.8 s. La rotación tarda unos 1.7 s.
- El histograma tarda unos 4–5 s, porque `histograma()` usa `plt.hist`. Por eso se calcula solo al soltar el control o al aplicar.

## Especificaciones

El proyecto se construyó con SDD; los documentos están en `sdd/mvp/`:

- `functional-spec.md`: qué hace la aplicación.
- `technical-spec.md`: cómo está construida (API, estado, funciones).
- `designreference.md`: diseño visual.
- `development-plan.md`: fases de desarrollo y lista de aceptación.
