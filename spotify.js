// Tu página le pide a esto tus datos de Spotify. Se guarda 1 hora en caché.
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
    const [canciones, artistas, artistasLargo, recientes] = await Promise.all([
      get('/me/top/tracks?limit=20&time_range=short_term'),
      get('/me/top/artists?limit=20&time_range=short_term'),
      get('/me/top/artists?limit=20&time_range=long_term'),
      get('/me/player/recently-played?limit=50')
    ]);
    const cancion = (x) => x && ({ nombre: x.name, artistas: (x.artists || []).map(a => a.name), album: x.album && x.album.name,
      portada: x.album && x.album.images && x.album.images[0] && x.album.images[0].url, url: x.external_urls && x.external_urls.spotify, ms: x.duration_ms });
    const artista = (a) => ({ nombre: a.name, generos: a.genres || [], foto: a.images && a.images[0] && a.images[0].url, url: a.external_urls && a.external_urls.spotify });
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.json({
      actualizado: new Date().toISOString(),
      topCanciones: (canciones.items || []).map(cancion),
      topArtistas: (artistas.items || []).map(artista),
      topArtistasSiempre: (artistasLargo.items || []).map(artista),
      recientes: (recientes.items || []).map(i => ({ ...cancion(i.track), cuando: i.played_at })),
      errores: [canciones, artistas, artistasLargo, recientes].filter(x => x.error).map(x => x.error)
    });
  } catch (e) {
    res.status(500).json({ error: 'Falló la conexión con Spotify' });
  }
}
