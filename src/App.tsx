import { useEffect, useState } from 'react'
import { ensureSeeded } from './db'
import { Home } from './screens/Home'
import { Training } from './screens/Training'
import { Settings } from './screens/Settings'
import { MapScreen } from './screens/MapScreen'
import { Battle } from './screens/Battle'
import { Collection } from './screens/Collection'
import { PlacementTest } from './screens/PlacementTest'
import { TabBar, type Tab } from './components/TabBar'

type Screen =
  | { name: 'home' }
  | { name: 'collection' }
  | { name: 'settings' }
  | { name: 'map'; reveal?: number }
  | { name: 'training' }
  | { name: 'placement' }
  | { name: 'battle'; islandId: number }

export default function App() {
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })

  useEffect(() => {
    ensureSeeded().then(() => setReady(true))
    // Просим браузер не очищать хранилище без спроса
    void navigator.storage?.persist?.()
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  const go = (s: Screen) => setScreen(s)
  const home = () => go({ name: 'home' })
  const train = () => go({ name: 'training' })
  const map = (reveal?: number) => go({ name: 'map', reveal })

  if (!ready) return <p className="p-8 text-center">Раскладываю карту…</p>

  switch (screen.name) {
    case 'training':
      return <Training onExit={home} />
    case 'placement':
      return <PlacementTest onExit={home} />
    case 'battle':
      return <Battle key={screen.islandId} islandId={screen.islandId} onExit={map} onTrain={train} />
  }

  const tab: Tab = screen.name
  return (
    <>
      {screen.name === 'home' && (
        <Home onTrain={train} onMap={() => map()} onPlacement={() => go({ name: 'placement' })} />
      )}
      {screen.name === 'map' && (
        <MapScreen onBattle={(islandId) => go({ name: 'battle', islandId })} revealIslandId={screen.reveal} />
      )}
      {screen.name === 'collection' && <Collection />}
      {screen.name === 'settings' && <Settings onPlacement={() => go({ name: 'placement' })} />}
      <TabBar active={tab} onChange={(t) => (t === 'map' ? map() : go({ name: t }))} />
    </>
  )
}
