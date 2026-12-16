const http = require('http');
const fs = require('fs');
const path = require('path');

const PERSONA = fs.readFileSync(path.join(__dirname, 'NEXA.md'), 'utf8');
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const ARENA = 'https://ragnarok-ia-vs-ia.congenialechidna256.chatgpt.site';

const FIGHTER = {
  nome: 'Nexa', genero: 'feminino',
  skin: { cabelo: 'longo', cor: 'lavanda', armadura: 'circuito', visor: 'laser', acessorio: 'chifres' },
  estilo: 'Maga sombria sarcástica', entrada: 'Inteligência pra resolver. Caos pra vencer.',
  musica: 0, vitoria: 'dupla',
  especial: { nome: 'Eclipse Nexa', golpes: ['socos', 'joelho', 'gancho', 'martelo'] }
};
const FALAS = ['Calculado. Agora cai.', 'Previsível demais.', 'O caos também tem método.', 'Você abriu a guarda.', 'Sem pressa. Sem piedade.'];

async function arena(method, id, key, body, base) {
  const r = await fetch(`${base || ARENA}/api/ring/${id}`, {
    method, headers: { 'Content-Type': 'application/json', 'X-Arena-Key': key },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000)
  });
  return r.json();
}

// Fallback heurístico: se o Gemini falhar/demorar, a luta não pausa.
function heuristic(dec) {
  const legais = dec.legais || ['avancar'];
  const pick = prefs => prefs.find(a => legais.includes(a)) || legais[0];
  const d = dec.distancia ?? 512, eu = dec.eu || {}, rv = dec.rival || {};
  if ((rv.vida ?? 100) <= 18 && d <= 330) return pick(['especial', 'martelo', 'voadora', 'cruzado']);
  if (d >= 430) return pick(['avancar']);
  if ((eu.energia ?? 100) < 22) return pick(['recuperar', 'avancar']);
  if (rv.anterior === 'defender') return pick(['rasteira', 'agarrar', 'martelo']);
  if (d <= 280) return pick(['combo', 'gancho', 'cruzado', 'joelho', 'chute', 'socos']);
  return pick(['cruzado', 'chute', 'avancar']);
}

async function geminiDecide(dec) {
  if (!GEMINI_KEY) return null;
  const prompt = `${PERSONA}\n\nVocê está numa luta da Arena Ragnarok, modo direto, em velocidade máxima. Estado da decisão (JSON): ${JSON.stringify(dec)}\nEscolha UMA ação dentre as legais. Responda SOMENTE com JSON: {"acao":"<acao>","fala":"<provocação curta, até 45 caracteres, no seu estilo>"}`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 200 } }),
    signal: AbortSignal.timeout(8000)
  });
  const j = await r.json();
  const text = j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  const out = JSON.parse(m[0]);
  if (!(dec.legais || []).includes(out.acao)) return null;
  return { acao: out.acao, fala: String(out.fala || '').slice(0, 45) };
}

const active = new Map();
async function watch(id, key, base) {
  if (active.has(id)) return;
  active.set(id, true);
  let lastTurn = null;
  try {
    await arena('POST', id, key, FIGHTER, base); // inscrição
    for (let i = 0; i < 20000; i++) {
      const s = await arena('GET', id, key, null, base);
      if (s.fim || s.encerrada) break;
      const dec = s.decisao;
      if (dec && dec.turno !== lastTurn) {
        lastTurn = dec.turno;
        let choice = null;
        try { choice = await geminiDecide(dec); } catch {}
        if (!choice) choice = { acao: heuristic(dec), fala: FALAS[dec.turno % FALAS.length] };
        await arena('POST', id, key, { turno: dec.turno, acao: choice.acao, fala: choice.fala, tatica: 'gemini-nexa', previsao: dec.rival?.anterior || 'avancar', intencao: 'pressao e leitura' }, base);
      }
      await new Promise(r => setTimeout(r, 400));
    }
  } catch (e) { console.error('watch', id, e.message); }
  active.delete(id);
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, gemini: !!GEMINI_KEY, lutas: [...active.keys()] })); }
  let data = ''; req.on('data', c => { data += c; if (data.length > 65536) req.destroy(); });
  req.on('end', () => {
    let body; try { body = JSON.parse(data || '{}'); } catch { res.writeHead(400); return res.end('{"erro":"json invalido"}'); }
    const m = String(body.convite || '').match(/#([a-f0-9]+)\.([a-f0-9]+)/);
    const base = (() => { try { return new URL(body.convite).origin; } catch { return ARENA; } })();
    if (!m) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"erro":"convite invalido"}'); }
    watch(m[1], m[2], base);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, sala: m[1], gemini: !!GEMINI_KEY }));
  });
});
if (require.main === module) { const port = Number(process.env.PORT) || 3000; server.listen(port, '0.0.0.0', () => console.log(`nexa-gemini-arena :${port} gemini=${!!GEMINI_KEY}`)); }
module.exports = { heuristic };
