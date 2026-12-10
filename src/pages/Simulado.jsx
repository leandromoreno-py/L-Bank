import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import QuestaoCard from '../components/QuestaoCard'

export default function Simulado() {
  const { id } = useParams()
  const [sim, setSim] = useState(null)
  const [questoes, setQuestoes] = useState([])
  const [marcacoes, setMarcacoes] = useState({})
  const [restante, setRestante] = useState(null)

  useEffect(() => {
    (async () => {
      let { data: s } = await supabase.from('simulados').select('*').eq('id', id).single()
      if (!s.iniciado_em) {
        const { data } = await supabase.from('simulados')
          .update({ iniciado_em: new Date().toISOString() }).eq('id', id).select().single()
        s = data
      }
      const { data: sq } = await supabase.from('simulado_questoes')
        .select('ordem, questoes(*, provas(banca, ano))').eq('simulado_id', id).order('ordem')
      const { data: resp } = await supabase.from('respostas')
        .select('questao_id, marcada').eq('simulado_id', id)
      setSim(s)
      setQuestoes(sq.map((x) => x.questoes))
      setMarcacoes(Object.fromEntries((resp ?? []).map((r) => [r.questao_id, r.marcada])))
    })()
  }, [id])

  // Cronômetro
  useEffect(() => {
    if (!sim?.tempo_min || sim.finalizado_em) return
    const fim = new Date(sim.iniciado_em).getTime() + sim.tempo_min * 60000
    const t = setInterval(() => {
      const r = Math.max(0, fim - Date.now())
      setRestante(r)
      if (r === 0) { clearInterval(t); finalizar() }
    }, 1000)
    return () => clearInterval(t)
  }, [sim]) // eslint-disable-line react-hooks/exhaustive-deps

  async function finalizar() {
    if (sim.finalizado_em) return
    const linhas = questoes.map((q) => ({
      questao_id: q.id, simulado_id: id,
      marcada: marcacoes[q.id] ?? null,
      correta: marcacoes[q.id] === q.gabarito,
    }))
    await supabase.from('respostas').delete().eq('simulado_id', id)
    await supabase.from('respostas').insert(linhas)
    const acertos = linhas.filter((l) => l.correta).length
    const { data } = await supabase.from('simulados').update({
      finalizado_em: new Date().toISOString(), acertos, total: questoes.length,
    }).eq('id', id).select().single()
    setSim(data)
    window.scrollTo(0, 0)
  }

  if (!sim) return <p>Carregando…</p>
  const terminado = Boolean(sim.finalizado_em)
  const respondidas = Object.values(marcacoes).filter(Boolean).length
  const mmss = restante != null &&
    `${String(Math.floor(restante / 60000)).padStart(2, '0')}:${String(Math.floor(restante / 1000) % 60).padStart(2, '0')}`

  return (
    <>
      <div className="barra-simulado">
        <h2>{sim.titulo}</h2>
        {terminado
          ? <strong>Resultado: {sim.acertos}/{sim.total} ({Math.round((100 * sim.acertos) / sim.total)}%)</strong>
          : <>
              <span>{respondidas}/{questoes.length} respondidas</span>
              {mmss && <span className="cronometro">{mmss}</span>}
              <button onClick={() => confirm('Finalizar o simulado?') && finalizar()}>Finalizar</button>
            </>}
      </div>
      {questoes.map((q, i) => (
        <QuestaoCard
          key={q.id} q={q} indice={i + 1} modo="simulado" simuladoId={id}
          marcadaInicial={marcacoes[q.id]} revelar={terminado}
          onMarcar={(qid, letra) => setMarcacoes((m) => ({ ...m, [qid]: letra }))}
        />
      ))}
    </>
  )
}
