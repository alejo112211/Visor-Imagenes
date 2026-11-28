import matplotlib.pyplot as plt
import numpy as np


def capa_rgb(img, capa):
    """Aísla una capa específica (Canal) de una imagen en formato RGB.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada en formato RGB.
        capa (int): Índice de la capa a aislar (0 para Rojo, 1 para Verde, 
                    2 para Azul). Cualquier otro valor devuelve la imagen original.

    Retorna:
        numpy.ndarray: Imagen procesada con la capa seleccionada.
    """
    img_capa = np.copy(img)
    
    if capa == 0:
        img_capa[:, :, 1] = img_capa[:, :, 2] = 0
    elif capa == 1:
        img_capa[:, :, 0] = img_capa[:, :, 2] = 0
    elif capa == 2:
        img_capa[:, :, 0] = img_capa[:, :, 1] = 0
    else:
        img_capa = img
        
    return img_capa


def capa_cmyk(img, capa):
    """Aísla una capa específica de una imagen procesada bajo un esquema CMYK.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada.
        capa (int): Índice de la capa a aislar. Cualquier otro valor 
                    devuelve la imagen original.

    Retorna:
        numpy.ndarray: Imagen procesada con la capa seleccionada.
    """
    img_capa = np.copy(img)
    
    if capa == 0:
        img_capa[:, :, 1] = img_capa[:, :, 2] = 1
    elif capa == 1:
        img_capa[:, :, 0] = img_capa[:, :, 2] = 1
    elif capa == 2:
        img_capa[:, :, 0] = img_capa[:, :, 1] = 1
    else:
        img_capa = img
        
    return img_capa


def negativo(img):
    """Calcula la inversión o negativo de una imagen normalizada.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada con valores en el rango [0, 1].

    Retorna:
        numpy.ndarray: Imagen con los valores invertidos (negativo).
    """
    return 1 - img


def fusion_images(img1: np.ndarray, img2: np.ndarray) -> np.ndarray:
    """Suma directa de dos imágenes pixel a pixel.

    Parameters
    ----------
    img1 : np.ndarray
        Primera imagen en formato array de NumPy.
    img2 : np.ndarray
        Segunda imagen en formato array de NumPy del mismo tamaño.

    Returns
    -------
    np.ndarray
        Imagen resultante de la suma de ambas imágenes.
    """
    suma = img1 + img2
    return suma


def fusion_ecualizando(
    img1: np.ndarray, img2: np.ndarray, factor: float
) -> np.ndarray:
    """Mezcla ponderada de dos imágenes según un factor de ponderación.

    Parameters
    ----------
    img1 : np.ndarray
        Primera imagen en formato array de NumPy.
    img2 : np.ndarray
        Segunda imagen en formato array de NumPy.
    factor : float
        Ponderación de la primera imagen (valor entre 0.0 y 1.0).

    Returns
    -------
    np.ndarray
        Imagen fusionada linealmente.
    """
    fusion = img1 * factor + img2 * (1 - factor)
    return fusion


def grises_tecnica_promedio(img: np.ndarray) -> np.ndarray:
    """Convierte una imagen RGB a escala de grises usando el promedio de los canales.

    Parameters
    ----------
    img : np.ndarray
        Imagen de entrada en formato RGB (filas, columnas, 3).

    Returns
    -------
    np.ndarray
        Imagen monocromática de 2D.
    """
    img_gris_1 = (img[:, :, 0] + img[:, :, 1] + img[:, :, 2]) / 3
    return img_gris_1


def grises_tecnica_luminosidad(img: np.ndarray) -> np.ndarray:
    """Convierte una imagen RGB a escala de grises aplicando la ponderación ITU-R BT.601.

    Parameters
    ----------
    img : np.ndarray
        Imagen de entrada en formato RGB (filas, columnas, 3).

    Returns
    -------
    np.ndarray
        Imagen monocromática ajustada por percepción de luminosidad humana.
    """
    img_gris_2 = (
        0.299 * img[:, :, 0] + 0.587 * img[:, :, 1] + 0.114 * img[:, :, 2]
    )
    return img_gris_2


def grises_tecnica_midgray(img: np.ndarray) -> np.ndarray:
    """Convierte una imagen RGB a escala de grises mediante el método Midgray (desaturación).

    Calcula el promedio entre el valor máximo y mínimo del canal RGB por píxel.

    Parameters
    ----------
    img : np.ndarray
        Imagen de entrada en formato RGB (filas, columnas, 3).

    Returns
    -------
    np.ndarray
        Imagen monocromática en escala de grises.
    """
    max_channel = np.maximum(
        img[:, :, 0], np.maximum(img[:, :, 1], img[:, :, 2])
    )
    min_channel = np.minimum(
        img[:, :, 0], np.minimum(img[:, :, 1], img[:, :, 2])
    )
    img_gris_3 = (max_channel + min_channel) / 2
    return img_gris_3


#De aca en adelante son funciones del taller 9

def imagen_con_brillo(img, brillo):
    """Aplica un valor de brillo a toda la imagen.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada.
        brillo (int o float): Valor de brillo a sumar.

    Devuelve:
        numpy.ndarray: Imagen resultante con el brillo modificado.
    """
    imagen_brillo = img + brillo
    return imagen_brillo


def imagen_con_canal(img, canal, brillo):
    """Modifica el brillo de un canal de color específico de la imagen.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada en formato multicanal.
        canal (int): Índice del canal a modificar (ej. 0 para rojo, 1 para verde,
          2 para azul).
        brillo (int o float): Valor de brillo a sumar en el canal seleccionado.

    Devuelve:
        numpy.ndarray: Imagen con el canal modificado.
    """
    img_canal = np.copy(img)
    img_canal[:, :, canal] = img[:, :, canal] + brillo
    return img_canal


def imagen_con_contraste(img, contraste, tipo_contraste):
    """Aplica una transformación de contraste basada en funciones logarítmicas o exponenciales.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada.
        contraste (float): Factor de escala para el contraste.
        tipo_contraste (int): Tipo de contraste (1 para zonas oscuras con
          logaritmo, 2 para zonas claras con exponencial).

    Devuelve:
        numpy.ndarray: Imagen con el contraste aplicado.
    """
    if tipo_contraste == 1:
        contraste_zonas_oscuras = contraste * np.log10(1 + img)
        return contraste_zonas_oscuras
    if tipo_contraste == 2:
        contraste_zonas_claras = contraste * np.exp(img - 1)
        return contraste_zonas_claras


def image_zoom(img, zoom_area, zoom_factor):
    """Realiza un acercamiento (zoom) en el área central de la imagen.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada.
        zoom_area (int): Tamaño de la región central a recortar.
        zoom_factor (int): Factor de ampliación mediante repetición de píxeles.

    Devuelve:
        numpy.ndarray: Imagen ampliada con zoom.
    """
    h, w = img.shape[:2]

    start_row = h // 2 - zoom_area // 2
    end_row = h // 2 + zoom_area // 2
    start_col = w // 2 - zoom_area // 2
    end_col = w // 2 + zoom_area // 2

    recorte = img[start_row:end_row, start_col:end_col]
    zoom = np.kron(recorte, np.ones((zoom_factor, zoom_factor, 1)))
    return zoom


def image_binarizar(img, umbral=0.5):
    """Binariza una imagen a partir de un promedio de canales y un umbral.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada en color.
        umbral (float): Valor entre 0 y 1. Los píxeles cuyo promedio supera
          el umbral quedan en blanco; el resto, en negro. Por defecto 0.5.

    Devuelve:
        numpy.ndarray: Imagen binarizada en formato booleano.
    """
    gris = (img[:, :, 0] + img[:, :, 1] + img[:, :, 2]) / 3
    img_binarizada = gris > umbral
    return img_binarizada


def rotarImg(a, ang):
    """Rota una imagen en sentido antihorario por un ángulo dado.

    Parámetros:
        a (numpy.ndarray): Imagen de entrada representada como un arreglo 2D.
        ang (float): Ángulo de rotación en grados. Debe estar en el rango (0, π]
          radianes.

    Devuelve:
        numpy.ndarray: Imagen rotada con el mismo tipo de datos que la imagen de
        entrada.

    Excepciones:
        ValueError: Si el ángulo está fuera del rango esperado (0 < ang <= π).
    """
    ang = np.radians(ang)  # Convertir a radianes
    m, n = a.shape
    cos_ang = np.cos(ang)
    sin_ang = np.sin(ang)

    if ang > 0 and ang <= np.pi / 2:
        c = int(round(m * sin_ang + n * cos_ang)) + 1
        d = int(round(m * cos_ang + n * sin_ang)) + 1
        b = np.zeros((c, d), dtype=a.dtype)

        for i in range(c):
            for j in range(d):
                iii = i - int(n * sin_ang) - 1
                ii = int(round(j * sin_ang + iii * cos_ang))
                jj = int(round(j * cos_ang - iii * sin_ang))
                if 0 <= ii < m and 0 <= jj < n:
                    b[i, j] = a[ii, jj]

    elif ang > np.pi / 2 and ang <= np.pi:
        c = int(round(m * sin_ang - n * cos_ang)) + 1
        d = (
            int(round(m * sin_ang - n * cos_ang)) + 1
        )  # Nota: el código original mantiene esta estructura exacta del fuente
        e = -n * cos_ang
        b = np.zeros((c, d), dtype=a.dtype)

        for i in range(c):
            iii = c - i - 1
            for j in range(d):
                jjj = d - j - 1
                ii = int(round(jjj * sin_ang + iii * cos_ang))
                jj = int(round(jjj * cos_ang - iii * sin_ang))
                if 0 <= ii < m and 0 <= jj < n:
                    b[i, j] = a[ii, jj]
    else:
        raise ValueError("Ángulo fuera del rango esperado (0 < ang <= π)")

    return b


def rotar_imagen(img, angulo):
    """Rota una imagen (gris o color) en sentido antihorario, expandiendo el lienzo.

    Usa mapeo inverso vectorizado con numpy: para cada píxel del lienzo de
    salida se calcula de qué píxel de la imagen original proviene (vecino
    más cercano). Los píxeles que caen fuera de la imagen quedan en negro.

    Parámetros:
        img (numpy.ndarray): Imagen 2D (gris) o 3D (color).
        angulo (float): Ángulo de rotación en grados (0 a 360).

    Devuelve:
        numpy.ndarray: Imagen rotada, del mismo tipo de datos que la entrada.
    """
    theta = np.radians(angulo % 360)
    # Redondear evita errores como cos(90°) = 6e-17
    cos_t = np.round(np.cos(theta), 12)
    sin_t = np.round(np.sin(theta), 12)

    h, w = img.shape[:2]
    alto = int(np.ceil(np.round(abs(h * cos_t) + abs(w * sin_t), 6)))
    ancho = int(np.ceil(np.round(abs(w * cos_t) + abs(h * sin_t), 6)))

    # Centros de la imagen original y del lienzo de salida
    cy, cx = (h - 1) / 2, (w - 1) / 2
    cy_sal, cx_sal = (alto - 1) / 2, (ancho - 1) / 2

    # Coordenadas de los píxeles de salida, relativas al centro
    # (columna y fila por separado; numpy las combina por broadcasting)
    dy = (np.arange(alto) - cy_sal)[:, None]
    dx = (np.arange(ancho) - cx_sal)[None, :]

    # Rotación inversa: de la salida a la imagen original
    fila_origen = np.rint(cy + dx * sin_t + dy * cos_t).astype(np.int32)
    col_origen = np.rint(cx + dx * cos_t - dy * sin_t).astype(np.int32)

    dentro = (
        (fila_origen >= 0) & (fila_origen < h)
        & (col_origen >= 0) & (col_origen < w)
    )

    # Se toman todos los píxeles (con índices limitados al borde)
    # y luego se ponen en negro los que caen fuera de la imagen
    np.clip(fila_origen, 0, h - 1, out=fila_origen)
    np.clip(col_origen, 0, w - 1, out=col_origen)
    salida = img[fila_origen, col_origen]
    salida[~dentro] = 0
    return salida


def histograma(img):
    """Calcula y grafica los histogramas individuales para cada canal de color (R, G, B) de una imagen.

    Parámetros:
        img (numpy.ndarray): Imagen de entrada a color.
    """

    # Asegurar que los valores estén entre 0-255
    if img.max() <= 1.0:
        img = (img * 255).astype(np.uint8)

    # Separar canales
    R = img[..., 0]
    G = img[..., 1]
    B = img[..., 2]

    # Crear figura para mostrar los histogramas por canal
    plt.figure(figsize=(10, 6))
    plt.subplot(4, 1, 1)
    plt.axis("off")
    plt.imshow(img)

    # Histograma canal rojo
    plt.subplot(4, 1, 2)
    plt.hist(R.ravel(), bins=256, color="red", alpha=0.7)
    plt.title("Histograma del canal Rojo")
    plt.xlabel("Intensidad")
    plt.ylabel("Frecuencia")

    # Histograma canal verde
    plt.subplot(4, 1, 3)
    plt.hist(G.ravel(), bins=256, color="green", alpha=0.7)
    plt.title("Histograma del canal Verde")
    plt.xlabel("Intensidad")
    plt.ylabel("Frecuencia")

    # Histograma canal azul
    plt.subplot(4, 1, 4)
    plt.hist(B.ravel(), bins=256, color="blue", alpha=0.7)
    plt.title("Histograma del canal Azul")
    plt.xlabel("Intensidad")
    plt.ylabel("Frecuencia")

    plt.tight_layout()
    plt.show()


# Funciones auxiliares para la aplicación web

import base64
import io
import warnings


def a_tres_canales(img):
    """Convierte una imagen a 3 canales en formato float.

    Parámetros:
        img (numpy.ndarray): Imagen 2D (gris o booleana) o 3D.

    Devuelve:
        numpy.ndarray: Imagen float de forma (alto, ancho, 3).
    """
    img = np.asarray(img, dtype=float)
    if img.ndim == 2:
        img = np.dstack([img, img, img])
    return img[:, :, :3]


def recortar_rango(img):
    """Recorta los valores de la imagen al rango [0, 1].

    Parámetros:
        img (numpy.ndarray): Imagen con valores posiblemente fuera de rango.

    Devuelve:
        numpy.ndarray: Imagen con valores entre 0 y 1.
    """
    return np.clip(img, 0, 1)


def normalizar_salida(img):
    """Deja el resultado de una operación listo para encadenar y mostrar.

    Parámetros:
        img (numpy.ndarray): Resultado de una operación (2D, 3D o booleano).

    Devuelve:
        numpy.ndarray: Imagen float (alto, ancho, 3) con valores entre 0 y 1.
    """
    return recortar_rango(a_tres_canales(img))


def leer_imagen_jpg(archivo):
    """Lee un archivo JPG y lo normaliza al rango [0, 1].

    Parámetros:
        archivo (str o archivo binario): Ruta o archivo JPG.

    Devuelve:
        numpy.ndarray: Imagen float (alto, ancho, 3) con valores entre 0 y 1.
    """
    img = np.array(plt.imread(archivo, format="jpg")) / 255
    return a_tres_canales(img)


def imagen_a_bytes_jpg(img):
    """Codifica una imagen como archivo JPG en memoria.

    Parámetros:
        img (numpy.ndarray): Imagen con valores entre 0 y 1.

    Devuelve:
        bytes: Contenido del archivo JPG.
    """
    buffer = io.BytesIO()
    plt.imsave(buffer, normalizar_salida(img), format="jpg",
               pil_kwargs={"quality": 92})
    return buffer.getvalue()


def imagen_a_base64(img):
    """Codifica una imagen como data URL JPG para mostrarla en la web.

    Parámetros:
        img (numpy.ndarray): Imagen con valores entre 0 y 1.

    Devuelve:
        str: Cadena "data:image/jpeg;base64,...".
    """
    datos = base64.b64encode(imagen_a_bytes_jpg(img)).decode("ascii")
    return "data:image/jpeg;base64," + datos


def histograma_base64(img):
    """Genera el histograma con la función histograma() y lo devuelve como data URL PNG.

    La figura que crea histograma() se captura y se cierra, en vez de
    mostrarse en una ventana (requiere el backend "Agg" de matplotlib).

    Parámetros:
        img (numpy.ndarray): Imagen a color con valores entre 0 y 1.

    Devuelve:
        str: Cadena "data:image/png;base64,...".
    """
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # plt.show() en Agg emite un aviso
        histograma(img)
    figura = plt.gcf()
    buffer = io.BytesIO()
    figura.savefig(buffer, format="png")
    plt.close(figura)
    datos = base64.b64encode(buffer.getvalue()).decode("ascii")
    return "data:image/png;base64," + datos
