import { lazyPage } from '../lib/lazyPage';

// Pages outside the daily path (Today, Jobs) load on first visit, so the
// first screen downloads less.
export const IndustriesPage = lazyPage(() => import('./IndustriesPage'));
export const IndustryPage = lazyPage(() => import('./IndustryPage'));
export const TrackerPage = lazyPage(() => import('./TrackerPage'));
export const ConnectExtensionPage = lazyPage(() => import('./ConnectExtensionPage'));
export const ReviewPage = lazyPage(() => import('./ReviewPage'));
export const CompanyPage = lazyPage(() => import('./CompanyPage'));
export const SponsorshipPage = lazyPage(() => import('./SponsorshipPage'));
export const InterviewPage = lazyPage(() => import('./InterviewPage'));
export const DebugPage = lazyPage(() => import('./DebugPage'));
export const AskPage = lazyPage(() => import('./AskPage'));
export const CommunityPage = lazyPage(() => import('./CommunityPage'));
export const NewPostPage = lazyPage(() => import('./NewPostPage'));
export const PostPage = lazyPage(() => import('./PostPage'));
export const ProfilePage = lazyPage(() => import('./ProfilePage'));
export const SettingsPage = lazyPage(() => import('./SettingsPage'));
export const WelcomePage = lazyPage(() => import('./WelcomePage'));
