import { Routes, Route, Navigate } from 'react-router'
import { lazy } from 'react'
import { Shell } from '../components/Shell'
import { ActionLink, Screen } from '../components/Screen'
import { Explore } from '../features/explore/Explore'
import { CreationFlow } from '../features/treasures/CreationFlow'
import { Details } from '../features/treasures/Details'
import { Claim, DiscoverySuccess, PublishConfirmation } from '../features/discovery/Claim'
import { Archive, Profile, MyTreasures, Auth, Moderation } from '../features/profile/AccountScreens'
const AuthCallback = lazy(() => import('../features/live/LiveAccount').then(m => ({ default: m.AuthCallback })))
const Activate = lazy(() => import('../features/live/ManualActivation').then(m => ({ default: m.Activate })))
const LiveAuth = lazy(() => import('../features/live/LiveAccount').then(m => ({ default: m.LiveAuth })))
const LiveModeration = lazy(() => import('../features/live/LiveAccount').then(m => ({ default: m.LiveModeration })))
const LiveProfile = lazy(() => import('../features/live/LiveAccount').then(m => ({ default: m.LiveProfile })))
const Membership = lazy(() => import('../features/live/LiveAccount').then(m => ({ default: m.Membership })))
const LiveArchive = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LiveArchive })))
const LiveClaim = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LiveClaim })))
const LiveCreation = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LiveCreation })))
const LiveMyTreasures = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LiveMyTreasures })))
const LivePublication = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LivePublication })))
const LiveReport = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LiveReport })))
const LiveSuccess = lazy(() => import('../features/live/LiveTreasures').then(m => ({ default: m.LiveSuccess })))

export function App({ live }: { live: boolean }) {
  return <Routes><Route element={<Shell />}>
    <Route index element={<Navigate to="/explore" replace />} />
    <Route path="explore" element={<Explore />} />
    <Route path="explore/list" element={<Explore list />} />
    <Route path="treasures/:id" element={<Details reportContent={live ? <LiveReport /> : undefined} />} />
    <Route path="hide/*" element={live ? <LiveCreation /> : <CreationFlow />} />
    <Route path="publish-confirmation" element={live ? <LivePublication /> : <PublishConfirmation />} />
    <Route path="claim/:id" element={live ? <LiveClaim /> : <Claim />} />
    <Route path="discovery/success" element={live ? <LiveSuccess /> : <DiscoverySuccess />} />
    <Route path="archive" element={live ? <LiveArchive /> : <Archive />} />
    <Route path="profile" element={live ? <LiveProfile /> : <Profile />} />
    <Route path="my-treasures" element={live ? <LiveMyTreasures /> : <MyTreasures />} />
    <Route path="moderation" element={live ? <LiveModeration /> : <Moderation />} />
    <Route path="auth" element={live ? <LiveAuth /> : <Auth />} />
    {live && <Route path="auth/callback" element={<AuthCallback />} />}
    {live && <Route path="auth/activate" element={<Activate />} />}
    {live && <Route path="membership" element={<Membership />} />}
    <Route path="*" element={<Screen title="Page not found"><p>This page is unavailable.</p><ActionLink to="/explore">Return to explore</ActionLink></Screen>} />
  </Route></Routes>
}
