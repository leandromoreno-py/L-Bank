import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { linksAssinados, supabase } from '../supabase'
import { AREAS, DISCIPLINAS, LETRAS, alternativasVazias } from '../constantes'
import VisorOriginal, { usePaginas } from '../components/VisorOriginal'
import QuestaoCard from '../components/QuestaoCard'
import { montarCaixas } from '../leitura'

const ROTULO_STATUS = { rascunho: 'A revisar', aprovada: 'Aprovada', rejeitada: 'Rejeitada' }

// Crivo do autor: o original de um lado, a questão em caixas do outro
export default function Crivo() {
  const { provaId } = useParams()
  const [prova, setProva] = useState(null)
  const [arquivos, setArquivos] = useState(null)
  const [questoes, setQuestoes] = useState([])
  const [atualId, setAtualId] = useState(null)
  const [q, setQ] = useState(null)          // questão em edição
  const [sujo, setSujo] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [painel, setPainel] = useState('original')
  const [aviso, setAviso] = useState('')
  const paginas = usePaginas(arquivos)

  async function carregar(manterId) {
    const { data: p } = await supabase.from('provas').select('*').eq('id', provaId).single()
    const { data: qs } = await supabase.from('questoes').select('*').eq('prova_id', provaId).order('numero')
    setProva(p)
    setQuestoes(qs ?? [])
    const urls = await linksAssinados('provas', p.arquivos).catch(() => [])
    setArquivos((ant) => ant ?? p.arquivos.map((caminho, i) => ({ caminho, url: urls[i] })))
    const alvo = (qs ?? []).find((x) => x.id === manterId) ?? (qs ?? []).find((x) => x.status === 'rascunho') ?? qs?.[0]
    if (alvo) abrir(alvo)
  }
  useEffect(() => { carregar() }, [provaId]) // eslint-disable-line react-hooks/exhaustive-deps

  function abrir(questao) {
    setAtualId(questao.id)
    setQ(questao)
    setSujo(false)
    setAviso('')
    if (questao.origem?.pagina) setPagina(questao.origem.pagina)
  }

  function trocar(questao) {
    if (sujo && !confirm('Há alterações não salvas nesta questão. Descartar?')) return
    abrir(questao)
  }

  const editar = (mudancas) => { setQ((x) => ({ ...x, ...mudancas })); setSujo(true) }

  async function salvar(status) {
    const campos = {
      numero: q.numero ? Number(q.numero) : null,
      area: q.area || null, disciplina: q.disciplina || null, assunto: q.assunto || null,
      dificuldade: q.dificuldade ? Number(q.dificuldade) : null,
      texto_base: q.texto_base || null, enunciado: q.enunciado ?? '',
      alternativas: q.alternativas, gabarito: q.gabarito || null,
      comentario: q.comentario || null, nota_crivo: q.nota_crivo || null,
      origem: q.origem?.pagina ? q.origem : { ...q.origem, pagina },
    }
    if (status === 'aprovada') {
      const faltando = []
      if (!campos.enunciado.trim()) faltando.push('comando')
      if (!campos.gabarito) faltando.push('gabarito')
      if (!campos.area) faltando.push('área')
      if (campos.alternativas.some((a) => !a.texto.trim())) faltando.push('texto de todas as alternativas')
      if (faltando.length) return setAviso(`Para aprovar, preencha: ${faltando.join(', ')}.`)
    }
    if (status) Object.assign(campos, { status, revisada_em: new Date().toISOString() })
    const { error } = await supabase.from('questoes').update(campos).eq('id', q.id)
    if (error) return setAviso('Erro ao salvar.')
    if (status === 'aprovada' && prova.status === 'importando') {
      await supabase.from('provas').update({ status: 'em_crivo' }).eq('id', provaId)
    }
    setSujo(false)
    setAviso('')

    // Atualiza a lista e, ao decidir, pula para a próxima questão a revisar
    const lista = questoes.map((x) => (x.id === q.id ? { ...x, ...campos } : x))
    setQuestoes(lista)
    if (status) {
      const i = lista.findIndex((x) => x.id === q.id)
      const proxima = [...lista.slice(i + 1), ...lista.slice(0, i)].find((x) => x.status === 'rascunho')
      if (proxima) abrir(proxima)
      else setQ({ ...q, ...campos })
    }
  }

  async function novaQuestao(campos = {}) {
    if (sujo && !confirm('Há alterações não salvas nesta questão. Descartar?')) return null
    const numero = campos.numero ?? Math.max(0, ...questoes.map((x) => x.numero ?? 0)) + 1
    const { data, error } = await supabase.from('questoes').insert({
      prova_id: provaId, enunciado: '', alternativas: alternativasVazias(), origem: { pagina },
      ...campos, numero,
    }).select().single()
    if (error) { setAviso('Erro ao criar a questão.'); return null }
    setQuestoes((l) => [...l, data].sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0)))
    abrir(data)
    return data
  }

  // Preenche as caixas a partir do texto lido no original
  async function preencherComLeitura(texto, origem, nova) {
    const c = montarCaixas(texto)
    const campos = {
      texto_base: c.texto_base, enunciado: c.enunciado, origem,
      ...(c.alternativas.length ? { alternativas: c.alternativas } : {}),
    }
    const avisos = [...c.avisos]
    if (nova) {
      const repetida = c.numero && questoes.some((x) => x.numero === c.numero)
      if (repetida) avisos.push(`Já existe uma questão ${c.numero}; confira o número.`)
      const criada = await novaQuestao({ ...campos, numero: repetida ? undefined : c.numero ?? undefined })
      if (!criada) return
    } else {
      const temConteudo = q.enunciado?.trim() || q.texto_base?.trim() || q.alternativas.some((a) => a.texto.trim())
      if (temConteudo && !confirm(`Substituir o conteúdo da questão ${q.numero ?? ''} pelo texto lido?`)) return
      if (c.numero) campos.numero = c.numero
      if (c.alternativas.length && LETRAS.indexOf(q.gabarito) >= c.alternativas.length) campos.gabarito = null
      editar(campos)
    }
    setAviso([
      'Caixas preenchidas pela leitura automática: confira o texto e, se houver figura, recorte-a do original.',
      ...avisos,
    ].join(' '))
  }

  async function guardarImagens(imagens) {
    await supabase.from('questoes').update({ imagens }).eq('id', q.id)
    setQ((x) => ({ ...x, imagens }))
    setQuestoes((l) => l.map((x) => (x.id === q.id ? { ...x, imagens } : x)))
  }

  async function enviarFigura(blob, ext = 'png') {
    const { data: { user } } = await supabase.auth.getUser()
    const caminho = `${user.id}/${q.id}/${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('imagens').upload(caminho, blob)
    if (error) return setAviso('Erro ao enviar a figura.')
    await guardarImagens([...(q.imagens ?? []), caminho])
  }

  async function aoAgirNoOriginal(tipo, { pagina: pg, recorte, blob, texto }) {
    if (tipo === 'ler-nova') return preencherComLeitura(texto, { pagina: pg, recorte }, true)
    if (!q) return
    if (tipo === 'ler') return preencherComLeitura(texto, { pagina: pg, recorte }, false)
    if (tipo === 'figura') await enviarFigura(blob)
    if (tipo === 'regiao') editar({ origem: { pagina: pg, recorte } })
  }

  async function concluirProva() {
    await supabase.from('provas').update({ status: 'concluida' }).eq('id', provaId)
    setProva({ ...prova, status: 'concluida' })
  }

  const contagem = useMemo(() => {
    const c = { rascunho: 0, aprovada: 0, rejeitada: 0 }
    questoes.forEach((x) => { c[x.status]++ })
    return c
  }, [questoes])

  if (!prova) return <p>Carregando…</p>

  return (
    <div className="crivo">
      <div className="crivo-topo">
        <div>
          <Link to="/importar" className="sutil">‹ Provas</Link>
          <h2>Crivo: {prova.nome}</h2>
          <p className="sutil">
            {contagem.rascunho} a revisar · {contagem.aprovada} aprovadas · {contagem.rejeitada} rejeitadas
          </p>
        </div>
        <div className="linha">
          <button className="secundario" onClick={() => novaQuestao()}>+ Nova questão</button>
          {contagem.rascunho === 0 && questoes.length > 0 && prova.status !== 'concluida' &&
            <button onClick={concluirProva}>Concluir prova</button>}
        </div>
      </div>

      <div className="fila">
        {questoes.map((x) => (
          <button key={x.id} title={ROTULO_STATUS[x.status]}
            className={`chip ${x.status} ${x.id === atualId ? 'atual' : ''}`} onClick={() => trocar(x)}>
            {x.numero ?? '?'}
          </button>
        ))}
        {questoes.length === 0 && <span className="sutil">Nenhuma questão ainda. Clique em “Selecionar área”, arraste sobre uma questão do original e escolha “Ler como nova questão”.</span>}
      </div>

      <div className="crivo-grade">
        <section className="painel-esquerdo">
          <div className="abas">
            <button className={painel === 'original' ? 'ativa' : ''} onClick={() => setPainel('original')}>Original</button>
            <button className={painel === 'previa' ? 'ativa' : ''} onClick={() => setPainel('previa')} disabled={!q}>Prévia no banco</button>
          </div>
          <div style={{ display: painel === 'original' ? 'contents' : 'none' }}>
            <VisorOriginal
              paginas={paginas} pagina={pagina} onPagina={setPagina}
              destaque={q?.origem?.recorte ? q.origem : null} onAcao={aoAgirNoOriginal} temQuestao={Boolean(q)}
            />
          </div>
          {painel === 'previa' && q && (
            <div className="previa"><QuestaoCard key={JSON.stringify(q)} q={q} previa /></div>
          )}
        </section>

        <section className="painel-direito">
          {!q && <p className="sutil">Selecione ou crie uma questão.</p>}
          {q && (
            <EditorCaixas
              q={q} editar={editar} sujo={sujo} aviso={aviso}
              onSalvar={salvar} onEnviarArquivo={(f) => enviarFigura(f, f.name.split('.').pop())}
              onRemoverImagem={async (i) => {
                await supabase.storage.from('imagens').remove([q.imagens[i]])
                await guardarImagens(q.imagens.filter((_, j) => j !== i))
              }}
              onMoverImagem={(i, d) => {
                const im = [...q.imagens]
                ;[im[i], im[i + d]] = [im[i + d], im[i]]
                guardarImagens(im)
              }}
            />
          )}
        </section>
      </div>
    </div>
  )
}

function EditorCaixas({ q, editar, sujo, aviso, onSalvar, onEnviarArquivo, onRemoverImagem, onMoverImagem }) {
  const [imgs, setImgs] = useState([])
  useEffect(() => {
    linksAssinados('imagens', q.imagens).then(setImgs).catch(() => setImgs([]))
  }, [q.imagens])

  const qtd = q.alternativas.length
  function mudarQuantidade(n) {
    const alts = LETRAS.slice(0, n).map((letra) => q.alternativas.find((a) => a.letra === letra) ?? { letra, texto: '' })
    editar({ alternativas: alts, gabarito: LETRAS.indexOf(q.gabarito) >= n ? null : q.gabarito })
  }
  const setAlt = (letra, texto) => editar({ alternativas: q.alternativas.map((a) => (a.letra === letra ? { ...a, texto } : a)) })

  return (
    <div className="caixas">
      <div className="caixa-cabecalho">
        <strong>Questão {q.numero ?? '?'}</strong>
        <span className={`selo ${q.status}`}>{ROTULO_STATUS[q.status]}</span>
        {q.origem?.recorte
          ? <span className="sutil">Região marcada na pág. {q.origem.pagina}</span>
          : <span className="sutil">Sem região marcada no original</span>}
      </div>

      <fieldset className="caixa">
        <legend>Texto de apoio</legend>
        <textarea rows={5} value={q.texto_base ?? ''} placeholder="Texto, trecho, tabela ou situação-problema que antecede o comando (opcional)"
          onChange={(e) => editar({ texto_base: e.target.value })} />
      </fieldset>

      <fieldset className="caixa">
        <legend>Figura(s) e imagem(ns) de apoio</legend>
        <div className="imagens">
          {imgs.map((src, i) => (
            <figure key={src}>
              <img src={src} alt={`Figura ${i + 1}`} />
              <figcaption>
                <button className="link" disabled={i === 0} onClick={() => onMoverImagem(i, -1)}>‹</button>
                <button className="link" onClick={() => onRemoverImagem(i)}>remover</button>
                <button className="link" disabled={i === imgs.length - 1} onClick={() => onMoverImagem(i, 1)}>›</button>
              </figcaption>
            </figure>
          ))}
          <label className="botao-arquivo">+ enviar imagem
            <input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && onEnviarArquivo(e.target.files[0])} />
          </label>
        </div>
        <p className="sutil">Ou use “Selecionar área” no original para recortar a figura.</p>
      </fieldset>

      <fieldset className="caixa">
        <legend>Comando da questão</legend>
        <textarea rows={3} value={q.enunciado ?? ''} placeholder="O que a questão pede"
          onChange={(e) => editar({ enunciado: e.target.value })} />
      </fieldset>

      <fieldset className="caixa">
        <legend>Alternativas</legend>
        <div className="linha">
          <div className="alternador">
            <button className={qtd === 4 ? 'ativa' : ''} onClick={() => mudarQuantidade(4)}>A–D</button>
            <button className={qtd === 5 ? 'ativa' : ''} onClick={() => mudarQuantidade(5)}>A–E</button>
          </div>
          <span className="sutil">Clique na letra para marcar o gabarito.</span>
        </div>
        {q.alternativas.map(({ letra, texto }) => (
          <div key={letra} className={`alt-edicao ${q.gabarito === letra ? 'gabarito' : ''}`}>
            <button className="letra" onClick={() => editar({ gabarito: letra })} title="Marcar como gabarito">{letra}</button>
            <textarea rows={1} value={texto} onChange={(e) => setAlt(letra, e.target.value)} />
          </div>
        ))}
      </fieldset>

      <fieldset className="caixa">
        <legend>Classificação</legend>
        <div className="linha">
          <label>Nº<input type="number" value={q.numero ?? ''} style={{ width: 70 }} onChange={(e) => editar({ numero: e.target.value })} /></label>
          <label>Área<select value={q.area ?? ''} onChange={(e) => editar({ area: e.target.value, disciplina: '' })}>
            <option value="">—</option>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></label>
          <label>Disciplina<select value={q.disciplina ?? ''} onChange={(e) => editar({ disciplina: e.target.value })}>
            <option value="">—</option>{(DISCIPLINAS[q.area] ?? Object.values(DISCIPLINAS).flat()).map((d) => <option key={d}>{d}</option>)}</select></label>
          <label>Dificuldade<select value={q.dificuldade ?? ''} onChange={(e) => editar({ dificuldade: e.target.value })}>
            <option value="">—</option><option value="1">Fácil</option><option value="2">Média</option><option value="3">Difícil</option></select></label>
        </div>
        <label>Assunto<input value={q.assunto ?? ''} onChange={(e) => editar({ assunto: e.target.value })} /></label>
      </fieldset>

      <fieldset className="caixa">
        <legend>Resolução e notas</legend>
        <label>Resolução comentada<textarea rows={2} value={q.comentario ?? ''} onChange={(e) => editar({ comentario: e.target.value })} /></label>
        <label>Nota do crivo<input value={q.nota_crivo ?? ''} placeholder="Ex.: gabarito conferido no oficial; questão anulada…"
          onChange={(e) => editar({ nota_crivo: e.target.value })} /></label>
      </fieldset>

      {aviso && <p className={aviso.startsWith('Caixas preenchidas') ? 'aviso-info' : 'erro'}>{aviso}</p>}
      <div className="acoes-fixas">
        <button className="secundario" disabled={!sujo} onClick={() => onSalvar()}>{sujo ? 'Salvar' : 'Salvo'}</button>
        {q.status !== 'rascunho' && <button className="secundario" onClick={() => onSalvar('rascunho')}>Voltar para revisão</button>}
        {q.status !== 'rejeitada' && <button className="perigo" onClick={() => onSalvar('rejeitada')}>Rejeitar</button>}
        {q.status !== 'aprovada' && <button onClick={() => onSalvar('aprovada')}>Aprovar e próxima</button>}
      </div>
    </div>
  )
}
