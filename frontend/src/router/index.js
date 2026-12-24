import { createWebHistory, createRouter } from 'vue-router'
import config from '/src/config'
import { useJamSheet } from '/src/model/jamSheet'
import { ADMIN_SECTIONS } from '/src/lib/auth'

const LIBRARY_TABS = 'tracks|albums|artists|playlists|videos'
const CHARTS_TABS = 'tracks|albums|artists|playlists'

// Exported for tests; the app uses the router below.
export const routes = [
  {
    // Lazy like the rest: importing it starts the signed-in app's data,
    // which a public page (a shared song) must never load.
    path: '/',
    name: 'Home',
    component: () => import('/src/views/HomeView.vue'),
  },
  {
    path: '/search/:query?',
    name: 'Search',
    component: () => import('/src/views/SearchView.vue'),
  },
  {
    // A "Made for you" mix from Home: 1-4, or "repeat" (On repeat).
    path: '/mix/:id',
    name: 'Mix',
    component: () => import('/src/views/MixView.vue'),
  },
  {
    // Listening together: start a Jam, or join one (?code= from a link).
    path: '/jam',
    name: 'Jam',
    component: () => import('/src/views/JamView.vue'),
  },
  {
    // A pasted Spotify / YouTube Music link, resolved before downloading.
    path: '/link',
    name: 'Link',
    component: () => import('/src/views/LinkView.vue'),
  },
  {
    // An artist's most popular songs, to pick from before downloading.
    path: '/link/top-songs',
    name: 'TopSongs',
    component: () => import('/src/views/TopSongsView.vue'),
  },
  {
    path: '/queue/:tab(active|queued|done|failed|missing|all)?',
    name: 'Queue',
    // Switching tabs keeps the page (and the mounted queue list).
    meta: { viewKey: 'queue' },
    component: () => import('/src/views/QueueView.vue'),
  },
  {
    // Heavy library jobs: what runs, what waits, and the memory they
    // share (admins).
    path: '/maintenance',
    name: 'Maintenance',
    component: () => import('/src/views/MaintenanceView.vue'),
  },
  {
    // The old maintenance pages, now sections of Maintenance: each opens
    // its own section (here the Library upgrade). Kept above the Library
    // route, names unchanged.
    path: '/library/upgrade',
    name: 'Upgrade',
    redirect: { name: 'Maintenance', hash: '#library-upgrade' },
  },
  {
    // The Low-bitrate report's section.
    path: '/library/low-bitrate',
    name: 'LowBitrate',
    redirect: { name: 'Maintenance', hash: '#low-bitrate' },
  },
  {
    // The YouTube upgrade's section.
    path: '/library/youtube-upgrade',
    name: 'YoutubeUpgrade',
    redirect: { name: 'Maintenance', hash: '#youtube-upgrade' },
  },
  {
    path: `/library/:tab(${LIBRARY_TABS})?`,
    name: 'Library',
    component: () => import('/src/views/LibraryView.vue'),
  },
  {
    // Library storage and usage (admins): size, growth, downloads and
    // what could be cleaned up.
    path: '/library/storage',
    name: 'Storage',
    component: () => import('/src/views/StorageView.vue'),
  },
  {
    // The music trash (admins, when the server has it on): songs kept
    // for a while after leaving the library, restorable until then.
    path: '/library/trash',
    name: 'Trash',
    component: () => import('/src/views/TrashView.vue'),
  },
  {
    // What is saved on this device for offline listening; opens with no
    // connection (see model/offline.js).
    path: '/library/offline',
    name: 'Offline',
    component: () => import('/src/views/OfflineView.vue'),
  },
  {
    path: '/library/album',
    name: 'Album',
    component: () => import('/src/views/AlbumView.vue'),
  },
  {
    path: '/library/artist',
    name: 'Artist',
    component: () => import('/src/views/ArtistView.vue'),
  },
  {
    path: '/library/playlist',
    name: 'Playlist',
    component: () => import('/src/views/PlaylistView.vue'),
  },
  {
    // One watch: its activity, storage and the songs it brought in.
    path: '/monitor/watch/:id(\\d+)',
    name: 'MonitorWatch',
    component: () => import('/src/views/WatchView.vue'),
  },
  {
    path: '/monitor/:tab(playlists|artists|wanted)?',
    name: 'Monitor',
    // Switching tabs keeps the page (and what was typed in it).
    meta: { viewKey: 'monitor' },
    component: () => import('/src/views/MonitorView.vue'),
  },
  {
    // Discover and the Finder on one page: the Finder's search box on top,
    // Discover's suggestions below - or, while a search is on (`?q=`), what
    // the Finder found (see DiscoverHubView).
    path: '/discover',
    name: 'Discover',
    component: () => import('/src/views/DiscoverHubView.vue'),
  },
  {
    // What a Finder result opens: artist, albums and one album's tracks
    // side by side (`?artist=&album=&track=`, Deezer ids). A page of its
    // own, the columns need its whole height. One path, so moving between
    // artists doesn't remount the page.
    path: '/discover/finder/browse',
    name: 'FinderBrowse',
    component: () => import('/src/views/FinderBrowseView.vue'),
  },
  {
    // The signed-in account's own listening and download stats.
    path: '/stats',
    name: 'Stats',
    component: () => import('/src/views/StatsView.vue'),
  },
  {
    // Your year in music: one calendar year of the account's plays, with
    // a share image. Opened from the cards on Stats.
    path: '/stats/year/:year',
    name: 'StatsYear',
    component: () => import('/src/views/YearRecapView.vue'),
  },
  {
    // Deezer's own "what's trending" chart: tracks, albums, artists and
    // playlists, one tab each.
    path: `/charts/:tab(${CHARTS_TABS})?`,
    name: 'Charts',
    component: () => import('/src/views/ChartsView.vue'),
  },
  {
    // The Doctor moved from Settings to its Maintenance section.
    path: '/settings/doctor',
    redirect: { name: 'Maintenance', hash: '#doctor' },
  },
  {
    path: '/admin/doctor',
    redirect: { name: 'Maintenance', hash: '#doctor' },
  },
  {
    path: '/settings/:section?',
    name: 'Settings',
    component: () => import('/src/views/SettingsView.vue'),
    props: { scope: 'personal' },
    // The server's settings moved to the admin panel: older links to
    // them (bookmarks, notes, the docs) land there.
    beforeEnter: (to) =>
      ADMIN_SECTIONS.includes(String(to.params.section || ''))
        ? { name: 'Admin', params: { section: to.params.section } }
        : true,
  },
  {
    // The admin panel: an overview of the server and its listening, then
    // every setting that is the server's rather than one person's.
    path: '/admin/:section?',
    name: 'Admin',
    component: () => import('/src/views/SettingsView.vue'),
    props: { scope: 'admin' },
  },
  // 2.x paths, kept so bookmarks and the PWA start URL still work.
  {
    // A public song link: plays one song without signing in (see
    // downtify/song_link_routes.py). Drawn without the app around it.
    path: '/s/:token',
    name: 'SongShare',
    component: () => import('/src/views/SongShareView.vue'),
    meta: { public: true },
  },
  { path: '/download', redirect: { name: 'Queue' } },
  { path: '/player', redirect: { name: 'Home', query: { np: '1' } } },
  { path: '/:pathMatch(.*)*', redirect: { name: 'Home' } },
]

const router = createRouter({
  history: createWebHistory(config.BASEURL),
  routes,
  scrollBehavior(to, from, saved) {
    // Opening/closing Now playing (?np=1) mustn't move the page.
    if (to.path === from.path) return false
    return saved || { top: 0 }
  },
})

// The Jam is a sheet over the page, not a page: from inside the app,
// `/jam` (the nav's Jam entry, an invitation link clicked here) opens
// the sheet and stays put. Leaving for JamView and coming back unmounted
// the page and played its entrance again, as if it reloaded. A link
// opened directly still lands on JamView, which opens it over Home.
export function jamOverPage(to, from) {
  if (to.name !== 'Jam' || !from.matched.length) return true
  useJamSheet().openJamSheet(String(to.query.code || ''))
  return false
}

router.beforeEach(jamOverPage)

export default router
