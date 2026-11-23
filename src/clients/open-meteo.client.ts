import { env } from '../config/env.js';
import { BadGatewayError } from '../errors/app-error.js';

export interface CurrentWeatherData {
  temperatureC: number;
  apparentTemperatureC: number;
  relativeHumidityPercent: number;
  precipitationMm: number;
  windSpeedKmh: number;
  weatherCode: number;
  weatherDescription: string;
}

interface OpenMeteoForecastResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
}

// Map WMO weather interpretation codes to human-readable descriptions
function describeWmoWeatherCode(code: number): string {
  const descriptions: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    71: 'Slight snow fall',
    73: 'Moderate snow fall',
    75: 'Heavy snow fall',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with slight hail',
    99: 'Thunderstorm with heavy hail',
  };

  return descriptions[code] ?? 'Unknown weather condition';
}

// Fetch current weather conditions from Open-Meteo API
export async function fetchCurrentWeatherFromOpenMeteo(
  lat: number,
  lon: number,
): Promise<CurrentWeatherData> {
  const url = new URL(`${env.OPEN_METEO_BASE_URL}/forecast`);
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (error) {
    throw new BadGatewayError('Failed to reach Open-Meteo weather service', {
      reason: error instanceof Error ? error.message : 'Unknown network error',
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new BadGatewayError(`Open-Meteo returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as OpenMeteoForecastResponse;
  const current = payload.current;

  if (
    !current ||
    typeof current.temperature_2m !== 'number' ||
    typeof current.apparent_temperature !== 'number' ||
    typeof current.relative_humidity_2m !== 'number' ||
    typeof current.precipitation !== 'number' ||
    typeof current.wind_speed_10m !== 'number' ||
    typeof current.weather_code !== 'number'
  ) {
    throw new BadGatewayError('Open-Meteo returned an unexpected payload structure');
  }

  return {
    temperatureC: current.temperature_2m,
    apparentTemperatureC: current.apparent_temperature,
    relativeHumidityPercent: current.relative_humidity_2m,
    precipitationMm: current.precipitation,
    windSpeedKmh: current.wind_speed_10m,
    weatherCode: current.weather_code,
    weatherDescription: describeWmoWeatherCode(current.weather_code),
  };
}
