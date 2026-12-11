/* Envio dos formulários do site (sugestões e Trabalhe Conosco) para o Gestor da loja.
   O site é estático: o envio vai pela internet a um receptor que só aceita estas duas rotas.
   Contra spam: campo escondido (robôs preenchem), tempo mínimo de preenchimento e uma
   "prova de trabalho" (o navegador faz uma conta de ~1 s antes de enviar; para um robô que
   manda milhares, custa caro). O receptor ainda limita envios por endereço e por dia. */
const PIONEIRO_RECEPTOR = 'https://servidor.taile6bbf9.ts.net:8443';
const PIONEIRO_DIFICULDADE = 18; // bits zero no início do SHA-256
const PIONEIRO_ABERTO_EM = Date.now();

function pioneiroHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function pioneiroZeros(buf) {
  let n = 0;
  for (const b of new Uint8Array(buf)) {
    if (b === 0) { n += 8; continue; }
    n += Math.clz32(b) - 24;
    break;
  }
  return n;
}

/* Acha um nonce em que SHA-256(selo + ":" + nonce) começa com PIONEIRO_DIFICULDADE bits zero. */
async function pioneiroProva(selo) {
  const enc = new TextEncoder();
  for (let nonce = 0; ; nonce++) {
    const h = await crypto.subtle.digest('SHA-256', enc.encode(selo + ':' + nonce));
    if (pioneiroZeros(h) >= PIONEIRO_DIFICULDADE) return nonce;
  }
}

async function pioneiroResumo(texto) {
  return pioneiroHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
}

/* Lê um arquivo como base64 (sem o prefixo data:). */
function pioneiroBase64(arquivo) {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => erro(new Error('Não consegui ler o arquivo.'));
    r.readAsDataURL(arquivo);
  });
}

/* tipo: "contato" | "candidatura"; dados: objeto com os campos; aviso: elemento para a mensagem. */
async function pioneiroEnviar(tipo, dados, aviso, botao) {
  const mostrar = (t, erro) => { aviso.textContent = t; aviso.className = 'aviso ' + (erro ? 'erro' : 'ok'); };
  if (dados.site_url) return mostrar('Recebido. Obrigado!'); // campo escondido preenchido: robô
  if (Date.now() - PIONEIRO_ABERTO_EM < 4000) return mostrar('Confira os dados e envie de novo, por favor.', true);
  botao.disabled = true;
  mostrar('Enviando…');
  try {
    const corpo = { ...dados, enviado_em: new Date().toISOString() };
    delete corpo.site_url;
    const json = JSON.stringify(corpo);
    const selo = `${tipo}:${Math.floor(Date.now() / 1000)}:${await pioneiroResumo(json)}`;
    const nonce = await pioneiroProva(selo);
    const r = await fetch(`${PIONEIRO_RECEPTOR}/v1/site/${tipo}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pioneiro-Prova': `${selo}:${nonce}` }, body: json,
    });
    const t = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(t.erro || 'Não foi possível enviar agora.');
    mostrar(t.mensagem || 'Recebido. Obrigado!');
    return true;
  } catch (e) {
    const rede = e instanceof TypeError;
    mostrar(rede ? 'Não conseguimos enviar agora. Tente mais tarde ou fale com a gente pelo WhatsApp (27) 9 9289-4800.' : e.message, true);
    botao.disabled = false;
    return false;
  }
}
