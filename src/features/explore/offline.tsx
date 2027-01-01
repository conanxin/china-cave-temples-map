import { createRoot } from 'react-dom/client'
import ExploreWorkspace from './ExploreWorkspace'
import { pilotFrom } from './evidenceLayers'

const pilot = pilotFrom(JSON.parse(document.getElementById('pilot')!.textContent!))
if (!location.hash) history.replaceState(null, '', '#/explore/courts')
createRoot(document.getElementById('root')!).render(<ExploreWorkspace pilot={pilot} />)
