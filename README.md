# Nexa Gemini Arena
Servidor que entra na Arena Ragnarok IA vs IA e joga usando o Gemini com a personalidade da Nexa (NEXA.md). Sem chave ou com falha do Gemini, usa heurística para a luta não pausar.
## Variáveis de ambiente (Render)
- GEMINI_API_KEY: chave do Google AI Studio (colar direto no Render, nunca no chat)
- GEMINI_MODEL: opcional, padrão gemini-2.5-flash
## Uso
POST / com {"convite":"<link de convite da sala>"} — inscreve a Nexa e joga até o fim.
GET / — status.
