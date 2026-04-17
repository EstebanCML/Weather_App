/**
 * Caché en localStorage con caducidad (TTL). Útil para no repetir llamadas a la API.
 */
(function (window) {
    var PREFIX = "weather-cache::v1::";
    /** @type {number} Duración por defecto: 12 minutos */
    var DEFAULT_TTL_MS = 12 * 60 * 1000;

    /**
     * @param {string} storageKey Clave completa (p. ej. la de `makeWeatherCacheKey`).
     * @returns {*|null} `data` si existe y no ha caducado; si expiró, borra la entrada y devuelve `null`.
     */
    function cacheGet(storageKey) {
        try {
            var raw = localStorage.getItem(storageKey);
            if (!raw) {
                return null;
            }
            var o = JSON.parse(raw);
            if (!o || typeof o.exp !== "number") {
                localStorage.removeItem(storageKey);
                return null;
            }
            if (Date.now() >= o.exp) {
                localStorage.removeItem(storageKey);
                return null;
            }
            return o.data;
        } catch (e) {
            return null;
        }
    }

    /**
     * @param {string} storageKey
     * @param {*} payload Valor serializable a JSON (p. ej. WeatherResult).
     * @param {number} ttlMs Milisegundos hasta la caducidad desde ahora.
     */
    function cacheSet(storageKey, payload, ttlMs) {
        var ttl = typeof ttlMs === "number" && ttlMs > 0 ? ttlMs : DEFAULT_TTL_MS;
        try {
            var exp = Date.now() + ttl;
            localStorage.setItem(storageKey, JSON.stringify({ exp: exp, data: payload }));
        } catch (e) {
            /* cuota llena o modo privado */
        }
    }

    /**
     * Clave estable por consulta (ciudad + país opcional).
     * @param {string} ciudad
     * @param {string} [pais=""]
     * @returns {string}
     */
    function makeWeatherCacheKey(ciudad, pais) {
        var c = typeof ciudad === "string" ? ciudad.trim().toLowerCase() : "";
        var p = typeof pais === "string" ? pais.trim().toLowerCase() : "";
        return PREFIX + c + "::" + p;
    }

    /**
     * Clave para pronóstico diario (incluye número de días acotado 1–16).
     * @param {string} ciudad
     * @param {string} [pais=""]
     * @param {number} numDias
     * @returns {string}
     */
    function makeDailyForecastKey(ciudad, pais, numDias) {
        var base = makeWeatherCacheKey(ciudad, pais);
        var d = Math.floor(Number(numDias));
        if (isNaN(d) || d < 1) {
            d = 1;
        }
        if (d > 16) {
            d = 16;
        }
        return base + "::daily::" + String(d);
    }

    window.WeatherCache = {
        get: cacheGet,
        set: cacheSet,
        makeKey: makeWeatherCacheKey,
        makeDailyKey: makeDailyForecastKey,
        TTL_MS: DEFAULT_TTL_MS
    };
})(window);
