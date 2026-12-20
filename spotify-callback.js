// Spotify regresa aquí después de conectar; muestra el token para guardarlo en Vercel.
export default async function handler(req, res) {
  const { code, state, error } = req.query;
  const cookie = (req.headers.cookie || '').match(/sp_state=([^;]+)/);
  if (error) return res.status(400).send('Spotify respondió: ' + error);
  if (!code || !cookie || cookie[1] !== state) return res.status(400).send('Algo no coincidió. Vuelve a abrir /api/spotify-login.');
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString('base64')
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: 'https://' + req.headers.host + '/api/spotify-callback' })
  });
  const d = await r.json();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!d.refresh_token) return res.status(400).send('No se pudo conectar: ' + (d.error_description || d.error || r.status));
  res.send(`<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;background:#ece6cf;color:#22281a;padding:32px;max-width:640px;margin:auto">
<h2>Spotify conectado</h2>
<p>Copia este código y pégalo en Vercel como <b>SPOTIFY_REFRESH_TOKEN</b>. No lo compartas con nadie, ni en el chat.</p>
<textarea readonly style="width:100%;height:120px;font-family:monospace" onclick="this.select()">${d.refresh_token}</textarea>
<button onclick="navigator.clipboard.writeText(document.querySelector('textarea').value);this.textContent='Copiado'">Copiar</button></body>`);
}
