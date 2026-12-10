import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { configurado, supabase } from './supabase'
import Login from './pages/Login'
import Questoes from './pages/Questoes'
import Simulados from './pages/Simulados'
import Simulado from './pages/Simulado'
import Importar from './pages/Importar'
import Crivo from './pages/Crivo'

export default function App() {
  const [sessao, setSessao] = useState(undefined)

  useEffect(() => {
    if (!configurado) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configurado) {
    return (
      <main className="centro">
        <h1>L-Bank</h1>
        <p>Falta configurar o Supabase: crie o arquivo <code>.env</code> a partir do <code>.env.example</code>.</p>
      </main>
    )
  }
  if (sessao === undefined) return <main className="centro">Carregando…</main>
  if (!sessao) return <Login />

  return (
    <>
      <header className="topo">
        <strong>L-Bank</strong>
        <nav>
          <NavLink to="/questoes">Questões</NavLink>
          <NavLink to="/simulados">Simulados</NavLink>
          <NavLink to="/importar">Importar e crivo</NavLink>
        </nav>
        <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>
      <main>
        <Routes>
          <Route path="/questoes" element={<Questoes />} />
          <Route path="/simulados" element={<Simulados />} />
          <Route path="/simulados/:id" element={<Simulado />} />
          <Route path="/importar" element={<Importar />} />
          <Route path="/crivo/:provaId" element={<Crivo />} />
          <Route path="*" element={<Navigate to="/questoes" replace />} />
        </Routes>
      </main>
    </>
  )
}
