// Abre la pantalla de Spotify para conectar tu cuenta (solo se usa una vez).
export default function handler(req, res) {
  const id = process.env.SPOTIFY_CLIENT_ID;
  if (!id) return res.status(500).send('Falta SPOTIFY_CLIENT_ID en Vercel.');
  const state = Math.random().toString(36).slice(2);
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: id,
    scope: 'user-top-read user-read-recently-played',
    redirect_uri: 'https://' + req.headers.host + '/api/spotify-callback',
    state
  });
  res.setHeader('Set-Cookie', 'sp_state=' + state + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600');
  res.writeHead(302, { Location: 'https://accounts.spotify.com/authorize?' + params });
  res.end();
}
