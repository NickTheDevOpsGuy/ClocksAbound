/**
 * Place -> IANA timezone lookup.
 * - With VITE_MAPBOX_TOKEN: Mapbox geocoding, then tz-lookup on the coordinates
 *   (Mapbox does not return timezone IDs itself).
 * - Without a token: Open-Meteo geocoding (keyless), which returns the timezone.
 */
export type PlaceHit = { name: string; zone: string };

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

type MapboxFeature = {
  geometry: { coordinates: [number, number] };
  properties: { name: string; full_address?: string; place_formatted?: string };
};
type OpenMeteoResult = {
  name: string;
  admin1?: string;
  country?: string;
  timezone?: string;
};

export async function searchPlaces(
  query: string,
  signal?: AbortSignal
): Promise<PlaceHit[]> {
  const q = query.trim();
  if (q.length < 3) return [];

  if (MAPBOX_TOKEN) {
    const url =
      'https://api.mapbox.com/search/geocode/v6/forward' +
      `?q=${encodeURIComponent(q)}&types=place,locality,region,country&limit=5` +
      `&access_token=${encodeURIComponent(MAPBOX_TOKEN)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: MapboxFeature[] };
    const { default: tzlookup } = await import('tz-lookup');
    return (data.features ?? []).flatMap((f) => {
      const [lon, lat] = f.geometry.coordinates;
      try {
        const name =
          f.properties.full_address ??
          [f.properties.name, f.properties.place_formatted]
            .filter(Boolean)
            .join(', ');
        return [{ name, zone: tzlookup(lat, lon) }];
      } catch {
        return [];
      }
    });
  }

  const url =
    'https://geocoding-api.open-meteo.com/v1/search' +
    `?name=${encodeURIComponent(q)}&count=5&language=en&format=json`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: OpenMeteoResult[] };
  return (data.results ?? []).flatMap((r) =>
    r.timezone
      ? [
          {
            name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
            zone: r.timezone,
          },
        ]
      : []
  );
}
