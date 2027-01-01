import { Routes, Route, Navigate } from 'react-router'
import { Shell } from '../components/Shell'
import { Explore } from '../features/explore/Explore'
import { Details, Hide, LocationSelection, Review, Claim, Success, Archive, Profile, MyTreasures, Moderation, Auth, NotFound } from '../features/screens/Screens'

export function App() {
  return <Routes><Route element={<Shell />}>
    <Route index element={<Navigate to="/explore" replace />} />
    <Route path="explore" element={<Explore />} />
    <Route path="explore/list" element={<Explore list />} />
    <Route path="treasures/:id" element={<Details />} />
    <Route path="hide" element={<Hide />} />
    <Route path="hide/location" element={<LocationSelection />} />
    <Route path="hide/review" element={<Review />} />
    <Route path="publish-confirmation" element={<Success published />} />
    <Route path="claim/:id" element={<Claim />} />
    <Route path="discovery/success" element={<Success />} />
    <Route path="archive" element={<Archive />} />
    <Route path="profile" element={<Profile />} />
    <Route path="my-treasures" element={<MyTreasures />} />
    <Route path="moderation" element={<Moderation />} />
    <Route path="auth" element={<Auth />} />
    <Route path="*" element={<NotFound />} />
  </Route></Routes>
}
