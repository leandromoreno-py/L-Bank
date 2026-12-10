import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import Filtros, { filtrosVazios } from '../components/Filtros'
import { buscarQuestoes } from './Questoes'

function embaralhar(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function Simulados() {
  const navegar = useNavigate()
  const [lista, setLista] = useState([])
  const [titulo, setTitulo] = useState('')
  const [filtros, setFiltros] = useState(filtrosVazios)
  const [quantidade, setQuantidade] = useState(20)
  const [tempo, setTempo] = useState(60)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    supabase.from('simulados').select('*').order('criado_em', { ascending: false })
      .then(({ data }) => setLista(data ?? []))
  }, [])

  async function montar(e) {
    e.preventDefault()
    setMsg('Sorteando questões…')
    const { data: questoes } = await buscarQuestoes(filtros)
    if (!questoes?.length) return setMsg('Nenhuma questão aprovada com esses filtros.')
    const escolhidas = embaralhar(questoes).slice(0, quantidade)

    const { data: sim, error } = await supabase.from('simulados').insert({
      titulo: titulo || `Simulado de ${new Date().toLocaleDateString('pt-BR')}`,
      filtros, tempo_min: tempo || null, total: escolhidas.length,
    }).select().single()
    if (error) return setMsg('Erro ao criar o simulado.')

    await supabase.from('simulado_questoes').insert(
      escolhidas.map((q, i) => ({ simulado_id: sim.id, questao_id: q.id, ordem: i + 1 })),
    )
    navegar(`/simulados/${sim.id}`)
  }

  return (
    <>
      <h2>Simulados</h2>
      <form className="cartao" onSubmit={montar}>
        <h3>Montar novo simulado</h3>
        <label>Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Natureza — revisão de Genética" /></label>
        <Filtros valor={filtros} onChange={setFiltros} />
        <div className="linha">
          <label>Questões<input type="number" min="1" max="180" value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))} /></label>
          <label>Tempo (min, 0 = livre)<input type="number" min="0" value={tempo} onChange={(e) => setTempo(Number(e.target.value))} /></label>
        </div>
        <button>Montar e começar</button>
        {msg && <p className="sutil">{msg}</p>}
      </form>

      <h3>Meus simulados</h3>
      {lista.length === 0 && <p className="sutil">Nenhum simulado ainda.</p>}
      <table className="tabela">
        <tbody>
          {lista.map((s) => (
            <tr key={s.id}>
              <td><Link to={`/simulados/${s.id}`}>{s.titulo}</Link></td>
              <td>{new Date(s.criado_em).toLocaleDateString('pt-BR')}</td>
              <td>{s.finalizado_em ? `${s.acertos}/${s.total} (${Math.round((100 * s.acertos) / s.total)}%)` : 'Em andamento'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
