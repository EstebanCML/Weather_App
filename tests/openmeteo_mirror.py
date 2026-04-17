"""
Réplica en Python del flujo de assets/js/api.js (Open-Meteo Geocoding + Forecast).
Sirve para probar la misma lógica que tu app sin abrir el navegador.

Solo usa la biblioteca estándar (urllib + json).
"""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

GEO_BASE = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_BASE = "https://api.open-meteo.com/v1/forecast"
USER_AGENT = "WeatherAppPythonTests/1.0"


class WeatherAPIError(Exception):
    """Equivale a lanzar Error con err.code en JavaScript."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def descripcion_clima_wmo(codigo: int) -> str:
    if codigo == 0:
        return "Cielo despejado"
    if codigo == 1:
        return "Mayormente despejado"
    if codigo == 2:
        return "Parcialmente nublado"
    if codigo == 3:
        return "Nublado"
    if codigo in (45, 48):
        return "Niebla"
    if codigo in (51, 53, 55):
        return "Llovizna"
    if codigo in (56, 57):
        return "Llovizna helada"
    if codigo in (61, 63, 65):
        return "Lluvia"
    if codigo in (66, 67):
        return "Lluvia helada"
    if codigo in (71, 73, 75):
        return "Nieve"
    if codigo == 77:
        return "Granos de nieve"
    if codigo in (80, 81, 82):
        return "Chubascos"
    if codigo in (85, 86):
        return "Chubascos de nieve"
    if codigo == 95:
        return "Tormenta eléctrica"
    if codigo in (96, 99):
        return "Tormenta con granizo"
    return "Condición desconocida"


def elegir_lugar(resultados: list[dict], nombre_pais_opcional: str) -> dict | None:
    if not resultados:
        return None
    pais_filtro = nombre_pais_opcional.strip() if isinstance(nombre_pais_opcional, str) else ""
    if not pais_filtro:
        return resultados[0]
    p = pais_filtro.lower()
    es_codigo_iso = len(p) == 2
    for r in resultados:
        cc = r.get("country_code")
        country = r.get("country")
        if es_codigo_iso and cc and str(cc).lower() == p:
            return r
        if country and p in str(country).lower():
            return r
        if country and str(country).lower() in p:
            return r
    return None


def _http_get_json(url: str) -> object:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        raise WeatherAPIError("API", f"La API falló (código {e.code}).") from e
    except urllib.error.URLError as e:
        raise WeatherAPIError(
            "RED",
            "Problema de red: no se pudo contactar el servicio. Revisa tu conexión.",
        ) from e
    try:
        return json.loads(body)
    except json.JSONDecodeError as e:
        raise WeatherAPIError("API", "La API devolvió datos que no se pudieron leer.") from e


def _geocodificar(nombre_ciudad: str, nombre_pais_opcional: str) -> dict:
    nombre = nombre_ciudad.strip() if isinstance(nombre_ciudad, str) else ""
    if not nombre:
        raise WeatherAPIError("CIUDAD_VACIA", "Escribe el nombre de una ciudad.")

    pais_filtro = nombre_pais_opcional.strip() if isinstance(nombre_pais_opcional, str) else ""
    params: dict[str, str] = {
        "name": nombre,
        "count": "10" if pais_filtro else "1",
        "language": "es",
    }
    if len(pais_filtro) == 2 and pais_filtro.isalpha():
        params["countryCode"] = pais_filtro.upper()
    geo_url = f"{GEO_BASE}?{urllib.parse.urlencode(params)}"

    datos_geo = _http_get_json(geo_url)
    if not isinstance(datos_geo, dict):
        raise WeatherAPIError("API", "La API devolvió datos que no se pudieron leer.")

    results = datos_geo.get("results") or []
    if not results:
        raise WeatherAPIError(
            "CIUDAD_NO_ENCONTRADA",
            f'No encontramos "{nombre}". Prueba con otro nombre o más específico.',
        )

    lugar = elegir_lugar(results, pais_filtro)
    if not lugar:
        raise WeatherAPIError(
            "CIUDAD_NO_ENCONTRADA",
            f'No encontramos "{nombre}" en el país indicado. Revisa la ortografía o prueba solo con la ciudad.',
        )
    return lugar


def _pronostico_actual_coordenadas(latitudes: list[float], longitudes: list[float]) -> list[dict]:
    if not latitudes or len(latitudes) != len(longitudes):
        raise WeatherAPIError("DATOS_INCOMPLETOS", "Solicitud de clima inconsistente.")
    fc_params = {
        "latitude": ",".join(str(x) for x in latitudes),
        "longitude": ",".join(str(x) for x in longitudes),
        "current": "temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,precipitation",
        "wind_speed_unit": "kmh",
        "timezone": "auto",
        "forecast_days": "0",
    }
    forecast_url = f"{FORECAST_BASE}?{urllib.parse.urlencode(fc_params)}"
    datos_clima = _http_get_json(forecast_url)
    if isinstance(datos_clima, dict):
        bloques = [datos_clima]
    elif isinstance(datos_clima, list):
        bloques = datos_clima
    else:
        raise WeatherAPIError("API", "La respuesta del clima no es válida.")
    if len(bloques) != len(latitudes):
        raise WeatherAPIError(
            "DATOS_INCOMPLETOS",
            "La respuesta del clima no coincide con el número de ubicaciones.",
        )
    return bloques


def _numero_actual(val: object) -> float | None:
    if isinstance(val, (int, float)) and val == val:  # not NaN
        return float(val)
    return None


def _armar_resultado(lugar: dict, nombre_busqueda: str, bloque: dict) -> dict:
    current = bloque.get("current")
    temp = current.get("temperature_2m") if isinstance(current, dict) else None
    if not isinstance(temp, (int, float)):
        raise WeatherAPIError(
            "DATOS_INCOMPLETOS",
            "No llegó la temperatura actual desde el servidor.",
        )
    codigo = current.get("weather_code")
    descripcion = (
        descripcion_clima_wmo(int(codigo)) if isinstance(codigo, int) else descripcion_clima_wmo(-1)
    )
    return {
        "ciudad": lugar.get("name") or nombre_busqueda,
        "pais": str(lugar["country"]) if lugar.get("country") else "",
        "temperaturaCelsius": float(temp),
        "descripcionClima": descripcion,
        "humedadRelativaPct": _numero_actual(current.get("relative_humidity_2m")),
        "velocidadVientoKmh": _numero_actual(current.get("wind_speed_10m")),
        "precipitacionMm": _numero_actual(current.get("precipitation")),
    }


def get_weather(nombre_ciudad: str, nombre_pais_opcional: str = "") -> dict:
    """
    Devuelve el mismo tipo de objeto que WeatherAPI.getWeather en JS:
    ciudad, pais, temperaturaCelsius, descripcionClima,
    humedadRelativaPct, velocidadVientoKmh, precipitacionMm (float o None).
    """
    nombre = nombre_ciudad.strip() if isinstance(nombre_ciudad, str) else ""
    pais_filtro = nombre_pais_opcional.strip() if isinstance(nombre_pais_opcional, str) else ""
    lugar = _geocodificar(nombre, pais_filtro)
    bloques = _pronostico_actual_coordenadas([lugar["latitude"]], [lugar["longitude"]])
    return _armar_resultado(lugar, nombre, bloques[0])


def get_weather_batch(consultas: list[dict]) -> list[dict]:
    """
    Equivalente a WeatherAPI.getWeatherBatch: lista de dicts con claves 'ciudad' y opcional 'pais'.
    Geocodificación en paralelo y un solo GET de forecast.
    """
    if not consultas:
        raise WeatherAPIError("CIUDAD_VACIA", "Indica al menos una ciudad.")

    items: list[tuple[str, str]] = []
    for q in consultas:
        ciudad = (q.get("ciudad") or "").strip() if isinstance(q.get("ciudad"), str) else ""
        if not ciudad:
            raise WeatherAPIError("CIUDAD_VACIA", "Cada entrada debe incluir el nombre de una ciudad.")
        pais = (q.get("pais") or "").strip() if isinstance(q.get("pais"), str) else ""
        items.append((ciudad, pais))

    lugares: list[dict] = []
    with ThreadPoolExecutor(max_workers=min(8, len(items))) as pool:
        futures = [pool.submit(_geocodificar, ciudad, pais) for ciudad, pais in items]
        for fut in futures:
            lugares.append(fut.result())

    lats = [float(x["latitude"]) for x in lugares]
    lons = [float(x["longitude"]) for x in lugares]
    bloques = _pronostico_actual_coordenadas(lats, lons)
    return [_armar_resultado(lugares[i], items[i][0], bloques[i]) for i in range(len(lugares))]
