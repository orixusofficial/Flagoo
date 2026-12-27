import { initializePlaygama } from './playgama'

async function start() {
  await initializePlaygama()
  const [{ StrictMode }, { createRoot }, { default: App }] = await Promise.all([
    import('react'), import('react-dom/client'), import('./App'),
  ])

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void start()
