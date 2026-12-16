import { createRoot } from 'react-dom/client'
import ExploreWorkspace from './ExploreWorkspace'
import { pilotFrom } from './evidenceLayers'

const pilot = pilotFrom(JSON.parse(document.getElementById('pilot')!.textContent!))
createRoot(document.getElementById('root')!).render(<ExploreWorkspace pilot={pilot} />)
