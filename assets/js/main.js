/**
 * @file Interfaz de la Weather App: formulario multi-ciudad, tema claro/oscuro y renderizado
 * de resultados (clima actual o pronóstico diario). No exporta módulos; todo corre en el
 * listener de `DOMContentLoaded`.
 *
 * **Dependencias globales (cargar antes en `index.html`):**
 * - **`WeatherAPI`** — `assets/js/api.js` (`getWeather`, `getWeatherBatch`, `getDailyForecast`, …).
 * - **`WeatherCache`** — `assets/js/cache.js` (TTL en `localStorage`).
 *
 * **Responsabilidades principales:**
 * - Filas dinámicas ciudad/país y envío del formulario `#weather-form`.
 * - Lectura de `#forecast-days`: `0` → clima actual; `1–16` → pronóstico diario.
 * - Caché antes de red: {@link obtenerClimaConCache}, {@link obtenerPronosticoConCache}.
 * - Construcción del DOM con `textContent` (tarjetas, tabla) para reducir riesgo XSS.
 *
 * **Flujo al pulsar “Buscar” (resumen):**
 *
 * 1. `preventDefault` y `recolectarConsultas()` (solo filas con ciudad no vacía).
 * 2. Si no hay consultas → mensaje de error y salida.
 * 3. `hideMessages()`, desactivar `#search-btn`.
 * 4. Leer `numDias` del `<select id="forecast-days">`.
 * 5. Si `numDias > 0` → `obtenerPronosticoConCache` → `mostrarResultadosDiarios`.
 *    Si no → `obtenerClimaConCache` → `mostrarResultados`.
 * 6. En error → `showError(mensajeParaUsuario(err))`; siempre → rehabilitar botón en `finally`.
 *
 * @example
 * // Este archivo no se importa; el navegador lo ejecuta al cargar la página.
 * // Para depurar la API sin UI, usa en consola: WeatherAPI.getWeather("Santiago", "CL");
 *
 * @see README.md — Códigos `err.code` y uso del servidor local
 */
document.addEventListener("DOMContentLoaded", function () {
    var THEME_KEY = "weather-app-theme";
    var themeToggle = document.getElementById("theme-toggle");

    function temaGuardado() {
        try {
            return localStorage.getItem(THEME_KEY);
        } catch (e) {
            return null;
        }
    }

    function aplicarTema(theme) {
        var esOscuro = theme !== "light";
        document.documentElement.setAttribute("data-bs-theme", esOscuro ? "dark" : "light");
        if (themeToggle) {
            if (esOscuro) {
                themeToggle.textContent = "Modo claro";
                themeToggle.classList.remove("btn-outline-dark");
                themeToggle.classList.add("btn-outline-light");
                themeToggle.setAttribute("aria-label", "Cambiar a modo claro");
            } else {
                themeToggle.textContent = "Modo oscuro";
                themeToggle.classList.remove("btn-outline-light");
                themeToggle.classList.add("btn-outline-dark");
                themeToggle.setAttribute("aria-label", "Cambiar a modo oscuro");
            }
        }
    }

    function guardarTema(theme) {
        try {
            localStorage.setItem(THEME_KEY, theme);
        } catch (e) { /* ignorar */ }
    }

    aplicarTema(temaGuardado() === "light" ? "light" : "dark");

    if (themeToggle) {
        themeToggle.addEventListener("click", function () {
            var actual = document.documentElement.getAttribute("data-bs-theme");
            var siguiente = actual === "dark" ? "light" : "dark";
            guardarTema(siguiente);
            aplicarTema(siguiente);
        });
    }

    var form = document.getElementById("weather-form");
    var cityRowsContainer = document.getElementById("city-rows");
    var addCityBtn = document.getElementById("add-city-row");
    var forecastDaysSelect = document.getElementById("forecast-days");
    var searchBtn = document.getElementById("search-btn");
    var resultBlock = document.getElementById("weather-result");
    var resultHeading = document.getElementById("weather-result-heading");
    var resultsRow = document.getElementById("weather-results-row");
    var errorBox = document.getElementById("weather-error");

    function crearFilaCiudad() {
        var wrap = document.createElement("div");
        wrap.className = "city-row row g-2 mb-2 align-items-end";
        wrap.innerHTML =
            '<div class="col-md-6">' +
            '<label class="form-label small text-muted mb-1">Ciudad</label>' +
            '<input type="text" class="form-control city-field" placeholder="Ej: Santiago" autocomplete="off">' +
            "</div>" +
            '<div class="col-md-4">' +
            '<label class="form-label small text-muted mb-1">País (opc.)</label>' +
            '<input type="text" class="form-control country-field" placeholder="ES, España…" autocomplete="off">' +
            "</div>" +
            '<div class="col-md-2">' +
            '<button type="button" class="btn btn-outline-danger btn-sm w-100 remove-city-row" title="Quitar fila" aria-label="Quitar fila">Quitar</button>' +
            "</div>";
        var btn = wrap.querySelector(".remove-city-row");
        btn.addEventListener("click", function () {
            if (cityRowsContainer.querySelectorAll(".city-row").length <= 1) {
                return;
            }
            wrap.remove();
            actualizarBotonesQuitar();
        });
        return wrap;
    }

    function actualizarBotonesQuitar() {
        var filas = cityRowsContainer.querySelectorAll(".city-row");
        var varias = filas.length > 1;
        for (var i = 0; i < filas.length; i++) {
            var b = filas[i].querySelector(".remove-city-row");
            if (b) {
                b.classList.toggle("d-none", !varias);
                b.disabled = !varias;
            }
        }
    }

    function recolectarConsultas() {
        var filas = cityRowsContainer.querySelectorAll(".city-row");
        var out = [];
        for (var i = 0; i < filas.length; i++) {
            var ciudad = filas[i].querySelector(".city-field");
            var pais = filas[i].querySelector(".country-field");
            var c = ciudad && ciudad.value ? ciudad.value.trim() : "";
            var p = pais && pais.value ? pais.value.trim() : "";
            if (!c) {
                continue;
            }
            out.push({ ciudad: c, pais: p });
        }
        return out;
    }

    if (cityRowsContainer) {
        cityRowsContainer.appendChild(crearFilaCiudad());
        actualizarBotonesQuitar();
    }

    if (addCityBtn) {
        addCityBtn.addEventListener("click", function () {
            cityRowsContainer.appendChild(crearFilaCiudad());
            actualizarBotonesQuitar();
        });
    }

    function textoMetricaHumedad(pct) {
        if (typeof pct !== "number" || isNaN(pct)) {
            return "—";
        }
        return String(Math.round(pct)) + " %";
    }
    function textoMetricaViento(kmh) {
        if (typeof kmh !== "number" || isNaN(kmh)) {
            return "—";
        }
        var r = Math.round(kmh * 10) / 10;
        var s = r % 1 === 0 ? String(Math.round(r)) : String(r);
        return s + " km/h";
    }
    function textoMetricaPrecip(mm) {
        if (typeof mm !== "number" || isNaN(mm)) {
            return "—";
        }
        if (mm === 0) {
            return "0 mm";
        }
        var r = Math.round(mm * 10) / 10;
        return (r % 1 === 0 ? String(Math.round(r)) : String(r)) + " mm";
    }
    function crearBloqueMetrica(etiqueta, valorTexto) {
        var bloque = document.createElement("div");
        bloque.className = "weather-metrics-item";
        var lab = document.createElement("div");
        lab.className = "small text-muted";
        lab.textContent = etiqueta;
        var val = document.createElement("div");
        val.className = "small fw-semibold";
        val.textContent = valorTexto;
        bloque.appendChild(lab);
        bloque.appendChild(val);
        return bloque;
    }
    function crearCardClima(datos) {
        var ubicacion = datos.pais ? datos.ciudad + ", " + datos.pais : datos.ciudad;
        var col = document.createElement("div");
        col.className = "col-12 col-md-6";
        col.setAttribute("role", "listitem");
        var card = document.createElement("div");
        card.className = "card h-100 border-secondary-subtle weather-city-card";
        var body = document.createElement("div");
        body.className = "card-body";
        var loc = document.createElement("p");
        loc.className = "mb-1 text-muted small";
        loc.textContent = ubicacion;
        var temp = document.createElement("p");
        temp.className = "display-6 mb-1 weather-temp";
        temp.textContent = datos.temperaturaCelsius + " °C";
        var desc = document.createElement("p");
        desc.className = "mb-0 text-secondary";
        desc.textContent = datos.descripcionClima;
        var metrics = document.createElement("div");
        metrics.className =
            "mt-2 pt-2 border-top border-secondary-subtle weather-metrics";
        metrics.appendChild(crearBloqueMetrica("Humedad", textoMetricaHumedad(datos.humedadRelativaPct)));
        metrics.appendChild(crearBloqueMetrica("Viento", textoMetricaViento(datos.velocidadVientoKmh)));
        metrics.appendChild(
            crearBloqueMetrica("Precip. reciente", textoMetricaPrecip(datos.precipitacionMm))
        );
        body.appendChild(loc);
        body.appendChild(temp);
        body.appendChild(desc);
        body.appendChild(metrics);
        card.appendChild(body);
        col.appendChild(card);
        return col;
    }

    /**
     * Tabla responsive con el pronóstico diario (fecha, máx., mín., estado).
     * @param {HTMLElement} contenedor
     * @param {Array<{fecha:string,fechaLegible:string,tempMaxC:number,tempMinC:number,descripcionClima:string}>} dias
     */
    function renderizarPronosticoDiario(contenedor, dias) {
        contenedor.textContent = "";
        var wrap = document.createElement("div");
        wrap.className = "table-responsive";
        var table = document.createElement("table");
        table.className = "table table-sm table-striped mb-0 align-middle forecast-daily-table";
        var thead = document.createElement("thead");
        var trh = document.createElement("tr");
        var headers = ["Fecha", "Máx.", "Mín.", "Estado"];
        for (var h = 0; h < headers.length; h++) {
            var th = document.createElement("th");
            th.scope = "col";
            th.textContent = headers[h];
            if (h > 0 && h < 3) {
                th.className = "text-end";
            }
            trh.appendChild(th);
        }
        thead.appendChild(trh);
        var tbody = document.createElement("tbody");
        for (var i = 0; i < dias.length; i++) {
            var dia = dias[i];
            var tr = document.createElement("tr");
            var tdF = document.createElement("td");
            tdF.textContent = dia.fechaLegible || dia.fecha || "—";
            tr.appendChild(tdF);
            var tdMax = document.createElement("td");
            tdMax.className = "text-end text-nowrap";
            tdMax.textContent =
                typeof dia.tempMaxC === "number" ? Math.round(dia.tempMaxC) + " °C" : "—";
            tr.appendChild(tdMax);
            var tdMin = document.createElement("td");
            tdMin.className = "text-end text-nowrap";
            tdMin.textContent =
                typeof dia.tempMinC === "number" ? Math.round(dia.tempMinC) + " °C" : "—";
            tr.appendChild(tdMin);
            var tdDesc = document.createElement("td");
            tdDesc.textContent = dia.descripcionClima || "";
            tr.appendChild(tdDesc);
            tbody.appendChild(tr);
        }
        table.appendChild(thead);
        table.appendChild(tbody);
        wrap.appendChild(table);
        contenedor.appendChild(wrap);
    }

    /**
     * @param {{ciudad:string,pais:string,dias:Array}} datos Resultado de getDailyForecast(Batch)
     * @returns {HTMLElement}
     */
    function crearCardPronosticoDiario(datos) {
        var ubicacion = datos.pais ? datos.ciudad + ", " + datos.pais : datos.ciudad;
        var col = document.createElement("div");
        col.className = "col-12 col-md-6";
        col.setAttribute("role", "listitem");
        var card = document.createElement("div");
        card.className = "card h-100 border-secondary-subtle weather-city-card";
        var body = document.createElement("div");
        body.className = "card-body";
        var loc = document.createElement("p");
        loc.className = "mb-1 text-muted small";
        loc.textContent = ubicacion;
        var sub = document.createElement("p");
        sub.className = "small text-secondary mb-2";
        var n = datos.dias && datos.dias.length ? datos.dias.length : 0;
        sub.textContent =
            n === 1 ? "1 día (máx. / mín. · estado)" : n + " días (máx. / mín. · estado)";
        body.appendChild(loc);
        body.appendChild(sub);
        var host = document.createElement("div");
        host.className = "forecast-daily-host";
        if (datos.dias && datos.dias.length) {
            renderizarPronosticoDiario(host, datos.dias);
        }
        body.appendChild(host);
        card.appendChild(body);
        col.appendChild(card);
        return col;
    }

    function mostrarResultados(lista) {
        resultsRow.textContent = "";
        for (var i = 0; i < lista.length; i++) {
            resultsRow.appendChild(crearCardClima(lista[i]));
        }
        if (resultHeading) {
            if (lista.length > 1) {
                resultHeading.textContent = lista.length + " ciudades";
                resultHeading.classList.remove("d-none");
            } else {
                resultHeading.textContent = "";
                resultHeading.classList.add("d-none");
            }
        }
        resultBlock.classList.remove("d-none");
    }

    function mostrarResultadosDiarios(lista, numDias) {
        resultsRow.textContent = "";
        for (var i = 0; i < lista.length; i++) {
            resultsRow.appendChild(crearCardPronosticoDiario(lista[i]));
        }
        if (resultHeading) {
            if (lista.length > 1) {
                resultHeading.textContent =
                    lista.length + " ciudades · pronóstico de " + numDias + " días";
                resultHeading.classList.remove("d-none");
            } else {
                resultHeading.textContent =
                    "Pronóstico de " + numDias + (numDias === 1 ? " día" : " días");
                resultHeading.classList.remove("d-none");
            }
        }
        resultBlock.classList.remove("d-none");
    }

    function showError(message) {
        errorBox.textContent = message;
        errorBox.classList.remove("d-none");
        resultBlock.classList.add("d-none");
    }

    function hideMessages() {
        errorBox.classList.add("d-none");
        errorBox.textContent = "";
        resultBlock.classList.add("d-none");
        resultsRow.textContent = "";
    }

    function mensajeParaUsuario(err) {
        if (!err || !err.code) {
            return err && err.message ? err.message : "Ocurrió un error inesperado.";
        }
        switch (err.code) {
            case "CIUDAD_VACIA":
            case "CIUDAD_NO_ENCONTRADA":
            case "RED":
            case "API":
            case "DATOS_INCOMPLETOS":
                return err.message;
            default:
                return err.message || "Error al consultar el clima.";
        }
    }

    /**
     * Combina caché y red: respeta el orden de `consultas`; solo pide la red para faltantes.
     * @param {{ciudad:string, pais:string}[]} consultas
     * @returns {Promise<WeatherResult[]>}
     */
    function obtenerClimaConCache(consultas) {
        var TTL = WeatherCache.TTL_MS;
        var salida = new Array(consultas.length);
        var faltantes = [];
        var indicesFaltantes = [];

        for (var i = 0; i < consultas.length; i++) {
            var q = consultas[i];
            var clave = WeatherCache.makeKey(q.ciudad, q.pais);
            var hit = WeatherCache.get(clave);
            if (hit) {
                salida[i] = hit;
            } else {
                faltantes.push(q);
                indicesFaltantes.push(i);
            }
        }

        if (faltantes.length === 0) {
            return Promise.resolve(salida);
        }

        var promesaRed;
        if (faltantes.length === 1) {
            promesaRed = WeatherAPI.getWeather(faltantes[0].ciudad, faltantes[0].pais).then(function (d) {
                return [d];
            });
        } else {
            promesaRed = WeatherAPI.getWeatherBatch(faltantes);
        }

        return promesaRed.then(function (listaNueva) {
            for (var j = 0; j < listaNueva.length; j++) {
                var orig = faltantes[j];
                var dato = listaNueva[j];
                var k = WeatherCache.makeKey(orig.ciudad, orig.pais);
                WeatherCache.set(k, dato, TTL);
                salida[indicesFaltantes[j]] = dato;
            }
            return salida;
        });
    }

    /**
     * Caché + red para pronóstico diario (misma ordenación que `consultas`).
     * @param {{ciudad:string,pais:string}[]} consultas
     * @param {number} numDias
     * @returns {Promise<*>}
     */
    function obtenerPronosticoConCache(consultas, numDias) {
        var TTL = WeatherCache.TTL_MS;
        var salida = new Array(consultas.length);
        var faltantes = [];
        var indicesFaltantes = [];

        for (var i = 0; i < consultas.length; i++) {
            var q = consultas[i];
            var clave = WeatherCache.makeDailyKey(q.ciudad, q.pais, numDias);
            var hit = WeatherCache.get(clave);
            if (hit) {
                salida[i] = hit;
            } else {
                faltantes.push(q);
                indicesFaltantes.push(i);
            }
        }

        if (faltantes.length === 0) {
            return Promise.resolve(salida);
        }

        var promesaRed;
        if (faltantes.length === 1) {
            promesaRed = WeatherAPI.getDailyForecast(
                faltantes[0].ciudad,
                faltantes[0].pais,
                numDias
            ).then(function (d) {
                return [d];
            });
        } else {
            promesaRed = WeatherAPI.getDailyForecastBatch(faltantes, numDias);
        }

        return promesaRed.then(function (listaNueva) {
            for (var j = 0; j < listaNueva.length; j++) {
                var orig = faltantes[j];
                var dato = listaNueva[j];
                var k = WeatherCache.makeDailyKey(orig.ciudad, orig.pais, numDias);
                WeatherCache.set(k, dato, TTL);
                salida[indicesFaltantes[j]] = dato;
            }
            return salida;
        });
    }

    form.addEventListener("submit", function (e) {
        e.preventDefault();
        var consultas = recolectarConsultas();
        if (!consultas.length) {
            showError("Escribe al menos el nombre de una ciudad.");
            return;
        }

        hideMessages();
        searchBtn.disabled = true;

        var numDias = 0;
        if (forecastDaysSelect && forecastDaysSelect.value !== "") {
            numDias = parseInt(forecastDaysSelect.value, 10);
            if (isNaN(numDias)) {
                numDias = 0;
            }
        }

        var promesa;
        if (numDias > 0) {
            promesa = obtenerPronosticoConCache(consultas, numDias).then(function (lista) {
                mostrarResultadosDiarios(lista, numDias);
            });
        } else {
            promesa = obtenerClimaConCache(consultas).then(function (lista) {
                mostrarResultados(lista);
            });
        }

        promesa
            .catch(function (err) {
                showError(mensajeParaUsuario(err));
            })
            .finally(function () {
                searchBtn.disabled = false;
            });
    });
});
