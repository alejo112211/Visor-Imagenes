// =========================================================================
// Visor de Imágenes — lógica del frontend
// Referencias: sdd/mvp/technical-spec.md §5, §9 y designreference.md §3
// =========================================================================

"use strict";

const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => Array.from(raiz.querySelectorAll(selector));

// -------------------------------------------------------------------------
// Estado del frontend
// -------------------------------------------------------------------------
const ui = {
  estado: null,          // objeto "Estado" que devuelve el servidor
  herramienta: null,     // herramienta activa (data-herramienta)
  originalUrl: null,     // imagen A sin cambios
  actualUrl: null,       // imagen actual de la cadena
  secundariaUrl: null,   // imagen B
  histOriginal: null,
  histActual: null,
  previa: null,          // { imagen, histograma, clave, dims } o null
  vista: "resultado",    // resultado | original | comparar
  aplicando: false,
  dimsOriginal: null,    // [alto, ancho] de la imagen A
  zoom: { ajustar: true, escala: 1 },  // zoom de la vista (solo visual)
  divisor: 50,           // posición del divisor de Antes | Después (%)
};

const DEBOUNCE_MS = 150;
const RETARDO_PROCESANDO_MS = 250;

// -------------------------------------------------------------------------
// API
// -------------------------------------------------------------------------
async function api(ruta, { json, formulario, signal } = {}) {
  const opciones = { method: "POST", signal };
  if (json !== undefined) {
    opciones.headers = { "Content-Type": "application/json" };
    opciones.body = JSON.stringify(json);
  } else if (formulario) {
    opciones.body = formulario;
  }
  let respuesta;
  try {
    respuesta = await fetch(ruta, opciones);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("No se pudo conectar con el servidor. ¿Sigue ejecutándose app.py?");
  }
  let datos = null;
  try { datos = await respuesta.json(); } catch { /* respuesta sin JSON */ }
  if (!respuesta.ok) {
    throw new Error((datos && datos.error) || `Error del servidor (${respuesta.status}).`);
  }
  return datos;
}

function esAborto(error) {
  return error && error.name === "AbortError";
}

// -------------------------------------------------------------------------
// Avisos (toasts)
// -------------------------------------------------------------------------
function avisar(mensaje) {
  const aviso = document.createElement("div");
  aviso.className = "aviso";
  aviso.setAttribute("role", "alert");
  aviso.innerHTML = `<p></p>
    <button class="btn btn-icono" type="button" aria-label="Cerrar aviso">
      <svg class="icono"><use href="#i-cerrar"/></svg>
    </button>`;
  $("p", aviso).textContent = mensaje;
  const cerrar = () => aviso.remove();
  $("button", aviso).addEventListener("click", cerrar);
  setTimeout(cerrar, 5000);
  $("#avisos").appendChild(aviso);
}

// -------------------------------------------------------------------------
// Indicador "Procesando…" (con un pequeño retardo para no parpadear)
// -------------------------------------------------------------------------
let tareasEnCurso = 0;
let temporizadorProcesando = null;

function empezarTarea() {
  tareasEnCurso += 1;
  if (tareasEnCurso === 1) {
    temporizadorProcesando = setTimeout(() => { $("#procesando").hidden = false; }, RETARDO_PROCESANDO_MS);
  }
}

function terminarTarea() {
  tareasEnCurso = Math.max(0, tareasEnCurso - 1);
  if (tareasEnCurso === 0) {
    clearTimeout(temporizadorProcesando);
    $("#procesando").hidden = true;
  }
}

// -------------------------------------------------------------------------
// Herramientas: qué operación y parámetros envía cada una
// -------------------------------------------------------------------------
function panel(nombre) {
  return $(`.panel[data-panel="${nombre}"]`);
}

function presionado(grupo) {
  const boton = grupo.find((b) => b.getAttribute("aria-pressed") === "true");
  return boton || null;
}

function marcar(botones, elegido) {
  botones.forEach((b) => {
    const activo = b === elegido;
    b.setAttribute("aria-pressed", String(activo));
    b.classList.toggle("activo", activo && !b.classList.contains("btn-canal"));
  });
}

// Pares deslizador + campo numérico
function par(prefijo) {
  return { rango: $(`#${prefijo}-rango`), numero: $(`#${prefijo}-numero`) };
}

function valor(prefijo) {
  return Number(par(prefijo).rango.value);
}

function fijarValor(prefijo, v) {
  const { rango, numero } = par(prefijo);
  rango.value = v;
  numero.value = rango.value;
}

// Cada herramienta: peticion() → {operacion, params} o null si aún no hay nada que previsualizar
const HERRAMIENTAS = {
  rgb: {
    peticion() {
      const b = presionado($$("[data-capa]", panel("rgb")));
      return b ? { operacion: "capa_rgb", params: { capa: Number(b.dataset.capa) } } : null;
    },
    restablecer() { marcar($$("[data-capa]", panel("rgb")), null); },
  },
  cmy: {
    peticion() {
      const b = presionado($$("[data-capa]", panel("cmy")));
      return b ? { operacion: "capa_cmy", params: { capa: Number(b.dataset.capa) } } : null;
    },
    restablecer() { marcar($$("[data-capa]", panel("cmy")), null); },
  },
  negativo: {
    activo: false,
    peticion() { return this.activo ? { operacion: "negativo", params: {} } : null; },
    restablecer() { this.activo = false; },
  },
  grises: {
    peticion() {
      const radio = $('input[name="tecnica-gris"]:checked');
      return radio ? { operacion: radio.value, params: {} } : null;
    },
    restablecer() { $$('input[name="tecnica-gris"]').forEach((r) => { r.checked = false; }); },
  },
  brillo: {
    peticion() {
      const brillo = valor("brillo");
      return brillo !== 0 ? { operacion: "brillo", params: { brillo } } : null;
    },
    restablecer() { fijarValor("brillo", 0); },
  },
  canal_brillo: {
    peticion() {
      const brillo = valor("canal");
      const canal = Number(presionado($$("[data-canal]")).dataset.canal);
      return brillo !== 0 ? { operacion: "brillo_canal", params: { canal, brillo } } : null;
    },
    restablecer() {
      fijarValor("canal", 0);
      const botones = $$("[data-canal]");
      marcar(botones, botones[0]);
    },
  },
  contraste: {
    tocado: false,
    peticion() {
      if (!this.tocado) return null;
      const tipo = Number(presionado($$("[data-tipo]")).dataset.tipo);
      return { operacion: "contraste", params: { tipo, contraste: valor("contraste") } };
    },
    restablecer() {
      this.tocado = false;
      fijarValor("contraste", 1);
      const botones = $$("[data-tipo]");
      marcar(botones, botones[0]);
      actualizarFormulaContraste();
    },
  },
  binarizar: {
    tocado: false,
    peticion() {
      if (!this.tocado) return null;
      return {
        operacion: "binarizar",
        params: { umbral: valor("umbral"), invertir: $("#binarizar-invertir").checked },
      };
    },
    restablecer() {
      this.tocado = false;
      fijarValor("umbral", 0.5);
      $("#binarizar-invertir").checked = false;
    },
  },
  fusion: {
    activo: false,
    peticion() { return this.activo ? { operacion: "fusion", params: {} } : null; },
    restablecer() { this.activo = false; },
  },
  fusion_ecualizada: {
    tocado: false,
    peticion() {
      return this.tocado ? { operacion: "fusion_ecualizada", params: { factor: valor("factor") } } : null;
    },
    restablecer() { this.tocado = false; fijarValor("factor", 0.5); },
  },
  zoom: {
    tocado: false,
    peticion() {
      if (!this.tocado) return null;
      const factor = Number(presionado($$("[data-factor]")).dataset.factor);
      return { operacion: "zoom", params: { zoom_area: valor("zoom-area"), zoom_factor: factor } };
    },
    restablecer() {
      this.tocado = false;
      const max = Number(par("zoom-area").rango.max);
      fijarValor("zoom-area", Math.min(500, max));
      const botones = $$("[data-factor]");
      marcar(botones, botones.find((b) => b.dataset.factor === "2"));
    },
  },
  rotar: {
    peticion() {
      const angulo = valor("angulo");
      return angulo !== 0 && angulo !== 360 ? { operacion: "rotar", params: { angulo } } : null;
    },
    restablecer() { fijarValor("angulo", 0); },
  },
  histograma: {
    soloAnalisis: true,
    peticion() { return null; },
    restablecer() {},
  },
};

function peticionActual() {
  const h = HERRAMIENTAS[ui.herramienta];
  return h ? h.peticion() : null;
}

function claveDe(peticion) {
  return peticion ? JSON.stringify(peticion) : null;
}

// -------------------------------------------------------------------------
// Vista previa en vivo (imagen) e histograma de la vista previa
// -------------------------------------------------------------------------
let temporizadorPrevia = null;
let controladorPrevia = null;
let controladorHist = null;

function cancelarPrevias() {
  clearTimeout(temporizadorPrevia);
  if (controladorPrevia) { controladorPrevia.abort(); controladorPrevia = null; }
  if (controladorHist) { controladorHist.abort(); controladorHist = null; }
  mostrarActualizandoHist(false);
}

function descartarPrevia() {
  cancelarPrevias();
  ui.previa = null;
  render();
}

// conHistograma: true al soltar un slider o al hacer clic en una opción
function solicitarPrevia({ conHistograma = false, inmediata = false } = {}) {
  clearTimeout(temporizadorPrevia);
  const peticion = peticionActual();
  if (!peticion) { descartarPrevia(); return; }
  if (inmediata) {
    pedirPrevia(peticion, conHistograma);
  } else {
    temporizadorPrevia = setTimeout(() => pedirPrevia(peticion, conHistograma), DEBOUNCE_MS);
  }
}

async function pedirPrevia(peticion, conHistograma) {
  if (controladorPrevia) controladorPrevia.abort();
  const controlador = new AbortController();
  controladorPrevia = controlador;
  const clave = claveDe(peticion);
  empezarTarea();
  try {
    const datos = await api("/api/previsualizar", { json: peticion, signal: controlador.signal });
    const dims = await dimensionesDe(datos.imagen);
    if (controlador.signal.aborted) return;
    const histograma = ui.previa && ui.previa.clave === clave ? ui.previa.histograma : null;
    ui.previa = { imagen: datos.imagen, histograma, clave, dims };
    render();
    if (conHistograma) pedirHistogramaPrevia();
  } catch (error) {
    if (!esAborto(error)) {
      avisar(error.message);
      ui.previa = null;
      render();
    }
  } finally {
    if (controladorPrevia === controlador) controladorPrevia = null;
    terminarTarea();
  }
}

async function pedirHistogramaPrevia() {
  const peticion = peticionActual();
  if (!peticion || !ui.previa || ui.previa.clave !== claveDe(peticion)) return;
  if (ui.previa.histograma) return; // ya calculado para estos parámetros
  if (controladorHist) controladorHist.abort();
  const controlador = new AbortController();
  controladorHist = controlador;
  const clave = ui.previa.clave;
  mostrarActualizandoHist(true);
  try {
    const datos = await api("/api/histograma-previa", { json: peticion, signal: controlador.signal });
    if (ui.previa && ui.previa.clave === clave) {
      ui.previa.histograma = datos.histograma;
      render();
    }
  } catch (error) {
    if (!esAborto(error)) avisar(error.message);
  } finally {
    if (controladorHist === controlador) {
      controladorHist = null;
      mostrarActualizandoHist(false);
    }
  }
}

function mostrarActualizandoHist(visible) {
  $("#histograma-actualizando").hidden = !visible;
  $("#histograma").classList.toggle("cargando", visible);
}

// -------------------------------------------------------------------------
// Acciones: cargar, aplicar, restablecer, deshacer, reiniciar, descargar
// -------------------------------------------------------------------------
function recibirEstado(estado) {
  ui.estado = estado;
}

function recibirActual(datos) {
  recibirEstado(datos.estado);
  ui.actualUrl = datos.imagen;
  ui.histActual = datos.histograma;
}

async function cargarPrincipal(archivo) {
  const formulario = new FormData();
  formulario.append("imagen", archivo);
  cancelarPrevias();
  empezarTarea();
  try {
    const datos = await api("/api/cargar", { formulario });
    ui.originalUrl = datos.original;
    ui.histOriginal = datos.hist_original;
    ui.secundariaUrl = null;
    ui.previa = null;
    ui.dimsOriginal = datos.estado.dimensiones;
    ui.vista = "resultado";
    ui.zoom.ajustar = true;
    cachePixeles.clear();
    recibirActual(datos);
    reiniciarControles();
    if (ui.herramienta && !herramientaDisponible(ui.herramienta)) ui.herramienta = null;
    render();
  } catch (error) {
    avisar(error.message);
  } finally {
    terminarTarea();
  }
}

async function cargarSecundaria(archivo) {
  const formulario = new FormData();
  formulario.append("imagen", archivo);
  empezarTarea();
  try {
    const datos = await api("/api/cargar-secundaria", { formulario });
    recibirEstado(datos.estado);
    ui.secundariaUrl = datos.secundaria;
    render();
  } catch (error) {
    avisar(error.message);
  } finally {
    terminarTarea();
  }
}

async function aplicar() {
  const peticion = peticionActual();
  if (!peticion || ui.aplicando) return;
  cancelarPrevias();
  ui.aplicando = true;
  render();
  empezarTarea();
  try {
    const datos = await api("/api/aplicar", { json: peticion });
    recibirActual(datos);
    ui.previa = null;
    HERRAMIENTAS[ui.herramienta].restablecer();
    if (!herramientaDisponible(ui.herramienta)) ui.herramienta = null;
  } catch (error) {
    avisar(error.message);
  } finally {
    ui.aplicando = false;
    terminarTarea();
    render();
  }
}

function restablecer() {
  const h = HERRAMIENTAS[ui.herramienta];
  if (h) h.restablecer();
  descartarPrevia();
}

async function accionHistorial(ruta) {
  cancelarPrevias();
  empezarTarea();
  try {
    const datos = await api(ruta);
    recibirActual(datos);
    ui.previa = null;
    if (ui.herramienta) HERRAMIENTAS[ui.herramienta].restablecer();
    if (ui.herramienta && !herramientaDisponible(ui.herramienta)) ui.herramienta = null;
  } catch (error) {
    avisar(error.message);
  } finally {
    terminarTarea();
    render();
  }
}

function descargar() {
  const enlace = document.createElement("a");
  enlace.href = "/api/descargar";
  enlace.download = "imagen_procesada.jpg";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
}

function reiniciarControles() {
  Object.values(HERRAMIENTAS).forEach((h) => h.restablecer());
}

// -------------------------------------------------------------------------
// Selección de herramienta
// -------------------------------------------------------------------------
const FUSIONES = new Set(["fusion", "fusion_ecualizada"]);

function herramientaDisponible(nombre) {
  if (!ui.estado) return false;
  if (FUSIONES.has(nombre)) return ui.estado.fusion_habilitada;
  return true;
}

function elegirHerramienta(nombre) {
  if (nombre === ui.herramienta) return;
  if (ui.herramienta) HERRAMIENTAS[ui.herramienta].restablecer();
  ui.herramienta = nombre;
  HERRAMIENTAS[nombre].restablecer();
  descartarPrevia();
}

// -------------------------------------------------------------------------
// Visor: vistas, zoom de la vista, divisor, recuadro y lectura de píxeles
// -------------------------------------------------------------------------
const ZOOM_MIN = 0.05;
const ZOOM_MAX = 8;
const PASO_ZOOM = 1.25;

// Tamaño [alto, ancho] de una imagen a partir de su data URL
async function dimensionesDe(url) {
  const imagen = new Image();
  imagen.src = url;
  await imagen.decode();
  return [imagen.naturalHeight, imagen.naturalWidth];
}

// Tamaño del resultado que se está mostrando (vista previa o imagen actual)
function dimsResultado() {
  return ui.previa && ui.previa.dims ? ui.previa.dims : ui.estado.dimensiones;
}

function compararDisponible() {
  if (!ui.estado || !ui.dimsOriginal) return false;
  const [alto, ancho] = dimsResultado();
  return alto === ui.dimsOriginal[0] && ancho === ui.dimsOriginal[1];
}

// --- Zoom de la vista (solo visual)
function escalaAjustada(img) {
  const lienzo = $("#lienzo");
  const margen = 48;
  return Math.min(
    1,
    (lienzo.clientWidth - margen) / img.naturalWidth,
    (lienzo.clientHeight - margen) / img.naturalHeight,
  );
}

function aplicarEscala() {
  const img = $("#img-principal");
  if (!img.naturalWidth) return;
  if (ui.zoom.ajustar) ui.zoom.escala = Math.max(ZOOM_MIN, escalaAjustada(img));
  const escala = ui.zoom.escala;
  img.style.width = `${Math.max(1, Math.round(img.naturalWidth * escala))}px`;
  $("#marco-imagen").classList.toggle("pixelado", escala >= 2);
  $("#zoom-valor").textContent = `${Math.round(escala * 100)}%`;
  $("#btn-ajustar").setAttribute("aria-pressed", String(ui.zoom.ajustar));
}

function cambiarZoom(factor) {
  ui.zoom.ajustar = false;
  ui.zoom.escala = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, ui.zoom.escala * factor));
  aplicarEscala();
}

function ajustarVista() {
  ui.zoom.ajustar = true;
  aplicarEscala();
}

// --- Antes | Después: la original se recorta a la izquierda del divisor
function aplicarDivisor() {
  const p = ui.divisor;
  $("#img-comparar").style.clipPath = `inset(0 ${100 - p}% 0 0)`;
  const divisor = $("#divisor");
  divisor.style.left = `${p}%`;
  divisor.setAttribute("aria-valuenow", String(Math.round(p)));
}

function moverDivisor(clientX) {
  const rect = $("#img-principal").getBoundingClientRect();
  ui.divisor = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
  aplicarDivisor();
}

// --- Recuadro del área de zoom (mismo cálculo que image_zoom en procesamiento.py)
function renderRecuadro() {
  const recuadro = $("#recuadro-zoom");
  const visible = ui.herramienta === "zoom" && !ui.previa && ui.vista === "resultado" && Boolean(ui.estado);
  recuadro.hidden = !visible;
  if (!visible) return;
  const [alto, ancho] = ui.estado.dimensiones;
  const mitad = Math.floor(valor("zoom-area") / 2);
  const fila0 = Math.floor(alto / 2) - mitad;
  const col0 = Math.floor(ancho / 2) - mitad;
  recuadro.style.top = `${(fila0 / alto) * 100}%`;
  recuadro.style.left = `${(col0 / ancho) * 100}%`;
  recuadro.style.height = `${((2 * mitad) / alto) * 100}%`;
  recuadro.style.width = `${((2 * mitad) / ancho) * 100}%`;
}

// --- Lectura del píxel bajo el mouse
const cachePixeles = new Map();

function pixelesDe(img) {
  const src = img.getAttribute("src");
  if (!src || !img.naturalWidth) return null;
  let datos = cachePixeles.get(src);
  if (!datos) {
    const lienzo = document.createElement("canvas");
    lienzo.width = img.naturalWidth;
    lienzo.height = img.naturalHeight;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    datos = { ancho: lienzo.width, alto: lienzo.height, rgba: ctx.getImageData(0, 0, lienzo.width, lienzo.height).data };
    if (cachePixeles.size >= 3) cachePixeles.delete(cachePixeles.keys().next().value);
    cachePixeles.set(src, datos);
  }
  return datos;
}

function limpiarCursor() {
  $("#estado-cursor").textContent = "x: — y: —";
  $("#estado-rgb").textContent = "RGB(—, —, —)";
}

function leerCursor(clientX, clientY) {
  const principal = $("#img-principal");
  const rect = principal.getBoundingClientRect();
  const fx = (clientX - rect.left) / rect.width;
  const fy = (clientY - rect.top) / rect.height;
  if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) { limpiarCursor(); return; }
  // En Antes | Después, a la izquierda del divisor se ve la original
  const img = ui.vista === "comparar" && fx * 100 < ui.divisor ? $("#img-comparar") : principal;
  const datos = pixelesDe(img);
  if (!datos) return;
  const x = Math.floor(fx * datos.ancho);
  const y = Math.floor(fy * datos.alto);
  const i = (y * datos.ancho + x) * 4;
  $("#estado-cursor").textContent = `x: ${x} y: ${y}`;
  $("#estado-rgb").textContent = `RGB(${datos.rgba[i]}, ${datos.rgba[i + 1]}, ${datos.rgba[i + 2]})`;
}

function renderVisor() {
  const hayImagen = Boolean(ui.estado);
  const comparar = compararDisponible();
  if (ui.vista === "comparar" && !comparar) ui.vista = "resultado";

  $$("[data-vista]").forEach((boton) => {
    const activo = boton.dataset.vista === ui.vista;
    const esComparar = boton.dataset.vista === "comparar";
    boton.classList.toggle("activo", activo);
    boton.setAttribute("aria-pressed", String(activo));
    boton.disabled = !hayImagen || (esComparar && !comparar);
    boton.title = esComparar && hayImagen && !comparar
      ? "Solo disponible cuando el resultado tiene el mismo tamaño que la original"
      : "";
  });
  ["#btn-alejar", "#btn-acercar", "#btn-ajustar"].forEach((s) => { $(s).disabled = !hayImagen; });

  $("#estado-vacio").hidden = hayImagen;
  $("#escenario").hidden = !hayImagen;
  if (!hayImagen) {
    $("#estado-tamano").textContent = "— × — px";
    limpiarCursor();
    return;
  }

  const resultado = (ui.previa && ui.previa.imagen) || ui.actualUrl;
  const principal = ui.vista === "original" ? ui.originalUrl : resultado;
  const img = $("#img-principal");
  if (img.getAttribute("src") !== principal) img.src = principal;

  const enComparar = ui.vista === "comparar";
  const cmp = $("#img-comparar");
  cmp.hidden = !enComparar;
  $("#divisor").hidden = !enComparar;
  $("#marco-imagen").classList.toggle("comparando", enComparar);
  if (enComparar && cmp.getAttribute("src") !== ui.originalUrl) cmp.src = ui.originalUrl;
  aplicarDivisor();

  const [alto, ancho] = ui.vista === "original" ? ui.dimsOriginal : dimsResultado();
  $("#estado-tamano").textContent = `${ancho} × ${alto} px`;
  renderRecuadro();
}

// -------------------------------------------------------------------------
// Render: sincroniza toda la interfaz con el estado
// -------------------------------------------------------------------------
function render() {
  const hayImagen = Boolean(ui.estado);
  const e = ui.estado;

  // Barra superior
  $("#nombre-archivo").textContent = hayImagen ? e.nombre_archivo : "Sin imagen";
  const btnB = $("#btn-imagen-b");
  btnB.disabled = !hayImagen;
  btnB.title = !hayImagen
    ? "Primero abre la imagen principal"
    : e.tiene_secundaria ? `Imagen B: ${e.nombre_secundaria}` : "Cargar la segunda imagen (para fusiones)";
  $("#punto-b").hidden = !(hayImagen && e.tiene_secundaria);
  $("#btn-deshacer").disabled = !(hayImagen && e.puede_deshacer) || ui.aplicando;
  $("#btn-reiniciar").disabled = !(hayImagen && e.puede_deshacer) || ui.aplicando;
  $("#btn-descargar").disabled = !hayImagen;

  // Menú
  $$(".herramienta").forEach((boton) => {
    const nombre = boton.dataset.herramienta;
    const disponible = herramientaDisponible(nombre);
    boton.disabled = !disponible;
    boton.title = FUSIONES.has(nombre) && hayImagen && !disponible ? e.aviso_fusion : "";
    boton.classList.toggle("activa", nombre === ui.herramienta);
    boton.setAttribute("aria-current", nombre === ui.herramienta ? "true" : "false");
  });

  // Panel de parámetros
  const activo = ui.herramienta || "ninguno";
  $$(".panel").forEach((p) => { p.hidden = p.dataset.panel !== activo; });
  const titulo = ui.herramienta
    ? $(`.herramienta[data-herramienta="${ui.herramienta}"] span`).textContent
    : "Parámetros";
  $("#titulo-parametros").textContent = titulo;
  const soloAnalisis = ui.herramienta && HERRAMIENTAS[ui.herramienta].soloAnalisis;
  $("#acciones").hidden = !ui.herramienta || soloAnalisis;
  $("#btn-aplicar").disabled = !ui.previa || ui.aplicando;
  $("#btn-restablecer").disabled = ui.aplicando;

  // Miniaturas de fusión (A = imagen actual, B = secundaria)
  $$(".miniatura-a").forEach((img) => { if (ui.actualUrl) img.src = ui.actualUrl; });
  $$(".miniatura-b").forEach((img) => {
    if (ui.secundariaUrl) img.src = ui.secundariaUrl; else img.removeAttribute("src");
  });

  // Zoom: el área máxima es el lado menor de la imagen actual
  if (hayImagen) {
    const [alto, ancho] = e.dimensiones;
    const maximo = Math.min(alto, ancho);
    const { rango, numero } = par("zoom-area");
    rango.max = maximo; numero.max = maximo;
    if (Number(rango.value) > maximo) fijarValor("zoom-area", maximo);
    $("#zoom-area-max").textContent = `${maximo} px`;
  }

  // Histograma grande (Análisis); el pequeño se oculta para no repetirlo
  const enAnalisis = ui.herramienta === "histograma";
  if (enAnalisis && ui.histActual) $("#img-histograma-grande").src = ui.histActual;
  $("#histograma").closest(".tarjeta").hidden = enAnalisis;

  // Visor
  renderVisor();

  // Histograma de la vista activa
  renderHistograma();

  // Historial
  const lista = $("#lista-historial");
  lista.replaceChildren(...(hayImagen ? e.pasos : []).map((paso) => {
    const li = document.createElement("li");
    li.textContent = paso;
    return li;
  }));
  $("#historial-vacio").hidden = hayImagen && e.pasos.length > 0;
}

function renderHistograma() {
  const img = $("#img-histograma");
  let fuente = null;
  let origen = "";
  if (ui.estado) {
    if (ui.vista === "original") {
      fuente = ui.histOriginal; origen = "Original";
    } else if (ui.previa) {
      fuente = ui.previa.histograma || ui.histActual;
      origen = ui.previa.histograma ? "Vista previa" : "Actual · pendiente";
    } else {
      fuente = ui.histActual; origen = "Resultado";
    }
  }
  $("#btn-ampliar-histograma").hidden = !fuente;
  if (fuente && img.getAttribute("src") !== fuente) img.src = fuente;
  $("#histograma-vacio").hidden = Boolean(fuente);
  $("#histograma-origen").textContent = origen;

  // Si la ventana ampliada está abierta, se mantiene sincronizada
  ui.histVisible = fuente ? { fuente, origen } : null;
  const modal = $("#modal-histograma");
  if (modal.open && modal.dataset.origen === "lateral") {
    if (ui.histVisible) mostrarEnModal(ui.histVisible.fuente, ui.histVisible.origen);
    else modal.close();
  }
}

// -------------------------------------------------------------------------
// Ventana para ver el histograma ampliado
// -------------------------------------------------------------------------
function mostrarEnModal(fuente, origen) {
  const img = $("#img-histograma-modal");
  if (img.getAttribute("src") !== fuente) img.src = fuente;
  $("#modal-histograma-origen").textContent = origen;
}

function abrirModalHistograma(desde) {
  const datos = desde === "lateral"
    ? ui.histVisible
    : ui.histActual && { fuente: ui.histActual, origen: "Imagen actual" };
  if (!datos) return;
  const modal = $("#modal-histograma");
  modal.dataset.origen = desde;
  mostrarEnModal(datos.fuente, datos.origen);
  if (!modal.open) modal.showModal();
}

// -------------------------------------------------------------------------
// Eventos
// -------------------------------------------------------------------------
function conectarEventos() {
  // Abrir archivos
  $$("[data-abrir]").forEach((boton) => {
    boton.addEventListener("click", () => {
      $(boton.dataset.abrir === "a" ? "#input-imagen-a" : "#input-imagen-b").click();
    });
  });
  $("#input-imagen-a").addEventListener("change", (ev) => {
    const archivo = ev.target.files[0];
    ev.target.value = "";
    if (archivo) cargarPrincipal(archivo);
  });
  $("#input-imagen-b").addEventListener("change", (ev) => {
    const archivo = ev.target.files[0];
    ev.target.value = "";
    if (archivo) cargarSecundaria(archivo);
  });

  // Barra superior
  $("#btn-deshacer").addEventListener("click", () => accionHistorial("/api/deshacer"));
  $("#btn-reiniciar").addEventListener("click", () => accionHistorial("/api/reiniciar"));
  $("#btn-descargar").addEventListener("click", descargar);

  // Menú
  $$(".herramienta").forEach((boton) => {
    boton.addEventListener("click", () => elegirHerramienta(boton.dataset.herramienta));
  });

  // Acciones del panel
  $("#btn-aplicar").addEventListener("click", aplicar);
  $("#btn-restablecer").addEventListener("click", restablecer);

  // --- Controles de cada panel ---
  // Botones de canal RGB / CMY
  ["rgb", "cmy"].forEach((nombre) => {
    const botones = $$("[data-capa]", panel(nombre));
    botones.forEach((b) => b.addEventListener("click", () => {
      marcar(botones, b);
      solicitarPrevia({ conHistograma: true, inmediata: true });
    }));
  });

  $("#btn-invertir").addEventListener("click", () => {
    HERRAMIENTAS.negativo.activo = true;
    solicitarPrevia({ conHistograma: true, inmediata: true });
  });

  $$('input[name="tecnica-gris"]').forEach((radio) => {
    radio.addEventListener("change", () => solicitarPrevia({ conHistograma: true, inmediata: true }));
  });

  const canales = $$("[data-canal]");
  canales.forEach((b) => b.addEventListener("click", () => {
    marcar(canales, b);
    solicitarPrevia({ conHistograma: true, inmediata: true });
  }));

  const tipos = $$("[data-tipo]");
  tipos.forEach((b) => b.addEventListener("click", () => {
    marcar(tipos, b);
    HERRAMIENTAS.contraste.tocado = true;
    actualizarFormulaContraste();
    solicitarPrevia({ conHistograma: true, inmediata: true });
  }));

  $("#binarizar-invertir").addEventListener("change", () => {
    HERRAMIENTAS.binarizar.tocado = true;
    solicitarPrevia({ conHistograma: true, inmediata: true });
  });

  $("#btn-fusionar").addEventListener("click", () => {
    HERRAMIENTAS.fusion.activo = true;
    solicitarPrevia({ conHistograma: true, inmediata: true });
  });

  $$("[data-preajuste]").forEach((b) => b.addEventListener("click", () => {
    fijarValor("factor", b.dataset.preajuste);
    HERRAMIENTAS.fusion_ecualizada.tocado = true;
    solicitarPrevia({ conHistograma: true, inmediata: true });
  }));

  const factores = $$("[data-factor]");
  factores.forEach((b) => b.addEventListener("click", () => {
    marcar(factores, b);
    HERRAMIENTAS.zoom.tocado = true;
    solicitarPrevia({ conHistograma: true, inmediata: true });
  }));

  $$("[data-angulo]").forEach((b) => b.addEventListener("click", () => {
    fijarValor("angulo", b.dataset.angulo);
    solicitarPrevia({ conHistograma: true, inmediata: true });
  }));

  // Deslizadores con su campo numérico
  const deslizadores = {
    brillo: null,
    canal: null,
    contraste: "contraste",
    umbral: "binarizar",
    factor: "fusion_ecualizada",
    "zoom-area": "zoom",
    angulo: null,
  };
  Object.entries(deslizadores).forEach(([prefijo, herramientaTocada]) => {
    const { rango, numero } = par(prefijo);
    const tocar = () => { if (herramientaTocada) HERRAMIENTAS[herramientaTocada].tocado = true; };

    // Mientras se arrastra: solo la imagen (con debounce).
    // En Zoom, mientras se arrastra se mueve el recuadro sobre la imagen actual
    // y la vista previa se pide al soltar.
    rango.addEventListener("input", () => {
      numero.value = rango.value;
      tocar();
      if (prefijo === "zoom-area") descartarPrevia(); else solicitarPrevia();
    });
    // Al soltar: imagen + histograma
    rango.addEventListener("change", () => {
      tocar();
      solicitarPrevia({ conHistograma: true, inmediata: true });
    });
    // Campo numérico: se limita al rango del deslizador
    numero.addEventListener("change", () => {
      const n = Number(numero.value);
      if (Number.isNaN(n)) { numero.value = rango.value; return; }
      rango.value = n;             // el navegador lo limita a [min, max] y al paso
      numero.value = rango.value;
      tocar();
      solicitarPrevia({ conHistograma: true, inmediata: true });
    });
  });

  // --- Histograma ampliado (ventana) ---
  $("#btn-ampliar-histograma").addEventListener("click", () => abrirModalHistograma("lateral"));
  $("#btn-ampliar-histograma-grande").addEventListener("click", () => abrirModalHistograma("analisis"));
  const modal = $("#modal-histograma");
  $("#btn-cerrar-modal").addEventListener("click", () => modal.close());
  // Clic fuera de la ventana (sobre el fondo oscuro) también la cierra
  modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.close(); });

  // --- Visor ---
  $$("[data-vista]").forEach((boton) => boton.addEventListener("click", () => {
    ui.vista = boton.dataset.vista;
    render();
  }));

  $("#img-principal").addEventListener("load", aplicarEscala);
  $("#btn-ajustar").addEventListener("click", ajustarVista);
  $("#btn-acercar").addEventListener("click", () => cambiarZoom(PASO_ZOOM));
  $("#btn-alejar").addEventListener("click", () => cambiarZoom(1 / PASO_ZOOM));
  window.addEventListener("resize", () => { if (ui.zoom.ajustar) aplicarEscala(); });

  // Divisor de Antes | Después: arrastrar en cualquier punto de la imagen
  const marco = $("#marco-imagen");
  let arrastrando = false;
  marco.addEventListener("pointerdown", (ev) => {
    if (ui.vista !== "comparar") return;
    arrastrando = true;
    marco.setPointerCapture(ev.pointerId);
    moverDivisor(ev.clientX);
    ev.preventDefault();
  });
  marco.addEventListener("pointerup", () => { arrastrando = false; });
  marco.addEventListener("pointercancel", () => { arrastrando = false; });
  $("#divisor").addEventListener("keydown", (ev) => {
    const pasos = { ArrowLeft: -2, ArrowRight: 2, PageDown: -10, PageUp: 10 };
    if (ev.key in pasos) ui.divisor = Math.min(100, Math.max(0, ui.divisor + pasos[ev.key]));
    else if (ev.key === "Home") ui.divisor = 0;
    else if (ev.key === "End") ui.divisor = 100;
    else return;
    ev.preventDefault();
    aplicarDivisor();
  });

  // Barra de estado: posición y RGB bajo el mouse (una lectura por cuadro)
  let cuadroPendiente = null;
  marco.addEventListener("pointermove", (ev) => {
    if (arrastrando) moverDivisor(ev.clientX);
    const { clientX, clientY } = ev;
    if (cuadroPendiente) cancelAnimationFrame(cuadroPendiente);
    cuadroPendiente = requestAnimationFrame(() => { cuadroPendiente = null; leerCursor(clientX, clientY); });
  });
  marco.addEventListener("pointerleave", () => {
    if (cuadroPendiente) cancelAnimationFrame(cuadroPendiente);
    limpiarCursor();
  });
}

function actualizarFormulaContraste() {
  const tipo = presionado($$("[data-tipo]")).dataset.tipo;
  $("#contraste-formula").textContent = tipo === "1" ? "c · log10(1 + img)" : "c · exp(img − 1)";
}

// -------------------------------------------------------------------------
conectarEventos();
reiniciarControles();
render();
