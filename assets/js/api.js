/**
 * Open-Meteo (sin API key): geocodificación + clima actual.
 * Esta capa usa fetch(); la UI en main.js usa el DOM estándar del navegador.
 *
 * Varias ciudades: geocodificación en paralelo y **un solo GET** a forecast con
 * latitude/longitude separados por comas (documentación Open-Meteo).
 */
(function (window) {
    var GEO_BASE = "https://geocoding-api.open-meteo.com/v1/search";
    var FORECAST_BASE = "https://api.open-meteo.com/v1/forecast";
    /**
     * Convierte el código WMO de Open-Meteo en texto legible (español).
     * Tabla oficial: https://open-meteo.com/en/docs
     */
    function descripcionClimaWMO(codigo) {
        if (codigo === 0) return "Cielo despejado";
        if (codigo === 1) return "Mayormente despejado";
        if (codigo === 2) return "Parcialmente nublado";
        if (codigo === 3) return "Nublado";
        if (codigo === 45 || codigo === 48) return "Niebla";
        if (codigo === 51 || codigo === 53 || codigo === 55) return "Llovizna";
        if (codigo === 56 || codigo === 57) return "Llovizna helada";
        if (codigo === 61 || codigo === 63 || codigo === 65) return "Lluvia";
        if (codigo === 66 || codigo === 67) return "Lluvia helada";
        if (codigo === 71 || codigo === 73 || codigo === 75) return "Nieve";
        if (codigo === 77) return "Granos de nieve";
        if (codigo === 80 || codigo === 81 || codigo === 82) return "Chubascos";
        if (codigo === 85 || codigo === 86) return "Chubascos de nieve";
        if (codigo === 95) return "Tormenta eléctrica";
        if (codigo === 96 || codigo === 99) return "Tormenta con granizo";
        return "Condición desconocida";
    }
    /**
     * Elige el lugar correcto cuando hay varios resultados (p. ej. varias "Springfield").
     * Si indicas país, se compara con el nombre del país o con el código ISO de 2 letras (CL, ES).
     */
    function elegirLugar(resultados, nombrePaisOpcional) {
        if (!resultados || !resultados.length) {
            return null;
        }
        var paisFiltro = typeof nombrePaisOpcional === "string" ? nombrePaisOpcional.trim() : "";
        if (!paisFiltro) {
            return resultados[0];
        }
        var p = paisFiltro.toLowerCase();
        var esCodigoIso = p.length === 2;
        for (var i = 0; i < resultados.length; i++) {
            var r = resultados[i];
            if (esCodigoIso && r.country_code && String(r.country_code).toLowerCase() === p) {
                return r;
            }
            if (r.country && String(r.country).toLowerCase().indexOf(p) !== -1) {
                return r;
            }
            if (r.country && p.indexOf(String(r.country).toLowerCase()) !== -1) {
                return r;
            }
        }
        return null;
    }
    /**
     * Resuelve nombre de ciudad → lugar (geocoding). Lanza los mismos `Error` que `getWeather`.
     *
     * @param {string} nombreCiudad Tras trim, no vacío.
     * @param {string} nombrePaisOpcional
     * @returns {Promise<Object>} Entrada de `results` del geocoder.
     */
    async function geocodificarLugar(nombreCiudad, nombrePaisOpcional) {
        var geoUrl = new URL(GEO_BASE);
        geoUrl.searchParams.set("name", nombreCiudad);
        var paisFiltro = typeof nombrePaisOpcional === "string" ? nombrePaisOpcional.trim() : "";
        var paisIso2 = /^[A-Za-z]{2}$/.test(paisFiltro) ? paisFiltro.toUpperCase() : "";
        if (paisIso2) {
            geoUrl.searchParams.set("countryCode", paisIso2);
        }
        geoUrl.searchParams.set("count", paisFiltro ? "10" : "1");
        geoUrl.searchParams.set("language", "es");
        var resGeo;
        try {
            resGeo = await fetch(geoUrl.toString());
        } catch (errRed) {
            var red = new Error("Problema de red: no se pudo contactar el servicio. Revisa tu conexión.");
            red.code = "RED";
            throw red;
        }
        if (!resGeo.ok) {
            var errApi = new Error("La API de ubicaciones falló (código " + resGeo.status + ").");
            errApi.code = "API";
            throw errApi;
        }
        var datosGeo;
        try {
            datosGeo = await resGeo.json();
        } catch (e) {
            var errJson = new Error("La API devolvió datos que no se pudieron leer.");
            errJson.code = "API";
            throw errJson;
        }
        if (!datosGeo.results || !datosGeo.results.length) {
            var noEncontrada = new Error(
                'No encontramos "' + nombreCiudad + '". Prueba con otro nombre o más específico.'
            );
            noEncontrada.code = "CIUDAD_NO_ENCONTRADA";
            throw noEncontrada;
        }
        var lugar = elegirLugar(datosGeo.results, paisFiltro);
        if (!lugar) {
            var noEnPais = new Error(
                'No encontramos "' +
                    nombreCiudad +
                    '" en el país indicado. Revisa la ortografía o prueba solo con la ciudad.'
            );
            noEnPais.code = "CIUDAD_NO_ENCONTRADA";
            throw noEnPais;
        }
        return lugar;
    }
    /**
     * Un GET a forecast con varias coordenadas (listas paralelas en la URL).
     *
     * @param {number[]} latitudes
     * @param {number[]} longitudes
     * @returns {Promise<Object[]>} Un objeto pronóstico por ubicación (mismo orden).
     */
    async function pronosticoActualEnCoordenadas(latitudes, longitudes) {
        if (!latitudes.length || latitudes.length !== longitudes.length) {
            var inc = new Error("Solicitud de clima inconsistente.");
            inc.code = "DATOS_INCOMPLETOS";
            throw inc;
        }
        var forecastUrl = new URL(FORECAST_BASE);
        forecastUrl.searchParams.set("latitude", latitudes.join(","));
        forecastUrl.searchParams.set("longitude", longitudes.join(","));
        forecastUrl.searchParams.set(
            "current",
            "temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,precipitation"
        );
        forecastUrl.searchParams.set("wind_speed_unit", "kmh");
        forecastUrl.searchParams.set("timezone", "auto");
        forecastUrl.searchParams.set("forecast_days", "0");
        var resClima;
        try {
            resClima = await fetch(forecastUrl.toString());
        } catch (errRed2) {
            var red2 = new Error("Problema de red al obtener el clima. Intenta de nuevo.");
            red2.code = "RED";
            throw red2;
        }
        if (!resClima.ok) {
            var errApi2 = new Error("La API del clima falló (código " + resClima.status + ").");
            errApi2.code = "API";
            throw errApi2;
        }
        var datosClima;
        try {
            datosClima = await resClima.json();
        } catch (e2) {
            var errJson2 = new Error("La respuesta del clima no es válida.");
            errJson2.code = "API";
            throw errJson2;
        }
        var lista = Array.isArray(datosClima) ? datosClima : [datosClima];
        if (lista.length !== latitudes.length) {
            var mal = new Error("La respuesta del clima no coincide con el número de ubicaciones.");
            mal.code = "DATOS_INCOMPLETOS";
            throw mal;
        }
        return lista;
    }
    /**
     * Acota el número de días de pronóstico al rango admitido por Open-Meteo (1–16).
     * @param {*} n
     * @returns {number}
     */
    function acotarDiasPronostico(n) {
        var x = Math.floor(Number(n));
        if (isNaN(x)) {
            return 7;
        }
        if (x < 1) {
            return 1;
        }
        if (x > 16) {
            return 16;
        }
        return x;
    }
    /**
     * @param {string} isoDia Fecha tipo YYYY-MM-DD
     * @returns {string}
     */
    function formatearFechaLegible(isoDia) {
        if (typeof isoDia !== "string" || !isoDia) {
            return "";
        }
        var partes = isoDia.split("-");
        if (partes.length !== 3) {
            return isoDia;
        }
        var y = parseInt(partes[0], 10);
        var m = parseInt(partes[1], 10) - 1;
        var d = parseInt(partes[2], 10);
        if (isNaN(y) || isNaN(m) || isNaN(d)) {
            return isoDia;
        }
        var dt = new Date(y, m, d);
        return dt.toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" });
    }
    /**
     * Pronóstico **diario** (un GET con varias coordenadas si aplica).
     *
     * @param {number[]} latitudes
     * @param {number[]} longitudes
     * @param {number} numDias 1–16 (se acota con `acotarDiasPronostico`)
     * @returns {Promise<Object[]>} Un objeto forecast por ubicación (mismo orden).
     */
    async function pronosticoDiarioEnCoordenadas(latitudes, longitudes, numDias) {
        if (!latitudes.length || latitudes.length !== longitudes.length) {
            var inc = new Error("Solicitud de pronóstico inconsistente.");
            inc.code = "DATOS_INCOMPLETOS";
            throw inc;
        }
        var dias = acotarDiasPronostico(numDias);
        var forecastUrl = new URL(FORECAST_BASE);
        forecastUrl.searchParams.set("latitude", latitudes.join(","));
        forecastUrl.searchParams.set("longitude", longitudes.join(","));
        forecastUrl.searchParams.set(
            "daily",
            "weather_code,temperature_2m_max,temperature_2m_min"
        );
        forecastUrl.searchParams.set("timezone", "auto");
        forecastUrl.searchParams.set("forecast_days", String(dias));
        var resClima;
        try {
            resClima = await fetch(forecastUrl.toString());
        } catch (errRed) {
            var red = new Error("Problema de red al obtener el pronóstico. Intenta de nuevo.");
            red.code = "RED";
            throw red;
        }
        if (!resClima.ok) {
            var errApi = new Error("La API del clima falló (código " + resClima.status + ").");
            errApi.code = "API";
            throw errApi;
        }
        var datosClima;
        try {
            datosClima = await resClima.json();
        } catch (e) {
            var errJson = new Error("La respuesta del pronóstico no es válida.");
            errJson.code = "API";
            throw errJson;
        }
        var lista = Array.isArray(datosClima) ? datosClima : [datosClima];
        if (lista.length !== latitudes.length) {
            var mal = new Error("La respuesta del clima no coincide con el número de ubicaciones.");
            mal.code = "DATOS_INCOMPLETOS";
            throw mal;
        }
        return lista;
    }
    /**
     * @param {Object} lugar Resultado del geocoder
     * @param {string} nombreBusqueda Texto original (fallback de nombre)
     * @param {Object} bloquePronostico Un elemento del array o el objeto único de forecast
     * @returns {DailyForecastResult}
     */
    function construirResultadoPronosticoDiario(lugar, nombreBusqueda, bloquePronostico) {
        var daily = bloquePronostico.daily;
        if (
            !daily ||
            !Array.isArray(daily.time) ||
            !Array.isArray(daily.weather_code) ||
            !Array.isArray(daily.temperature_2m_max) ||
            !Array.isArray(daily.temperature_2m_min)
        ) {
            var incompleto = new Error("No llegó el pronóstico diario completo desde el servidor.");
            incompleto.code = "DATOS_INCOMPLETOS";
            throw incompleto;
        }
        var n = daily.time.length;
        if (
            n !== daily.weather_code.length ||
            n !== daily.temperature_2m_max.length ||
            n !== daily.temperature_2m_min.length
        ) {
            var mal = new Error("Los datos del pronóstico diario están incompletos.");
            mal.code = "DATOS_INCOMPLETOS";
            throw mal;
        }
        if (n === 0) {
            var vacio = new Error("El servidor no devolvió días de pronóstico.");
            vacio.code = "DATOS_INCOMPLETOS";
            throw vacio;
        }
        var dias = [];
        for (var i = 0; i < n; i++) {
            var cod = daily.weather_code[i];
            var tmax = daily.temperature_2m_max[i];
            var tmin = daily.temperature_2m_min[i];
            if (typeof tmax !== "number" || typeof tmin !== "number") {
                var bad = new Error("Faltan temperaturas en el pronóstico diario.");
                bad.code = "DATOS_INCOMPLETOS";
                throw bad;
            }
            dias.push({
                fecha: daily.time[i],
                fechaLegible: formatearFechaLegible(daily.time[i]),
                tempMaxC: tmax,
                tempMinC: tmin,
                descripcionClima: descripcionClimaWMO(typeof cod === "number" ? cod : -1),
                weatherCode: typeof cod === "number" ? cod : -1
            });
        }
        return {
            ciudad: lugar.name || nombreBusqueda,
            pais: lugar.country ? String(lugar.country) : "",
            dias: dias
        };
    }
    /**
     * @param {*} v Valor leído de la API en `current`.
     * @returns {number|null} Número finito o `null` si no es usable.
     */
    function numeroActualValido(v) {
        return typeof v === "number" && !isNaN(v) ? v : null;
    }
    /**
     * Arma el objeto {@link WeatherResult} a partir de la respuesta de forecast (bloque `current`).
     *
     * @param {Object} lugar Entrada elegida del geocoder de Open-Meteo.
     * @param {string} nombreBusqueda Texto que escribió el usuario (respaldo del nombre de ciudad).
     * @param {Object} bloquePronostico Fragmento JSON de `/v1/forecast` para una ubicación.
     * @returns {WeatherResult}
     * @throws {Error} `DATOS_INCOMPLETOS` si falta temperatura actual válida.
     */
    function construirResultadoClima(lugar, nombreBusqueda, bloquePronostico) {
        if (!bloquePronostico.current || typeof bloquePronostico.current.temperature_2m !== "number") {
            var incompleto = new Error("No llegó la temperatura actual desde el servidor.");
            incompleto.code = "DATOS_INCOMPLETOS";
            throw incompleto;
        }
        var cur = bloquePronostico.current;
        var temp = cur.temperature_2m;
        var codigoTiempo = cur.weather_code;
        var descripcion = descripcionClimaWMO(typeof codigoTiempo === "number" ? codigoTiempo : -1);
        return {
            ciudad: lugar.name || nombreBusqueda,
            pais: lugar.country ? String(lugar.country) : "",
            temperaturaCelsius: temp,
            descripcionClima: descripcion,
            humedadRelativaPct: numeroActualValido(cur.relative_humidity_2m),
            velocidadVientoKmh: numeroActualValido(cur.wind_speed_10m),
            precipitacionMm: numeroActualValido(cur.precipitation)
        };
    }
    /**
     * Resultado exitoso de `WeatherAPI.getWeather` (tras geocoding y forecast correctos).
     *
     * @typedef {Object} WeatherResult
     * @property {string} ciudad
     *   Nombre de la ciudad según el geocoder de Open-Meteo (o el texto buscado si no hay nombre).
     * @property {string} pais
     *   Nombre del país (p. ej. `"Chile"`). Cadena vacía si la API no envía país.
     * @property {number} temperaturaCelsius
     *   Temperatura actual del aire a 2 metros, en grados Celsius.
     * @property {string} descripcionClima
     *   Descripción del estado del cielo en español, derivada del código WMO de Open-Meteo.
     * @property {number|null} humedadRelativaPct
     *   Humedad relativa a 2 m (%), o null si la API no envía valor válido.
     * @property {number|null} velocidadVientoKmh
     *   Velocidad del viento a 10 m (km/h), o null si no hay valor válido.
     * @property {number|null} precipitacionMm
     *   Precipitación en la ventana reciente que indica Open-Meteo (mm), o null si no hay valor válido.
     */
    /**
     * Un día dentro de `DailyForecastResult.dias`.
     *
     * @typedef {Object} DiaPronostico
     * @property {string} fecha Fecha en formato YYYY-MM-DD (Open-Meteo).
     * @property {string} fechaLegible Fecha breve en locale `es`.
     * @property {number} tempMaxC Temperatura máxima diaria (°C).
     * @property {number} tempMinC Temperatura mínima diaria (°C).
     * @property {string} descripcionClima Estado del cielo en español (WMO).
     * @property {number} weatherCode Código WMO numérico.
     */
    /**
     * Resultado de `getDailyForecast` / `getDailyForecastBatch`.
     *
     * @typedef {Object} DailyForecastResult
     * @property {string} ciudad
     * @property {string} pais
     * @property {DiaPronostico[]} dias Lista ordenada (desde hoy).
     */
    /**
     * @typedef {Object} ConsultaCiudad
     * @property {string} ciudad Nombre a geocodificar (obligatorio).
     * @property {string} [pais] País opcional (texto o ISO-2), igual que en `getWeather`.
     */
    /**
     * Obtiene el **clima actual** (una ciudad) usando Open-Meteo **sin API key**.
     *
     * Encadena geocodificación + forecast. Son **dos** peticiones HTTP GET consecutivas
     * (Geocoding API → Forecast API). Los fallos se expresan como `Error` con **`err.code`**
     * (uso en código) y **`err.message`** (texto para el usuario).
     *
     * **Pasos internos (orden):**
     *
     * 1. Normalizar `nombreCiudad` con `trim`. Si queda vacío → lanzar `CIUDAD_VACIA`.
     * 2. Normalizar país opcional (`trim` o cadena vacía).
     * 3. **`geocodificarLugar`:** GET al geocoder; elegir resultado según país si aplica.
     * 4. **`pronosticoActualEnCoordenadas`:** GET a forecast con lat/lon de ese lugar
     *    (parámetro `current` con temperatura, código WMO, humedad, viento, precipitación).
     * 5. **`construirResultadoClima`:** mapear respuesta a {@link WeatherResult}.
     *
     * @param {string} nombreCiudad
     *   Nombre de la ciudad o localidad (obligatorio tras `trim`). No puede ser solo espacios.
     * @param {string} [nombrePaisOpcional=""]
     *   Filtro opcional: nombre de país (p. ej. `"Chile"`) o código **ISO-3166 alpha-2**
     *   de dos letras (p. ej. `"CL"`). Reduce ambigüedad cuando hay varias ciudades homónimas.
     *
     * @returns {Promise<WeatherResult>}
     *   Objeto con ciudad, país, temperatura, descripción en español y métricas opcionales
     *   (`humedadRelativaPct`, `velocidadVientoKmh`, `precipitacionMm` pueden ser `null`).
     *
     * @throws {Error} Errores con `code` entre:
     *   - `CIUDAD_VACIA` — nombre vacío tras validar.
     *   - `CIUDAD_NO_ENCONTRADA` — sin resultados o ninguno coincide con el país indicado.
     *   - `RED` — fallo de red al llamar geocoding o forecast.
     *   - `API` — HTTP no OK o JSON inválido.
     *   - `DATOS_INCOMPLETOS` — respuesta sin temperatura actual usable.
     *
     * @example
     * // Uso desde consola del navegador (misma página que carga `api.js`):
     * WeatherAPI.getWeather("Valparaíso", "CL")
     *   .then(function (data) {
     *     console.log(data.ciudad, data.temperaturaCelsius + " °C", data.descripcionClima);
     *   })
     *   .catch(function (err) {
     *     console.error(err.code, err.message);
     *   });
     *
     * @see {@link https://open-meteo.com/en/docs} Documentación Open-Meteo
     */
    async function getWeather(nombreCiudad, nombrePaisOpcional) {
        var nombre = typeof nombreCiudad === "string" ? nombreCiudad.trim() : "";
        if (!nombre) {
            var vacia = new Error("Escribe el nombre de una ciudad.");
            vacia.code = "CIUDAD_VACIA";
            throw vacia;
        }
        var paisFiltro = typeof nombrePaisOpcional === "string" ? nombrePaisOpcional.trim() : "";
        var lugar = await geocodificarLugar(nombre, paisFiltro);
        var pronos = await pronosticoActualEnCoordenadas([lugar.latitude], [lugar.longitude]);
        return construirResultadoClima(lugar, nombre, pronos[0]);
    }
    /**
     * Varias ciudades: geocodificación **en paralelo** y **una sola** petición a forecast con todas
     * las coordenadas (parámetros `latitude` y `longitude` con valores separados por comas).
     *
     * @param {ConsultaCiudad[]} consultas Al menos una entrada con `ciudad` no vacío.
     * @returns {Promise<WeatherResult[]>} Mismo orden que `consultas`.
     * @throws {Error} Mismos `code` que `getWeather`; lista vacía → `CIUDAD_VACIA`.
     */
    async function getWeatherBatch(consultas) {
        if (!Array.isArray(consultas) || consultas.length === 0) {
            var listaVacia = new Error("Indica al menos una ciudad.");
            listaVacia.code = "CIUDAD_VACIA";
            throw listaVacia;
        }
        var tareas = consultas.map(function (q) {
            var ciudad = typeof q.ciudad === "string" ? q.ciudad.trim() : "";
            if (!ciudad) {
                var v = new Error("Cada entrada debe incluir el nombre de una ciudad.");
                v.code = "CIUDAD_VACIA";
                throw v;
            }
            var pais = typeof q.pais === "string" ? q.pais.trim() : "";
            return geocodificarLugar(ciudad, pais).then(function (lugar) {
                return { lugar: lugar, nombreBusqueda: ciudad };
            });
        });
        var resueltos = await Promise.all(tareas);
        var lats = resueltos.map(function (r) {
            return r.lugar.latitude;
        });
        var lons = resueltos.map(function (r) {
            return r.lugar.longitude;
        });
        var pronos = await pronosticoActualEnCoordenadas(lats, lons);
        return resueltos.map(function (r, i) {
            return construirResultadoClima(r.lugar, r.nombreBusqueda, pronos[i]);
        });
    }
    /**
     * Pronóstico diario (N días) para una ciudad: geocoding + un GET `daily` en Open-Meteo.
     *
     * @param {string} nombreCiudad
     * @param {string} [nombrePaisOpcional=""]
     * @param {number} [numDias=7] Entre 1 y 16 (se acota).
     * @returns {Promise<DailyForecastResult>}
     * @throws {Error} Mismos `code` que `getWeather`.
     */
    async function getDailyForecast(nombreCiudad, nombrePaisOpcional, numDias) {
        var nombre = typeof nombreCiudad === "string" ? nombreCiudad.trim() : "";
        if (!nombre) {
            var vacia = new Error("Escribe el nombre de una ciudad.");
            vacia.code = "CIUDAD_VACIA";
            throw vacia;
        }
        var paisFiltro = typeof nombrePaisOpcional === "string" ? nombrePaisOpcional.trim() : "";
        var lugar = await geocodificarLugar(nombre, paisFiltro);
        var diasArg = typeof numDias === "undefined" ? 7 : numDias;
        var pronos = await pronosticoDiarioEnCoordenadas(
            [lugar.latitude],
            [lugar.longitude],
            diasArg
        );
        return construirResultadoPronosticoDiario(lugar, nombre, pronos[0]);
    }
    /**
     * Varias ciudades: geocoding en paralelo y **un solo** GET de pronóstico diario.
     *
     * @param {ConsultaCiudad[]} consultas
     * @param {number} [numDias=7] Entre 1 y 16 (se acota).
     * @returns {Promise<DailyForecastResult[]>} Mismo orden que `consultas`.
     */
    async function getDailyForecastBatch(consultas, numDias) {
        if (!Array.isArray(consultas) || consultas.length === 0) {
            var listaVacia = new Error("Indica al menos una ciudad.");
            listaVacia.code = "CIUDAD_VACIA";
            throw listaVacia;
        }
        var tareas = consultas.map(function (q) {
            var ciudad = typeof q.ciudad === "string" ? q.ciudad.trim() : "";
            if (!ciudad) {
                var v = new Error("Cada entrada debe incluir el nombre de una ciudad.");
                v.code = "CIUDAD_VACIA";
                throw v;
            }
            var pais = typeof q.pais === "string" ? q.pais.trim() : "";
            return geocodificarLugar(ciudad, pais).then(function (lugar) {
                return { lugar: lugar, nombreBusqueda: ciudad };
            });
        });
        var resueltos = await Promise.all(tareas);
        var lats = resueltos.map(function (r) {
            return r.lugar.latitude;
        });
        var lons = resueltos.map(function (r) {
            return r.lugar.longitude;
        });
        var diasArg = typeof numDias === "undefined" ? 7 : numDias;
        var pronos = await pronosticoDiarioEnCoordenadas(lats, lons, diasArg);
        return resueltos.map(function (r, i) {
            return construirResultadoPronosticoDiario(r.lugar, r.nombreBusqueda, pronos[i]);
        });
    }
    window.WeatherAPI = {
        getWeather: getWeather,
        getWeatherBatch: getWeatherBatch,
        getDailyForecast: getDailyForecast,
        getDailyForecastBatch: getDailyForecastBatch
    };
})(window);
