import { Routes, Route, Navigate } from 'react-router'
import { Shell } from '../components/Shell'
import { ActionLink, Screen } from '../components/Screen'
import { Explore } from '../features/explore/Explore'
import { CreationFlow } from '../features/treasures/CreationFlow'
import { Details } from '../features/treasures/Details'
import { Claim, DiscoverySuccess, PublishConfirmation } from '../features/discovery/Claim'
import { Archive, Profile, MyTreasures, Auth, Moderation } from '../features/profile/AccountScreens'

export function App() {
  return <Routes><Route element={<Shell />}>
    <Route index element={<Navigate to="/explore" replace />} />
    <Route path="explore" element={<Explore />} />
    <Route path="explore/list" element={<Explore list />} />
    <Route path="treasures/:id" element={<Details />} />
    <Route path="hide/*" element={<CreationFlow />} />
    <Route path="publish-confirmation" element={<PublishConfirmation />} />
    <Route path="claim/:id" element={<Claim />} />
    <Route path="discovery/success" element={<DiscoverySuccess />} />
    <Route path="archive" element={<Archive />} />
    <Route path="profile" element={<Profile />} />
    <Route path="my-treasures" element={<MyTreasures />} />
    <Route path="moderation" element={<Moderation />} />
    <Route path="auth" element={<Auth />} />
    <Route path="*" element={<Screen title="Page not found"><p>This page is unavailable.</p><ActionLink to="/explore">Return to explore</ActionLink></Screen>} />
  </Route></Routes>
}
