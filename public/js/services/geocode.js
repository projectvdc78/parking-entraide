// Recherche d'adresses (destination). Plusieurs services, utilisés dans l'ordre.
const PROVIDERS = {
  // Géoplateforme de l'IGN (remplaçante de api-adresse.data.gouv.fr), France uniquement
  async geopf(q, near) {
    const u = new URL('https://data.geopf.fr/geocodage/search');
    u.searchParams.set('q', q);
    u.searchParams.set('limit', '6');
    if (near) {
      u.searchParams.set('lat', near.lat.toFixed(5));
      u.searchParams.set('lon', near.lng.toFixed(5));
    }
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('geopf');
    const j = await r.json();
    return (j.features || []).map((f) => ({
      label: f.properties.label,
      sub: f.properties.context || '',
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
    }));
  },
  async nominatim(q) {
    const u = new URL('https://nominatim.openstreetmap.org/search');
    u.searchParams.set('q', q);
    u.searchParams.set('format', 'jsonv2');
    u.searchParams.set('limit', '6');
    u.searchParams.set('accept-language', 'fr');
    const r = await fetch(u, { cache: 'no-store' });
    if (!r.ok) throw new Error('nominatim');
    const j = await r.json();
    return j.map((x) => ({ label: x.display_name.split(',').slice(0, 2).join(','), sub: x.display_name, lat: Number(x.lat), lng: Number(x.lon) }));
  },
};

export async function searchAddress(q, { near, providers = ['geopf', 'nominatim'] } = {}) {
  const query = String(q || '').trim();
  if (query.length < 3) return [];
  for (const name of providers) {
    try {
      const out = await PROVIDERS[name]?.(query, near);
      if (out && out.length) return out;
    } catch {
      /* service suivant */
    }
  }
  return [];
}
