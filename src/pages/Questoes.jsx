import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import Filtros, { aplicarFiltros, filtrosVazios } from '../components/Filtros'
import QuestaoCard from '../components/QuestaoCard'

const POR_PAGINA = 10

// Busca questões aprovadas com filtros, incluindo "nunca resolvidas" e "já errei"
export async function buscarQuestoes(f, { limite = 1000, inicio = 0 } = {}) {
  const join = f.banca || f.ano ? 'provas!inner(banca, ano)' : 'provas(banca, ano)'
  let consulta = aplicarFiltros(
    supabase.from('questoes').select(`*, ${join}`, { count: 'exact' }),
    f,
  )

  if (f.situacao) {
    const { data: resp } = await supabase.from('respostas').select('questao_id, correta')
    const resolvidas = new Set(resp.map((r) => r.questao_id))
    const erradas = new Set(resp.filter((r) => !r.correta).map((r) => r.questao_id))
    if (f.situacao === 'erradas') {
      consulta = consulta.in('id', [...erradas].length ? [...erradas] : ['00000000-0000-0000-0000-000000000000'])
    } else if (resolvidas.size) {
      consulta = consulta.not('id', 'in', `(${[...resolvidas].join(',')})`)
    }
  }

  return consulta
    .order('criado_em', { ascending: false })
    .order('numero')
    .range(inicio, inicio + limite - 1)
}

export default function Questoes() {
  const [filtros, setFiltros] = useState(filtrosVazios)
  const [pagina, setPagina] = useState(0)
  const [lista, setLista] = useState([])
  const [total, setTotal] = useState(0)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => { setPagina(0) }, [filtros])

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    buscarQuestoes(filtros, { limite: POR_PAGINA, inicio: pagina * POR_PAGINA }).then(({ data, count }) => {
      if (!ativo) return
      setLista(data ?? [])
      setTotal(count ?? 0)
      setCarregando(false)
    })
    return () => { ativo = false }
  }, [filtros, pagina])

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))

  return (
    <>
      <h2>Questões</h2>
      <Filtros valor={filtros} onChange={setFiltros} />
      <p className="sutil">{carregando ? 'Buscando…' : `${total} questão(ões) encontrada(s)`}</p>
      {lista.map((q, i) => (
        <QuestaoCard key={q.id} q={q} indice={pagina * POR_PAGINA + i + 1} />
      ))}
      {total > POR_PAGINA && (
        <div className="paginacao">
          <button disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span>{pagina + 1} de {paginas}</span>
          <button disabled={pagina + 1 >= paginas} onClick={() => setPagina(pagina + 1)}>Próxima</button>
        </div>
      )}
    </>
  )
}
