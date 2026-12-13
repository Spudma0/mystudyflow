import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';

/**
 * Current conditions where the device is.
 *
 * Open-Meteo is used because it needs no API key and no account — there is no
 * secret to ship in the bundle or rotate later. Coordinates are rounded to two
 * decimal places (about a kilometre) before they leave the device: that is far
 * more precision than a weather lookup needs, and it keeps the request from
 * carrying the user's exact position.
 */

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
/** Weather moves slowly; the widget does not need to ask often. */
const REFRESH_MS = 15 * 60 * 1000;

export interface Weather {
  /** WMO weather interpretation code — see `weatherIcon`. */
  code: number;
  isDay: boolean;
  /** Degrees celsius, rounded. */
  temperature: number;
}

async function fetchWeather(signal: AbortSignal): Promise<Weather | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return null;

  // The last known fix avoids waking the GPS for something this coarse; a
  // fresh one is only requested when the device has nothing cached.
  const position =
    (await Location.getLastKnownPositionAsync({ maxAge: REFRESH_MS })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
  if (!position) return null;

  const latitude = position.coords.latitude.toFixed(2);
  const longitude = position.coords.longitude.toFixed(2);
  const url = `${ENDPOINT}?latitude=${latitude}&longitude=${longitude}&current=weather_code,is_day,temperature_2m`;

  const response = await fetch(url, { signal });
  if (!response.ok) return null;
  const body = await response.json();
  const current = body?.current;
  if (!current || typeof current.weather_code !== 'number') return null;

  return {
    code: current.weather_code,
    isDay: current.is_day === 1,
    temperature: Math.round(current.temperature_2m),
  };
}

/**
 * Keeps the current conditions up to date, refreshing on a timer and whenever
 * the app comes back to the foreground — a phone asleep overnight runs no
 * timers, so returning to it is when the reading is most likely to be stale.
 *
 * Returns null while loading, and stays null if location is refused or the
 * request fails. Callers are expected to fall back to something that needs no
 * network.
 */
export function useWeather(): Weather | null {
  const [weather, setWeather] = useState<Weather | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;

    fetchWeather(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted && next) setWeather(next);
      })
      // Offline, permission refused, service down — the widget has a fallback.
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });

    return () => {
      clearInterval(timer);
      subscription.remove();
      inFlight.current?.abort();
    };
  }, [refresh]);

  return weather;
}

/** How a condition is shown: a weather emoji and a short word for it. */
export interface WeatherLook {
  emoji: string;
  /** Lower case, kept short enough to sit on one line in a narrow tile. */
  label: string;
}

/**
 * The emoji and wording for a WMO weather code.
 *
 * The codes are grouped rather than mapped one to one — there is no emoji that
 * distinguishes drizzle from light rain, and at this size the distinction
 * would not read anyway. Only emoji from Unicode 8 and earlier are used, so
 * every one of them has a real glyph on both platforms rather than falling
 * back to a blank box.
 */
export function weatherLook(code: number, isDay: boolean): WeatherLook {
  if (code === 0) return { emoji: isDay ? '\u2600\uFE0F' : '\uD83C\uDF19', label: 'clear' };
  if (code === 1) return { emoji: isDay ? '\uD83C\uDF24\uFE0F' : '\uD83C\uDF19', label: 'mostly clear' };
  if (code === 2) return { emoji: isDay ? '\u26C5' : '\u2601\uFE0F', label: 'partly cloudy' };
  if (code === 3) return { emoji: '\u2601\uFE0F', label: 'overcast' };
  if (code === 45 || code === 48) return { emoji: '\uD83C\uDF2B\uFE0F', label: 'fog' };
  if (code >= 95) return { emoji: '\u26C8\uFE0F', label: 'storm' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return { emoji: '\uD83C\uDF28\uFE0F', label: 'snow' };
  if (code >= 80 && code <= 82) return { emoji: '\uD83C\uDF26\uFE0F', label: 'showers' };
  if (code >= 51 && code <= 57) return { emoji: '\uD83C\uDF26\uFE0F', label: 'drizzle' };
  return { emoji: '\uD83C\uDF27\uFE0F', label: 'rain' };
}

/**
 * What the sky is doing by the clock alone.
 *
 * Used until a real reading arrives, and for good if location is refused or
 * there is no network — the widget should never sit there with a blank space
 * where the emoji goes. No label, because the hour is not evidence of weather.
 */
export function skyEmoji(hour: number): string {
  if (hour >= 7 && hour < 17) return '\u2600\uFE0F';
  if (hour >= 5 && hour < 20) return '\u26C5';
  return '\uD83C\uDF19';
}
