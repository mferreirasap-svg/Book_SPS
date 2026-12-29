// Fotos do Áster como anexos nativos do SAP B1 (Attachments2): o arquivo vai para a pasta de anexos do B1 e o documento
// nativo aponta para ele (AttachmentEntry). Com B1_ANEXOS = N as fotos ficam só no Áster.

const EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' };
const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** Converte as fotos (data URL) em arquivos: { nome, ext, tipo, bytes }. */
export function arquivosDasFotos(fotos, prefixo) {
  const lista = typeof fotos === 'string' ? (() => { try { return JSON.parse(fotos || '[]'); } catch { return []; } })() : fotos || [];
  return lista.map((f, i) => {
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(f?.src || ''));
    if (!m) return null;
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
    return { nome: [slug(prefixo), i + 1, slug(f.legenda)].filter(Boolean).join('-'), ext: EXT[m[1]], tipo: `image/${m[1]}`, bytes };
  }).filter(Boolean);
}

/** Envia as fotos para o Attachments2 e devolve o AbsoluteEntry (0 se desligado ou sem foto). */
export async function anexarFotos(sl, c0, fotos, prefixo) {
  if (c0.B1_ANEXOS !== 'S' || typeof sl.anexar !== 'function') return 0;
  const arqs = arquivosDasFotos(fotos, prefixo);
  if (!arqs.length) return 0;
  const r = await sl.anexar(arqs);
  return Number(r?.AbsoluteEntry) || 0;
}
