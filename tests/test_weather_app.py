"""
Pruebas de integración contra las APIs reales de Open-Meteo.
Requieren conexión a Internet.

Desde la carpeta del proyecto "Weather App" ejecuta:

    python -m unittest tests.test_weather_app -v
"""

from __future__ import annotations

import unittest

from tests.openmeteo_mirror import WeatherAPIError, get_weather, get_weather_batch


class TestGetWeather(unittest.TestCase):
    """Casos alineados con assets/js/api.js (mismas URLs y reglas)."""

    def test_ciudad_vacia(self) -> None:
        with self.assertRaises(WeatherAPIError) as ctx:
            get_weather("   ")
        self.assertEqual(ctx.exception.code, "CIUDAD_VACIA")

    def test_ciudad_inventada(self) -> None:
        with self.assertRaises(WeatherAPIError) as ctx:
            get_weather("Xyzabc123NoExiste999")
        self.assertEqual(ctx.exception.code, "CIUDAD_NO_ENCONTRADA")

    def test_santiago_chile_estructura(self) -> None:
        data = get_weather("Santiago", "Chile")
        self.assertIn("ciudad", data)
        self.assertIn("pais", data)
        self.assertIn("temperaturaCelsius", data)
        self.assertIn("descripcionClima", data)
        self.assertIn("humedadRelativaPct", data)
        self.assertIn("velocidadVientoKmh", data)
        self.assertIn("precipitacionMm", data)
        self.assertIsInstance(data["temperaturaCelsius"], float)
        self.assertIsInstance(data["descripcionClima"], str)
        self.assertGreater(len(data["descripcionClima"]), 0)
        for key in ("humedadRelativaPct", "velocidadVientoKmh", "precipitacionMm"):
            v = data[key]
            self.assertTrue(v is None or isinstance(v, float), msg=f"{key}={v!r}")

    def test_san_bernardo_filtra_pais(self) -> None:
        data = get_weather("San Bernardo", "Chile")
        self.assertIn("Chile", data["pais"])
        self.assertEqual(data["ciudad"], "San Bernardo")

    def test_pais_incompatible(self) -> None:
        with self.assertRaises(WeatherAPIError) as ctx:
            get_weather("San Bernardo", "Francia")
        self.assertEqual(ctx.exception.code, "CIUDAD_NO_ENCONTRADA")

    def test_codigo_iso_pais(self) -> None:
        data = get_weather("Valparaíso", "CL")
        self.assertIn("Chile", data["pais"])

    def test_varias_ciudades_un_solo_forecast(self) -> None:
        lista = get_weather_batch(
            [
                {"ciudad": "Valparaíso", "pais": "CL"},
                {"ciudad": "Concepción", "pais": "CL"},
            ]
        )
        self.assertEqual(len(lista), 2)
        for item in lista:
            self.assertIn("temperaturaCelsius", item)
            self.assertIn("descripcionClima", item)
            self.assertIn("humedadRelativaPct", item)
            self.assertIn("velocidadVientoKmh", item)
            self.assertIn("precipitacionMm", item)
            self.assertIn("Chile", item["pais"])


if __name__ == "__main__":
    unittest.main()
