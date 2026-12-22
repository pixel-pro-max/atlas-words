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
import { GrammarPath } from './screens/GrammarPath'
import { GrammarLesson } from './screens/GrammarLesson'
import { Journal, JournalWriter } from './screens/Journal'

type Screen =
  | { name: 'home' }
  | { name: 'collection' }
  | { name: 'settings' }
  | { name: 'map'; reveal?: number }
  | { name: 'training' }
  | { name: 'placement' }
  | { name: 'battle'; islandId: number }
  | { name: 'grammar' }
  | { name: 'lesson'; lessonId: number }
  | { name: 'review' }
  | { name: 'journal' }
  | { name: 'write' }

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
  const grammar = () => go({ name: 'grammar' })

  if (!ready) return <p className="p-8 text-center">Раскладываю карту…</p>

  switch (screen.name) {
    case 'training':
      return <Training onExit={home} />
    case 'placement':
      return <PlacementTest onExit={home} />
    case 'battle':
      return <Battle key={screen.islandId} islandId={screen.islandId} onExit={map} onTrain={train} />
    case 'lesson':
      return (
        <GrammarLesson
          key={screen.lessonId}
          mode="lesson"
          lessonId={screen.lessonId}
          onExit={grammar}
          onLesson={(lessonId) => go({ name: 'lesson', lessonId })}
        />
      )
    case 'review':
      return <GrammarLesson mode="review" onExit={grammar} />
    case 'write':
      return <JournalWriter onExit={() => go({ name: 'journal' })} />
  }

  const tab: Tab | null = screen.name === 'settings' ? null : screen.name
  return (
    <>
      {screen.name === 'home' && (
        <Home
          onTrain={train}
          onMap={() => map()}
          onPlacement={() => go({ name: 'placement' })}
          onSettings={() => go({ name: 'settings' })}
          onQuest={(q) => go(q === 'cards' ? { name: 'training' } : q === 'grammar' ? { name: 'grammar' } : { name: 'write' })}
        />
      )}
      {screen.name === 'map' && (
        <MapScreen onBattle={(islandId) => go({ name: 'battle', islandId })} revealIslandId={screen.reveal} />
      )}
      {screen.name === 'grammar' && <GrammarPath onLesson={(lessonId) => go({ name: 'lesson', lessonId })} onReview={() => go({ name: 'review' })} />}
      {screen.name === 'journal' && <Journal onWrite={() => go({ name: 'write' })} onTrain={train} />}
      {screen.name === 'collection' && <Collection />}
      {screen.name === 'settings' && <Settings onPlacement={() => go({ name: 'placement' })} onBack={home} />}
      <TabBar active={tab} onChange={(t) => (t === 'map' ? map() : go({ name: t }))} />
    </>
  )
}
