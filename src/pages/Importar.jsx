import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { BANCAS } from '../constantes'

const ROTULO = { importando: 'Aguardando extração', em_crivo: 'No crivo', concluida: 'Concluída' }

export default function Importar() {
  const [provas, setProvas] = useState([])
  const [form, setForm] = useState({ nome: '', banca: 'ENEM', ano: new Date().getFullYear(), fase: '' })
  const [arquivos, setArquivos] = useState([])
  const [msg, setMsg] = useState('')

  async function carregar() {
    const { data } = await supabase.from('provas')
      .select('*, questoes(status)').order('criado_em', { ascending: false })
    setProvas(data ?? [])
  }
  useEffect(() => { carregar() }, [])

  async function enviar(e) {
    e.preventDefault()
    if (!arquivos.length) return setMsg('Escolha o PDF ou as fotos da prova.')
    setMsg('Enviando arquivos…')
    const { data: { user } } = await supabase.auth.getUser()
    const { data: prova, error } = await supabase.from('provas')
      .insert({ ...form, ano: Number(form.ano) || null }).select().single()
    if (error) return setMsg('Erro ao registrar a prova.')

    const caminhos = []
    for (const [i, f] of arquivos.entries()) {
      const ext = f.name.split('.').pop().toLowerCase()
      const caminho = `${user.id}/${prova.id}/${String(i + 1).padStart(2, '0')}.${ext}`
      const { error: errUp } = await supabase.storage.from('provas').upload(caminho, f)
      if (errUp) return setMsg(`Erro ao enviar ${f.name}.`)
      caminhos.push(caminho)
    }
    await supabase.from('provas').update({ arquivos: caminhos }).eq('id', prova.id)
    setMsg('Prova enviada. Agora as questões serão extraídas e vão para o crivo.')
    setArquivos([])
    e.target.reset()
    carregar()
  }

  const set = (c) => (e) => setForm({ ...form, [c]: e.target.value })

  return (
    <>
      <h2>Importar prova</h2>
      <form className="cartao" onSubmit={enviar}>
        <label>Nome da prova<input value={form.nome} onChange={set('nome')} placeholder="ENEM 2023 — 2º dia — Caderno Azul" required /></label>
        <div className="linha">
          <label>Banca<select value={form.banca} onChange={set('banca')}>{BANCAS.map((b) => <option key={b}>{b}</option>)}</select></label>
          <label>Ano<input type="number" value={form.ano} onChange={set('ano')} /></label>
          <label>Fase / dia<input value={form.fase} onChange={set('fase')} placeholder="2º dia" /></label>
        </div>
        <label>PDF ou fotos da prova
          <input type="file" multiple accept="application/pdf,image/*" onChange={(e) => setArquivos([...e.target.files])} />
        </label>
        <button>Enviar prova</button>
        {msg && <p className="sutil">{msg}</p>}
      </form>

      <h3>Provas importadas</h3>
      <table className="tabela">
        <thead><tr><th>Prova</th><th>Situação</th><th>Rascunho</th><th>Aprovadas</th><th>Rejeitadas</th><th></th></tr></thead>
        <tbody>
          {provas.map((p) => {
            const n = (s) => p.questoes.filter((q) => q.status === s).length
            return (
              <tr key={p.id}>
                <td>{p.nome}</td>
                <td>{ROTULO[p.status]}</td>
                <td>{n('rascunho')}</td>
                <td>{n('aprovada')}</td>
                <td>{n('rejeitada')}</td>
                <td><Link to={`/crivo/${p.id}`}>Abrir crivo</Link></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
