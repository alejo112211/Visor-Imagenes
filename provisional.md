Crea una aplicación web en Python usando Flask que funcione como un visor y editor de imágenes. 

Requisitos principales:
1. Interfaz y carga:
   - Interfaz web limpia donde el usuario pueda subir una imagen principal (y una segunda imagen opcional para fusiones) desde su computador.
   - Vista previa en tiempo real de la imagen original, la imagen procesada y su histograma.

2. Arquitectura modular (estricto):
   - Toda la lógica de procesamiento debe estar separada exclusivamente en un archivo llamado `procesamiento.py` en la carpeta llamada Talleres 8 y 9 Modulos.
   - En `procesamiento.py` usa únicamente `numpy` y `matplotlib` (para lectura/escritura/gráficos de imágenes como arrays, sin usar OpenCV ni PIL para los filtros).
   - El archivo principal de Flask (`app.py`) solo debe encargarse de las rutas, recibir parámetros del frontend, llamar a las funciones de `procesamiento.py` y devolver las imágenes resultantes.

3. Funciones requeridas en `procesamiento.py`:
   - Aislamiento de canales: R, G, B y C, M, Y, K.
   - Negativo de la imagen.
   - Fusión de 2 imágenes (redimensionando o recortando para asegurar que ambas tengan el mismo tamaño antes de operar).
   - Fusión ecualizada de 2 imágenes (usando un factor/slider tipo ecualizador de peso alfa entre ambas).
   - Escala de grises por 3 técnicas: promedio, luminosidad y midgray (luminosidad media).
   - Ajuste de brillo global y ajuste de brillo por canal específico (R, G o B).
   - Ajuste de contraste para zonas oscuras y zonas claras (corrección gamma o curvas por tramos).
   - Zoom a una región específica de la imagen (por coordenadas o porcentaje de recorte).
   - Binarización (umbral ajustable).
   - Rotación de la imagen (por ángulo).
   - Generación y visualización del histograma RGB/escala de grises de la imagen resultante.

## Para la interfaz:
Tema oscuro: fondo #121418, paneles #1A1D23, superficies #22262E, bordes #2E333C, texto #E8EAED, texto secundario #A0A7B4, acento #6AA5FF. Fuentes Inter (interfaz) y JetBrains Mono (números y fórmulas). Íconos SVG lineales, sin emojis. Bordes redondeados de 8–12 px y botones de al menos 44 px de alto.
Layout con CSS Grid:
- Barra superior: logo, nombre del archivo, "Abrir imagen", "Cargar imagen B", deshacer, rehacer y "Descargar".
- Columna izquierda (250 px): menú de herramientas agrupado en Color (RGB, CMY, Negativo, Escala de grises), Ajustes (Brillo, Canal + brillo, Contraste, Binarizar), Fusión (Fusión de 2 imágenes, Fusión con ecualizador), Transformar (Zoom, Rotar) y Análisis (Histograma).
- Centro: la imagen sobre un fondo con patrón de puntos; selector Resultado / Original / Antes | Después; controles de zoom de la vista; barra inferior con tamaño, posición del cursor y valor RGB del píxel bajo el mouse.
- Columna derecha (320 px): panel de parámetros de la herramienta activa con botones "Restablecer" y "Aplicar", un histograma pequeño dibujado en <canvas> con pestañas RGB / R / G / B / Lum, y un historial de operaciones.
En pantallas angostas las columnas se apilan.

Panel de cada herramienta:
- RGB / CMY: tres botones de canal con su color.
- Negativo: botón "Invertir colores".
- Fusión: miniaturas A y B y un deslizador alpha.
- Fusión con ecualizador: 5 deslizadores verticales (Sombras, Bajos, Medios, Altos, Luces) y preajustes.
- Escala de grises: radios Promedio / Luminosidad / Midgray, cada uno con su fórmula.
- Brillo: deslizador ×0–×3 con campo numérico.
- Canal + brillo: botones R/G/B y deslizador de factor.
- Contraste: botones Zonas claras / Zonas oscuras y deslizador de intensidad.
- Zoom: Como se adapte mejor al archivo procesamiento.py
- Binarizar: deslizador de umbral, la línea del umbral dibujada sobre el histograma y una casilla "Invertir".
- Rotar: botones ↺90°, ↻90°, 180°, tambien que se ajuste a los requerimientos.
- Histograma: gráfico grande y tabla de estadísticas.