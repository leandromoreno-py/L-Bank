import { AREAS, BANCAS, DISCIPLINAS } from '../constantes'

export const filtrosVazios = { area: '', disciplina: '', assunto: '', banca: '', ano: '', situacao: '' }

// Aplica os filtros numa consulta de questões aprovadas
export function aplicarFiltros(consulta, f) {
  let c = consulta.eq('status', 'aprovada')
  if (f.area) c = c.eq('area', f.area)
  if (f.disciplina) c = c.eq('disciplina', f.disciplina)
  if (f.assunto) c = c.ilike('assunto', `%${f.assunto}%`)
  if (f.banca) c = c.eq('provas.banca', f.banca)
  if (f.ano) c = c.eq('provas.ano', Number(f.ano))
  return c
}

export default function Filtros({ valor, onChange, comSituacao = true }) {
  const set = (campo) => (e) => {
    const novo = { ...valor, [campo]: e.target.value }
    if (campo === 'area') novo.disciplina = ''
    onChange(novo)
  }
  const disciplinas = valor.area ? DISCIPLINAS[valor.area] : Object.values(DISCIPLINAS).flat()

  return (
    <div className="filtros">
      <select value={valor.area} onChange={set('area')}>
        <option value="">Todas as áreas</option>
        {AREAS.map((a) => <option key={a}>{a}</option>)}
      </select>
      <select value={valor.disciplina} onChange={set('disciplina')}>
        <option value="">Todas as disciplinas</option>
        {disciplinas.map((d) => <option key={d}>{d}</option>)}
      </select>
      <input placeholder="Assunto" value={valor.assunto} onChange={set('assunto')} />
      <select value={valor.banca} onChange={set('banca')}>
        <option value="">Todas as bancas</option>
        {BANCAS.map((b) => <option key={b}>{b}</option>)}
      </select>
      <input placeholder="Ano" type="number" value={valor.ano} onChange={set('ano')} style={{ width: 90 }} />
      {comSituacao && (
        <select value={valor.situacao} onChange={set('situacao')}>
          <option value="">Todas</option>
          <option value="ineditas">Nunca resolvidas</option>
          <option value="erradas">Já errei</option>
        </select>
      )}
    </div>
  )
}
