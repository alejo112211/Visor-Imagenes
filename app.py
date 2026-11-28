"""Visor de Imágenes — servidor Flask.

Solo maneja rutas, recibe parámetros del frontend, llama a las funciones de
procesamiento.py y devuelve los resultados. Todo el cálculo sobre las
imágenes vive en procesamiento.py.
"""

import io
import threading

import matplotlib

matplotlib.use("Agg")  # Sin ventanas: necesario antes de importar pyplot

from flask import Flask, jsonify, render_template, request, send_file

import procesamiento as pro

app = Flask(__name__)

# Estado en memoria (app local de un solo usuario)
estado = {
    "original": None,          # imagen A, float (alto, ancho, 3) en 0–1
    "hist_original": None,     # histograma de la original (data URL)
    "secundaria": None,        # imagen B o None
    "actual": None,            # imagen actual de la cadena
    "hist_actual": None,       # histograma de la actual (data URL)
    "historial": [],           # estados anteriores: {"imagen", "histograma"}
    "pasos": [],               # descripción de cada operación aplicada
    "nombre_archivo": None,
    "nombre_secundaria": None,
}

# pyplot no es seguro entre hilos: el histograma se genera de a uno
lock_pyplot = threading.Lock()
# Evita que dos peticiones modifiquen el estado al mismo tiempo
lock_estado = threading.Lock()


class ErrorUsuario(Exception):
    """Error causado por una entrada inválida; se responde con HTTP 400."""


@app.errorhandler(ErrorUsuario)
def manejar_error_usuario(error):
    return jsonify({"error": str(error)}), 400


# ---------------------------------------------------------------------------
# Utilidades de la API
# ---------------------------------------------------------------------------

def histograma(img):
    with lock_pyplot:
        return pro.histograma_base64(img)


def requiere_imagen():
    if estado["actual"] is None:
        raise ErrorUsuario("Primero abre una imagen.")


def tamano(img):
    alto, ancho = img.shape[:2]
    return f"{ancho}×{alto}"


def aviso_fusion():
    """Devuelve el motivo por el que la fusión no está disponible, o None."""
    if estado["secundaria"] is None:
        return "Carga una segunda imagen para usar la fusión."
    if estado["actual"].shape != estado["secundaria"].shape:
        return ("La imagen actual cambió de tamaño y ya no coincide con la "
                "segunda imagen. Deshaz o reinicia para poder fusionar.")
    return None


def resumen_estado():
    actual = estado["actual"]
    aviso = aviso_fusion() if actual is not None else None
    return {
        "nombre_archivo": estado["nombre_archivo"],
        "nombre_secundaria": estado["nombre_secundaria"],
        "dimensiones": list(actual.shape[:2]) if actual is not None else None,
        "puede_deshacer": len(estado["historial"]) > 0,
        "pasos": list(estado["pasos"]),
        "tiene_secundaria": estado["secundaria"] is not None,
        "fusion_habilitada": actual is not None and aviso is None,
        "aviso_fusion": aviso,
    }


def leer_archivo_jpg(campo="imagen"):
    """Lee el JPG enviado en el formulario. Devuelve (imagen, nombre)."""
    archivo = request.files.get(campo)
    if archivo is None or archivo.filename == "":
        raise ErrorUsuario("No se recibió ningún archivo.")
    nombre = archivo.filename
    datos = archivo.read()
    es_jpg = nombre.lower().endswith((".jpg", ".jpeg"))
    firma_jpg = datos[:3] == b"\xff\xd8\xff"
    if not (es_jpg and firma_jpg):
        raise ErrorUsuario(
            f"«{nombre}» no es una imagen JPG. Solo se aceptan archivos .jpg o .jpeg."
        )
    try:
        imagen = pro.leer_imagen_jpg(io.BytesIO(datos))
    except Exception:
        raise ErrorUsuario(f"No se pudo leer «{nombre}». ¿El archivo está dañado?")
    return imagen, nombre


# ---------------------------------------------------------------------------
# Parámetros
# ---------------------------------------------------------------------------

def numero(params, nombre, minimo, maximo, entero=False):
    """Lee un parámetro numérico y valida que esté en [minimo, maximo]."""
    if nombre not in params:
        raise ErrorUsuario(f"Falta el parámetro «{nombre}».")
    try:
        valor = float(params[nombre])
    except (TypeError, ValueError):
        raise ErrorUsuario(f"El parámetro «{nombre}» debe ser un número.")
    if entero:
        if valor != int(valor):
            raise ErrorUsuario(f"El parámetro «{nombre}» debe ser un número entero.")
        valor = int(valor)
    if not minimo <= valor <= maximo:
        raise ErrorUsuario(
            f"El parámetro «{nombre}» debe estar entre {minimo} y {maximo}."
        )
    return valor


def opcion(params, nombre, opciones):
    """Lee un parámetro entero que debe ser una de las opciones dadas."""
    valor = numero(params, nombre, min(opciones), max(opciones), entero=True)
    if valor not in opciones:
        raise ErrorUsuario(f"Valor no válido para «{nombre}».")
    return valor


def booleano(params, nombre):
    return bool(params.get(nombre, False))


def con_signo(valor):
    return f"{valor:+.2f}"


CANALES_RGB = ("R", "G", "B")
CANALES_CMY = ("C", "M", "Y")


def secundaria_para_fusion():
    aviso = aviso_fusion()
    if aviso:
        raise ErrorUsuario(aviso)
    return estado["secundaria"]


# ---------------------------------------------------------------------------
# Operaciones: cada una devuelve (resultado, etiqueta para el historial)
# ---------------------------------------------------------------------------

def op_capa_rgb(img, p):
    capa = opcion(p, "capa", {0, 1, 2})
    return pro.capa_rgb(img, capa), f"Canal {CANALES_RGB[capa]}"


def op_capa_cmy(img, p):
    capa = opcion(p, "capa", {0, 1, 2})
    return pro.capa_cmyk(img, capa), f"Canal {CANALES_CMY[capa]}"


def op_negativo(img, p):
    return pro.negativo(img), "Negativo"


def op_fusion(img, p):
    return pro.fusion_images(img, secundaria_para_fusion()), "Fusión de 2 imágenes"


def op_fusion_ecualizada(img, p):
    factor = numero(p, "factor", 0, 1)
    resultado = pro.fusion_ecualizando(img, secundaria_para_fusion(), factor)
    return resultado, f"Fusión con ecualizador (A {factor:.2f})"


def op_gris_promedio(img, p):
    return pro.grises_tecnica_promedio(img), "Escala de grises (promedio)"


def op_gris_luminosidad(img, p):
    return pro.grises_tecnica_luminosidad(img), "Escala de grises (luminosidad)"


def op_gris_midgray(img, p):
    return pro.grises_tecnica_midgray(img), "Escala de grises (midgray)"


def op_brillo(img, p):
    brillo = numero(p, "brillo", -1, 1)
    return pro.imagen_con_brillo(img, brillo), f"Brillo {con_signo(brillo)}"


def op_brillo_canal(img, p):
    canal = opcion(p, "canal", {0, 1, 2})
    brillo = numero(p, "brillo", -1, 1)
    resultado = pro.imagen_con_canal(img, canal, brillo)
    return resultado, f"Brillo canal {CANALES_RGB[canal]} {con_signo(brillo)}"


def op_contraste(img, p):
    tipo = opcion(p, "tipo", {1, 2})
    contraste = numero(p, "contraste", 0.1, 3)
    zona = "oscuras" if tipo == 1 else "claras"
    resultado = pro.imagen_con_contraste(img, contraste, tipo)
    return resultado, f"Contraste zonas {zona} ×{contraste:.2f}"


def op_zoom(img, p):
    lado_menor = min(img.shape[:2])
    area = numero(p, "zoom_area", 10, lado_menor, entero=True)
    factor = numero(p, "zoom_factor", 1, 5, entero=True)
    return pro.image_zoom(img, area, factor), f"Zoom {area} px ×{factor}"


def op_binarizar(img, p):
    umbral = numero(p, "umbral", 0, 1)
    resultado = pro.image_binarizar(img, umbral)
    etiqueta = f"Binarizar {umbral:.2f}"
    if booleano(p, "invertir"):
        resultado = pro.negativo(pro.a_tres_canales(resultado))
        etiqueta += " (invertido)"
    return resultado, etiqueta


def op_rotar(img, p):
    angulo = numero(p, "angulo", 0, 360)
    return pro.rotar_imagen(img, angulo), f"Rotar {angulo:g}°"


OPERACIONES = {
    "capa_rgb": op_capa_rgb,
    "capa_cmy": op_capa_cmy,
    "negativo": op_negativo,
    "fusion": op_fusion,
    "fusion_ecualizada": op_fusion_ecualizada,
    "gris_promedio": op_gris_promedio,
    "gris_luminosidad": op_gris_luminosidad,
    "gris_midgray": op_gris_midgray,
    "brillo": op_brillo,
    "brillo_canal": op_brillo_canal,
    "contraste": op_contraste,
    "zoom": op_zoom,
    "binarizar": op_binarizar,
    "rotar": op_rotar,
}


def ejecutar_operacion():
    """Lee {"operacion", "params"} del cuerpo JSON y la aplica a la imagen actual.

    No modifica el estado. Devuelve (resultado normalizado, etiqueta).
    """
    requiere_imagen()
    cuerpo = request.get_json(silent=True) or {}
    nombre = cuerpo.get("operacion")
    params = cuerpo.get("params") or {}
    if nombre not in OPERACIONES:
        raise ErrorUsuario(f"Operación desconocida: «{nombre}».")
    if not isinstance(params, dict):
        raise ErrorUsuario("Los parámetros deben ser un objeto.")
    resultado, etiqueta = OPERACIONES[nombre](estado["actual"], params)
    return pro.normalizar_salida(resultado), etiqueta


def respuesta_actual():
    """Estado + imagen actual + su histograma."""
    return jsonify(
        estado=resumen_estado(),
        imagen=pro.imagen_a_base64(estado["actual"]),
        histograma=estado["hist_actual"],
    )


# ---------------------------------------------------------------------------
# Rutas
# ---------------------------------------------------------------------------

@app.route("/")
def inicio():
    return render_template("index.html")


@app.post("/api/cargar")
def cargar():
    imagen, nombre = leer_archivo_jpg()
    hist = histograma(imagen)
    with lock_estado:
        estado.update(
            original=imagen,
            hist_original=hist,
            secundaria=None,
            nombre_secundaria=None,
            actual=imagen,
            hist_actual=hist,
            historial=[],
            pasos=[],
            nombre_archivo=nombre,
        )
    url = pro.imagen_a_base64(imagen)
    return jsonify(
        estado=resumen_estado(),
        original=url,
        hist_original=hist,
        imagen=url,
        histograma=hist,
    )


@app.post("/api/cargar-secundaria")
def cargar_secundaria():
    if estado["original"] is None:
        raise ErrorUsuario("Primero abre la imagen principal.")
    imagen, nombre = leer_archivo_jpg()
    if imagen.shape != estado["original"].shape:
        raise ErrorUsuario(
            f"No se puede cargar la segunda imagen: sus dimensiones "
            f"({tamano(imagen)}) no coinciden con la imagen principal "
            f"({tamano(estado['original'])})."
        )
    with lock_estado:
        estado["secundaria"] = imagen
        estado["nombre_secundaria"] = nombre
    return jsonify(estado=resumen_estado(), secundaria=pro.imagen_a_base64(imagen))


@app.post("/api/previsualizar")
def previsualizar():
    resultado, _ = ejecutar_operacion()
    return jsonify(imagen=pro.imagen_a_base64(resultado))


@app.post("/api/histograma-previa")
def histograma_previa():
    resultado, _ = ejecutar_operacion()
    return jsonify(histograma=histograma(resultado))


@app.post("/api/histograma-actual")
def histograma_actual():
    requiere_imagen()
    return jsonify(histograma=estado["hist_actual"])


@app.post("/api/aplicar")
def aplicar():
    resultado, etiqueta = ejecutar_operacion()
    hist = histograma(resultado)
    with lock_estado:
        estado["historial"].append(
            {"imagen": estado["actual"], "histograma": estado["hist_actual"]}
        )
        estado["pasos"].append(etiqueta)
        estado["actual"] = resultado
        estado["hist_actual"] = hist
    return respuesta_actual()


@app.post("/api/deshacer")
def deshacer():
    requiere_imagen()
    with lock_estado:
        if not estado["historial"]:
            raise ErrorUsuario("No hay operaciones para deshacer.")
        anterior = estado["historial"].pop()
        estado["pasos"].pop()
        estado["actual"] = anterior["imagen"]
        estado["hist_actual"] = anterior["histograma"]
    return respuesta_actual()


@app.post("/api/reiniciar")
def reiniciar():
    requiere_imagen()
    with lock_estado:
        estado["actual"] = estado["original"]
        estado["hist_actual"] = estado["hist_original"]
        estado["historial"] = []
        estado["pasos"] = []
    return respuesta_actual()


@app.get("/api/descargar")
def descargar():
    requiere_imagen()
    datos = pro.imagen_a_bytes_jpg(estado["actual"])
    return send_file(
        io.BytesIO(datos),
        mimetype="image/jpeg",
        as_attachment=True,
        download_name="imagen_procesada.jpg",
    )


if __name__ == "__main__":
    app.run(debug=True, port=5000)
