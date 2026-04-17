# Weather App — Clima por ciudad

Aplicación web para consultar el **clima actual** y un **pronóstico diario** (hasta 16 días) por nombre de ciudad. Usa la **API de geocodificación** y la **API de pronóstico** de [Open-Meteo](https://open-meteo.com/) (sin API key). Interfaz con **HTML5**, **CSS**, **JavaScript** y **Bootstrap 5** (tema claro/oscuro).

## Resumen del proyecto

1. El usuario puede añadir **varias filas** ciudad + **país opcional** (o código ISO de dos letras, p. ej. `CL`) para homónimos.
2. Con el selector **“Días de pronóstico”** elige **solo clima actual** (`0`) o **1–16 días** de pronóstico diario (máx./mín. y estado).
3. La app obtiene **latitud y longitud** con la Geocoding API y luego el **forecast** en esas coordenadas (una petición batch si hay varias ciudades).
4. **Clima actual:** ubicación, temperatura, descripción WMO en español, **humedad**, **viento (km/h)** y **precipitación reciente (mm)** cuando la API los envía.
5. **Pronóstico diario:** tabla por ciudad con fechas, máx., mín. y estado.
6. Respuestas recientes se guardan unos minutos en **`localStorage`** (`assets/js/cache.js`) para no repetir llamadas.
7. Los errores se muestran con mensajes claros (`err.code` en `api.js`).

## Requisitos

- Navegador moderno con JavaScript habilitado.
- Conexión a Internet (las peticiones van a los servidores de Open-Meteo).
- *(Opcional)* Python 3.10+ si quieres ejecutar las pruebas de integración en `tests/`.

## Instalación

No hay gestor de paquetes ni paso de compilación.

1. Clona o descarga el proyecto.
2. Localiza la **carpeta raíz del proyecto**: es la que contiene el archivo `index.html` al mismo nivel que las carpetas `assets/` y `tests/`. En este repo suele llamarse `Weather App` (o como la hayas renombrado al descargarla).
3. Sirve los archivos con un **servidor local** (recomendado) **o** prueba abriendo `index.html` con doble clic en el explorador de archivos.

Si abres solo el HTML, algunos navegadores bloquean las peticiones `fetch` por seguridad (origen `file://`). Si la búsqueda falla sin mensaje claro o ves errores de red en la consola del navegador, usa el servidor del paso siguiente.

### Abrir con un servidor local (recomendado)

**Importante:** la terminal debe estar “parada” en la **carpeta raíz del proyecto** (la misma donde está `index.html`). El comando sirve los archivos de *esa* carpeta; si lo ejecutas desde otra ruta, el navegador no encontrará tu app o verás otra cosa.

**Cómo comprobarlo:** al listar el contenido de la carpeta actual deberías ver `index.html`. Por ejemplo:

- PowerShell o CMD (Windows): `dir` — debe aparecer `index.html`.
- macOS o Linux: `ls` — debe aparecer `index.html`.

**Ir a esa carpeta:** en el explorador de archivos, entra a la carpeta del proyecto; en la terminal escribe `cd ` (con un espacio al final) y **arrastra la carpeta** a la ventana de la terminal y pulsa Enter (así se pega la ruta completa sin errores). También puedes escribir la ruta a mano, por ejemplo:

```bash
# Windows (PowerShell o CMD) — cambia la ruta por la de tu máquina
cd "C:\Users\TuUsuario\Descargas\Weather App"

# macOS / Linux
cd ~/ruta/al/Weather\ App
```

Luego arranca el servidor:

```bash
python -m http.server 8080
```

En Windows, si `python` no se reconoce, prueba: `py -m http.server 8080`.

Abre en el navegador: `http://localhost:8080` (deberías ver la página de clima). Deja la terminal abierta mientras pruebas; para detener el servidor: `Ctrl+C`.

### Pruebas en Python (opcional)

Son **pruebas de integración**: llaman a las **APIs reales** de Open-Meteo (igual que la app en el navegador), no simulan red. Sirven para comprobar desde la línea de comandos que el flujo *geocoding → forecast* y reglas como filtrar por país siguen alineados con `assets/js/api.js`. El código que replica ese flujo en Python está en `tests/openmeteo_mirror.py`; los casos concretos en `tests/test_weather_app.py` (ciudad vacía, ciudad inventada, Santiago con país, San Bernardo en Chile, país incompatible, código ISO `CL` para Valparaíso).

**Requisitos:** Python 3 instalado, **Internet**, y de nuevo la terminal en la **carpeta raíz del proyecto** (donde está `index.html`), para que Python encuentre el paquete `tests`.

```bash
python -m unittest tests.test_weather_app -v
```

Si `python` falla en Windows, prueba `py -m unittest tests.test_weather_app -v`. Si un test cae por timeout o red, revisa la conexión y vuelve a ejecutar; no son pruebas offline.

## Guía de uso

1. Abre la aplicación en el navegador (idealmente vía **servidor local**, ver *Instalación*).
2. Opcional: **Modo claro / oscuro** (preferencia guardada en `localStorage`).
3. Escribe al menos una **ciudad** por fila; usa **Añadir ciudad** para consultar varias a la vez.
4. Opcionalmente completa **País** (nombre o código `CL`, `ES`, etc.) por fila.
5. Elige **Días de pronóstico:** `0` = solo ahora; `1–16` = tabla de pronóstico diario.
6. Pulsa **Buscar**. El botón queda desactivado hasta que termine la petición (éxito o error).

## Qué esperar en pantalla: éxito y errores

### Cuando todo sale bien

- Desaparece el mensaje de error anterior.
- **Solo ahora (0 días):** una tarjeta por ciudad con **ubicación**, **temperatura (°C)**, **descripción** en español y, si vienen de la API, **humedad**, **viento** y **precipitación reciente**.
- **Pronóstico (1–16 días):** tarjeta por ciudad con **tabla** (fecha, máx., mín., estado).
- Si **no** indicaste país en una fila, se usa el **primer resultado** del geocodificador para ese nombre (riesgo de homónimos en otro país). Repite la búsqueda con **país** o nombre más específico si hace falta.

### Cómo se manejan los errores

La lógica de red y validación está en `assets/js/api.js`. Cuando algo falla, esa función lanza un `Error` con una propiedad **`err.code`** (texto corto para programadores) y un **`err.message`** pensado para mostrar al usuario. `assets/js/main.js` captura el fallo, oculta el bloque de resultado y muestra **`err.message`** dentro del recuadro rojo (`alert` de Bootstrap).

Si llegara un error sin `code`, la interfaz intenta mostrar igualmente `message` o un texto genérico (*“Ocurrió un error inesperado.”*).

### Códigos `err.code` y situaciones típicas

| `err.code` | Cuándo ocurre | Qué suele ver el usuario (resumen) |
|------------|----------------|-------------------------------------|
| `CIUDAD_VACIA` | Se llama a la API con ciudad vacía o solo espacios. En el formulario, el campo ciudad lleva `required`, así que en uso normal casi no aparece; sí aplica si integras `WeatherAPI.getWeather` desde consola u otro código. | *Escribe el nombre de una ciudad.* |
| `CIUDAD_NO_ENCONTRADA` | El geocoder no devuelve resultados para el nombre, **o** escribiste país y **ningún** resultado encaja con ese país (nombre o ISO-2). También pasa con lugares muy pequeños o mal catalogados en Open-Meteo. | *No encontramos "…". Prueba con otro nombre o más específico.* **o** *No encontramos "…" en el país indicado. Revisa la ortografía o prueba solo con la ciudad.* |
| `RED` | Sin conexión, timeout, bloqueo de red, CORS/`file://` (mejor usar servidor local), firewall, etc., al llamar geocoding o forecast. | *Problema de red: no se pudo contactar el servicio…* **o** *Problema de red al obtener el clima…* |
| `API` | Respuesta HTTP no exitosa (4xx/5xx) o cuerpo que no es JSON válido en geocoding o clima. | Mensaje con *API de ubicaciones* / *API del clima* y código de estado, o *datos que no se pudieron leer* / *respuesta del clima no es válida*. |
| `DATOS_INCOMPLETOS` | Forecast sin datos usables: falta `current.temperature_2m` o faltan arrays coherentes en `daily` (pronóstico diario). | *No llegó la temperatura actual desde el servidor.*, *No llegó el pronóstico diario completo desde el servidor.*, *Los datos del pronóstico diario están incompletos.*, etc. |

### Escenarios que suelen confundir

- **Solo espacios en ciudad:** el valor se recorta y queda vacío; en ese caso la app **no** lanza búsqueda ni muestra el recuadro rojo (comportamiento actual). Escribe al menos un nombre real; si quieres un mensaje explícito ahí, sería una pequeña mejora en `main.js`.
- **Misma ciudad en varios países:** sin país, puedes obtener Springfield de EE. UU. en lugar de la que pensabas. Solución: indicar **país** o código **CL**, **ES**, etc.
- **País mal escrito o incompatible con la ciudad:** obtienes `CIUDAD_NO_ENCONTRADA` con el mensaje de *“en el país indicado”*. Prueba corregir el país o dejar el campo país vacío y refinar el nombre.
- **Lugar que el geocoder no tiene bien (ej. algunas comunas):** no es un fallo de tu JavaScript; el servicio simplemente no devuelve ese punto. Prueba otra localidad cercana que sí aparezca, o en un proyecto más avanzado usar **latitud/longitud** u otro geocodificador.
- **Página abierta como `file://`:** a veces las peticiones fallan y verás un error de tipo **red**; usar `python -m http.server` suele resolverlo (ver instalación).

## Ejemplo de resultados

Tras una búsqueda exitosa **clima actual**, la interfaz puede mostrar algo equivalente a:

| Campo en pantalla | Ejemplo |
|-------------------|---------|
| Ubicación | `Santiago, Chile` |
| Temperatura | `18 °C` *(según API y momento)* |
| Descripción | `Parcialmente nublado` *(código WMO)* |
| Humedad / Viento / Precip. | Valores numéricos o `—` si la API no envía dato válido |

Objeto devuelto por `WeatherAPI.getWeather` (campos principales):

```json
{
  "ciudad": "Santiago",
  "pais": "Chile",
  "temperaturaCelsius": 18.4,
  "descripcionClima": "Parcialmente nublado",
  "humedadRelativaPct": 65,
  "velocidadVientoKmh": 12.3,
  "precipitacionMm": 0
}
```

`humedadRelativaPct`, `velocidadVientoKmh` y `precipitacionMm` pueden ser **`null`** si la respuesta no trae un número usable.

### API pública en `assets/js/api.js` (`window.WeatherAPI`)

| Método | Uso breve |
|--------|-----------|
| `getWeather(ciudad, pais?)` | Una ciudad → clima actual (`Promise<WeatherResult>`). |
| `getWeatherBatch([{ ciudad, pais? }, …])` | Varias ciudades; un solo GET de forecast con todas las coordenadas. |
| `getDailyForecast(ciudad, pais?, numDias)` | Una ciudad → pronóstico diario (1–16 días acotados en código). |
| `getDailyForecastBatch(consultas, numDias)` | Varias ciudades con el mismo horizonte de días. |

La interfaz usa además **`WeatherCache`** (`assets/js/cache.js`) con TTL para deduplicar consultas recientes antes de llamar a la red.

Los códigos `err.code` se detallan en **Qué esperar en pantalla: éxito y errores**.

## Estructura del proyecto

```
Weather App/
├── index.html
├── assets/
│   ├── css/style.css
│   └── js/
│       ├── api.js      # WeatherAPI: Open-Meteo (geocoding + forecast)
│       ├── cache.js    # Caché localStorage con TTL
│       └── main.js     # Formulario, tema y UI (DOM)
├── tests/              # Pruebas Python opcionales
│   ├── openmeteo_mirror.py
│   └── test_weather_app.py
└── README.md
```

## Lista de funcionalidades

- **Varias ciudades** en un solo envío (filas dinámicas + batch en API cuando aplica).
- **Clima actual** y **pronóstico diario** (selector 0–16 días).
- **Geocodificación** Open-Meteo con filtro por país / ISO-2.
- **Métricas actuales:** humedad, viento (km/h), precipitación reciente (mm), además de temperatura y estado WMO en español.
- **Caché** en `localStorage` con caducidad (`WeatherCache`).
- **Tema claro/oscuro** persistente.
- **Manejo de errores** (`err.code` / `err.message`).
- Interfaz **Bootstrap 5** + estilos propios (`assets/css/style.css`).
- Sin API key para el uso público documentado de Open-Meteo.
- **Pruebas de integración** en Python (`tests/`, APIs reales, opcional).

## Mejoras futuras

- **Historial** o **favoritos** de ciudades (más allá del TTL de caché).
- **Exportar** última respuesta como `.json` desde el cliente o backend.
- Entrada por **latitud/longitud** o segundo geocodificador para zonas mal cubiertas.
- **Pronóstico por horas** (mismos endpoints Open-Meteo, otro modelo de UI).
- Cabeceras de seguridad (p. ej. **CSP**) al desplegar en un dominio.
- Más **accesibilidad** (ARIA, foco) y pruebas **end-to-end** (Playwright, etc.).

## Licencia y datos

### Open-Meteo

Los datos meteorológicos y de ubicación provienen de **Open-Meteo** y sus fuentes (consulta la [documentación y atribución](https://open-meteo.com/) del servicio). Este proyecto es material educativo; revisa las condiciones de uso de Open-Meteo si publicas la app en producción.

### Bootstrap (evitar dudas de permisos)

La interfaz carga **Bootstrap 5** desde CDN (ver `index.html`). Bootstrap se publica bajo la **licencia MIT**, la misma que usa el proyecto oficial en [GitHub](https://github.com/twbs/bootstrap/blob/main/LICENSE).

- **Uso personal y comercial:** permitidos.
- **Qué implica la MIT en la práctica:** puedes usar la app en clase, en un portafolio o en un producto con fines de lucro; no hay “conflicto de permisos” típico con Bootstrap por el solo hecho de enlazar el CSS/JS desde el CDN.
- **Si redistribuyes el código fuente de Bootstrap** (por ejemplo copias sus archivos `.js` / `.scss` a tu repo en lugar de usar solo el CDN), conserva el **aviso de copyright y el texto de la licencia MIT** que vienen con Bootstrap.

El código **propio** de este repositorio (`assets/`, `index.html`, etc.) no está bajo una licencia explícita en el archivo salvo que añadas una; la MIT de Bootstrap **solo aplica al framework**, no sustituye una licencia que quieras poner a tu trabajo.
