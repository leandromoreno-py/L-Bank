import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { linksAssinados, supabase } from '../supabase'
import { AREAS, DISCIPLINAS, alternativasVazias } from '../constantes'

// Crivo do autor: revisar cada questão extraída e decidir se entra no banco
export default function Crivo() {
  const { provaId } = useParams()
  const [prova, setProva] = useState(null)
  const [originais, setOriginais] = useState([])
  const [questoes, setQuestoes] = useState([])
  const [aba, setAba] = useState('rascunho')

  async function carregar() {
    const { data: p } = await supabase.from('provas').select('*').eq('id', provaId).single()
    const { data: qs } = await supabase.from('questoes').select('*').eq('prova_id', provaId).order('numero')
    setProva(p)
    setQuestoes(qs ?? [])
    setOriginais(await linksAssinados('provas', p.arquivos).catch(() => []))
  }
  useEffect(() => { carregar() }, [provaId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function novaQuestao() {
    const numero = Math.max(0, ...questoes.map((q) => q.numero ?? 0)) + 1
    await supabase.from('questoes').insert({
      prova_id: provaId, numero, enunciado: '', alternativas: alternativasVazias(),
    })
    setAba('rascunho')
    carregar()
  }

  async function concluirProva() {
    await supabase.from('provas').update({ status: 'concluida' }).eq('id', provaId)
    carregar()
  }

  if (!prova) return <p>Carregando…</p>
  const visiveis = questoes.filter((q) => q.status === aba)
  const conta = (s) => questoes.filter((q) => q.status === s).length

  return (
    <>
      <h2>Crivo — {prova.nome}</h2>
      <div className="linha">
        {originais.map((src, i) => <a key={src} href={src} target="_blank" rel="noreferrer">Arquivo original {i + 1}</a>)}
        <button className="secundario" onClick={novaQuestao}>+ Adicionar questão manualmente</button>
        {conta('rascunho') === 0 && questoes.length > 0 && prova.status !== 'concluida' &&
          <button onClick={concluirProva}>Marcar prova como concluída</button>}
      </div>
      <div className="abas">
        {[['rascunho', 'A revisar'], ['aprovada', 'Aprovadas'], ['rejeitada', 'Rejeitadas']].map(([s, r]) => (
          <button key={s} className={aba === s ? 'ativa' : ''} onClick={() => setAba(s)}>{r} ({conta(s)})</button>
        ))}
      </div>
      {visiveis.length === 0 && <p className="sutil">Nada aqui.</p>}
      {visiveis.map((q) => <EditorQuestao key={q.id} inicial={q} aoMudar={carregar} />)}
    </>
  )
}

function EditorQuestao({ inicial, aoMudar }) {
  const [q, setQ] = useState(inicial)
  const [imgs, setImgs] = useState([])
  const [salvo, setSalvo] = useState(true)

  useEffect(() => {
    linksAssinados('imagens', q.imagens).then(setImgs).catch(() => setImgs([]))
  }, [q.imagens])

  const set = (campo) => (e) => { setQ({ ...q, [campo]: e.target.value }); setSalvo(false) }
  const setAlt = (letra) => (e) => {
    setQ({ ...q, alternativas: q.alternativas.map((a) => (a.letra === letra ? { ...a, texto: e.target.value } : a)) })
    setSalvo(false)
  }

  async function salvar(status) {
    const campos = {
      area: q.area || null, disciplina: q.disciplina || null, assunto: q.assunto || null,
      dificuldade: q.dificuldade ? Number(q.dificuldade) : null,
      numero: q.numero ? Number(q.numero) : null,
      texto_base: q.texto_base || null, enunciado: q.enunciado, alternativas: q.alternativas,
      gabarito: q.gabarito || null, comentario: q.comentario || null, nota_crivo: q.nota_crivo || null,
    }
    if (status) Object.assign(campos, { status, revisada_em: new Date().toISOString() })
    if (status === 'aprovada' && (!campos.enunciado || !campos.gabarito || !campos.area)) {
      return alert('Para aprovar, preencha ao menos área, enunciado e gabarito.')
    }
    await supabase.from('questoes').update(campos).eq('id', q.id)
    if (status === 'aprovada') {
      await supabase.from('provas').update({ status: 'em_crivo' }).eq('id', q.prova_id).eq('status', 'importando')
    }
    setSalvo(true)
    if (status) aoMudar()
  }

  async function enviarImagem(e) {
    const f = e.target.files[0]
    if (!f) return
    const { data: { user } } = await supabase.auth.getUser()
    const caminho = `${user.id}/${q.id}/${Date.now()}.${f.name.split('.').pop()}`
    await supabase.storage.from('imagens').upload(caminho, f)
    const imagens = [...q.imagens, caminho]
    await supabase.from('questoes').update({ imagens }).eq('id', q.id)
    setQ({ ...q, imagens })
  }

  async function removerImagem(i) {
    const caminho = q.imagens[i]
    await supabase.storage.from('imagens').remove([caminho])
    const imagens = q.imagens.filter((_, j) => j !== i)
    await supabase.from('questoes').update({ imagens }).eq('id', q.id)
    setQ({ ...q, imagens })
  }

  return (
    <article className={`cartao editor ${q.status}`}>
      <div className="linha">
        <label>Nº<input type="number" value={q.numero ?? ''} onChange={set('numero')} style={{ width: 70 }} /></label>
        <label>Área<select value={q.area ?? ''} onChange={set('area')}>
          <option value="">—</option>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
        <label>Disciplina<select value={q.disciplina ?? ''} onChange={set('disciplina')}>
          <option value="">—</option>{(DISCIPLINAS[q.area] ?? Object.values(DISCIPLINAS).flat()).map((d) => <option key={d}>{d}</option>)}</select></label>
        <label>Assunto<input value={q.assunto ?? ''} onChange={set('assunto')} /></label>
        <label>Dificuldade<select value={q.dificuldade ?? ''} onChange={set('dificuldade')}>
          <option value="">—</option><option value="1">Fácil</option><option value="2">Média</option><option value="3">Difícil</option></select></label>
      </div>
      <label>Texto-base<textarea rows={3} value={q.texto_base ?? ''} onChange={set('texto_base')} /></label>
      <div className="imagens">
        {imgs.map((src, i) => (
          <figure key={src}><img src={src} alt="" /><button className="link" onClick={() => removerImagem(i)}>remover</button></figure>
        ))}
        <label className="botao-arquivo">+ imagem<input type="file" accept="image/*" onChange={enviarImagem} hidden /></label>
      </div>
      <label>Enunciado<textarea rows={3} value={q.enunciado} onChange={set('enunciado')} /></label>
      {q.alternativas.map(({ letra, texto }) => (
        <label key={letra} className="alt-edicao">
          <input type="radio" name={`gab-${q.id}`} checked={q.gabarito === letra} onChange={() => { setQ({ ...q, gabarito: letra }); setSalvo(false) }} title="Marcar como gabarito" />
          <b>{letra}</b><input value={texto} onChange={setAlt(letra)} />
        </label>
      ))}
      <label>Resolução comentada<textarea rows={2} value={q.comentario ?? ''} onChange={set('comentario')} /></label>
      <label>Nota do crivo<input value={q.nota_crivo ?? ''} onChange={set('nota_crivo')} placeholder="Ex.: gabarito conferido no oficial; questão anulada…" /></label>
      <div className="linha acoes">
        <button className="secundario" disabled={salvo} onClick={() => salvar()}>Salvar</button>
        {q.status !== 'aprovada' && <button onClick={() => salvar('aprovada')}>Aprovar</button>}
        {q.status !== 'rejeitada' && <button className="perigo" onClick={() => salvar('rejeitada')}>Rejeitar</button>}
        {q.status !== 'rascunho' && <button className="secundario" onClick={() => salvar('rascunho')}>Voltar para revisão</button>}
      </div>
    </article>
  )
}

