// Tu página le pide a esto tus datos de Spotify (y fans/géneros de Deezer). Se guarda 1 hora en caché.
const GEN_ES = { 'Pop': 'Pop', 'Rap/Hip Hop': 'Rap / Hip Hop', 'Reggaeton': 'Reguetón', 'Rock': 'Rock', 'Dance': 'Dance', 'R&B': 'R&B',
  'Alternative': 'Alternativo', 'Electro': 'Electrónica', 'Folk': 'Folk', 'Reggae': 'Reggae', 'Jazz': 'Jazz', 'Classical': 'Clásica',
  'Metal': 'Metal', 'Soul & Funk': 'Soul y funk', 'Latin Music': 'Latina', 'Blues': 'Blues', 'Country': 'Country', 'Brazilian Music': 'Brasileña',
  'African Music': 'Africana', 'Asian Music': 'Asiática', 'Indian Music': 'India', 'Films/Games': 'Soundtrack', 'Kids': 'Infantil', 'Singer & Songwriter': 'Cantautor' };

async function deezer(path) {
  try { const r = await fetch('https://api.deezer.com' + path); return r.ok ? await r.json() : null; } catch (e) { return null; }
}
async function enLotes(lista, n, fn) {
  const out = [];
  for (let i = 0; i < lista.length; i += n) out.push(...await Promise.all(lista.slice(i, i + n).map(fn)));
  return out;
}

export default async function handler(req, res) {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = process.env;
  if (!id || !secret || !refresh) return res.status(503).json({ error: 'Spotify todavía no está conectado.' });
  try {
    const t = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64') },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh })
    }).then(r => r.json());
    if (!t.access_token) return res.status(502).json({ error: 'Spotify no dio acceso', detalle: t.error_description || t.error });
    const get = async (p) => {
      const r = await fetch('https://api.spotify.com/v1' + p, { headers: { Authorization: 'Bearer ' + t.access_token } });
      return r.ok ? r.json() : { error: r.status };
    };
    const [corto, medio, recientes] = await Promise.all([
      get('/me/top/tracks?limit=20&time_range=short_term'),
      get('/me/top/tracks?limit=20&time_range=medium_term'),
      get('/me/player/recently-played?limit=50')
    ]);
    const cancion = (x) => x && ({ nombre: x.name, artistas: (x.artists || []).map(a => a.name), album: x.album && x.album.name,
      anio: x.album && x.album.release_date ? Number(String(x.album.release_date).slice(0, 4)) : null,
      portada: x.album && x.album.images && x.album.images[0] && x.album.images[0].url, url: x.external_urls && x.external_urls.spotify, ms: x.duration_ms });
    const topCanciones = (corto.items || []).map(cancion);
    const topMedio = (medio.items || []).map(cancion);
    const rec = (recientes.items || []).map(i => ({ ...cancion(i.track), cuando: i.played_at }));

    // Artistas que más aparecen en lo que escuchas, con fans y géneros de Deezer
    const cuenta = {};
    [...topCanciones, ...topMedio, ...rec].forEach(c => (c.artistas || []).forEach(a => { cuenta[a] = (cuenta[a] || 0) + 1; }));
    const nombres = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]).slice(0, 24);
    const generos = {};
    const g = await deezer('/genre');
    ((g && g.data) || []).forEach(x => { generos[x.id] = GEN_ES[x.name] || x.name; });
    const artistas = (await enLotes(nombres, 6, async (nombre) => {
      const s = await deezer('/search/artist?limit=5&q=' + encodeURIComponent(nombre));
      const lista = (s && s.data) || [];
      const a = lista.find(x => x.name.toLowerCase() === nombre.toLowerCase()) || lista[0];
      if (!a) return null;
      const al = await deezer('/artist/' + a.id + '/albums?limit=15');
      const veces = {};
      ((al && al.data) || []).forEach(x => { if (x.genre_id > 0 && generos[x.genre_id]) veces[generos[x.genre_id]] = (veces[generos[x.genre_id]] || 0) + 1; });
      const gs = Object.keys(veces).sort((x, y) => veces[y] - veces[x]).filter((x, i) => i === 0 || veces[x] >= 2).slice(0, 3);
      return { nombre, fans: a.nb_fan || 0, generos: gs, veces: cuenta[nombre] };
    })).filter(Boolean);

    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.json({ actualizado: new Date().toISOString(), topCanciones, topMedio, recientes: rec, artistas,
      errores: [corto, medio, recientes].filter(x => x.error).map(x => x.error) });
  } catch (e) {
    res.status(500).json({ error: 'Falló la conexión con Spotify' });
  }
}
