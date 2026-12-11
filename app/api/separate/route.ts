export const runtime = 'nodejs';
export const maxDuration = 300;

// Forwards the audio clip to the Demucs service in /separator and returns vocals.wav
export async function POST(req: Request) {
  const url = process.env.SEPARATOR_URL || 'http://127.0.0.1:8000/separate';
  try {
    const form = await req.formData();
    if (!(form.get('file') instanceof File)) return new Response('An audio file is required', { status: 400 });
    const engine = form.get('engine') === 'spleeter' ? 'spleeter' : 'demucs';
    const upstream = await fetch(url, { method: 'POST', body: form });
    if (!upstream.ok) {
      const detail = await upstream.text();
      if (/<html|<title>502|Bad Gateway/i.test(detail)) {
        return new Response(
          engine === 'spleeter'
            ? 'Spleeter timed out on the free backend. Try a shorter clip or use Demucs.'
            : 'The vocal separation backend is temporarily unavailable. Please try again.',
          { status: 502 },
        );
      }
      return new Response(`Separation failed: ${detail.slice(0, 2000)}`, { status: 502 });
    }
    return new Response(upstream.body, { headers: { 'content-type': 'audio/wav' } });
  } catch {
    return new Response('The local vocal separation service is not running', { status: 503 });
  }
}
