import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configurado = Boolean(url && key)
export const supabase = configurado ? createClient(url, key) : null

// Gera links temporários para arquivos privados do Storage
export async function linksAssinados(bucket, caminhos) {
  if (!caminhos?.length) return []
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(caminhos, 60 * 60)
  if (error) throw error
  return data.map((d) => d.signedUrl)
}
