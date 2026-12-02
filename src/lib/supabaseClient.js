import { createClient } from '@supabase/supabase-js'
import { demoClient } from './demoClient'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// `?demo` only works in dev (npm run dev); production builds drop it.
const useDemo = import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo')

export const supabase = useDemo ? demoClient : createClient(supabaseUrl, supabaseAnonKey)
