<template>
  <!-- Open, its right edge is dragged to resize it. -->
  <aside
    class="sticky top-0 h-dvh shrink-0 flex-col gap-5 border-r border-line bg-side py-6"
    :class="[
      expanded ? 'px-4' : 'w-[72px] px-3',
      resizing
        ? 'cursor-col-resize select-none'
        : 'transition-[width] duration-(--dur-slow) ease-out-soft',
    ]"
    :style="expanded ? { width: `${width}px` } : undefined"
  >
    <div class="flex items-center gap-2.5 px-2.5">
      <RouterLink
        :to="{ name: 'Home' }"
        class="flex items-center gap-2.5"
        :title="t('nav.home')"
      >
        <AppLogo :size="28" />
        <span class="text-display text-[19px] font-bold" :class="labelClass"
          >Castify</span
        >
      </RouterLink>
    </div>

    <nav
      class="-mx-1 flex max-h-[62%] shrink-0 flex-col gap-0.5 overflow-y-auto overscroll-contain px-1 [scrollbar-width:none]"
      :aria-label="t('nav.main')"
    >
      <div v-for="item in visibleItems" :key="item.name" class="relative">
        <RouterLink
          :to="{ name: item.name }"
          class="group relative flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors"
          :class="[
            isActive(item)
              ? 'bg-surface-2 font-semibold text-fg'
              : 'font-medium text-muted hover:bg-surface-2/60 hover:text-fg',
            showChevron(item) ? 'pr-10' : '',
          ]"
          :title="t(item.label)"
        >
          <AppIcon
            :name="item.icon"
            :size="18"
            :class="isActive(item) ? 'text-accent' : ''"
          />
          <span :class="labelClass">{{ t(item.label) }}</span>
          <span
            v-if="item.name === 'Queue' && pending"
            class="tabular flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold"
            :class="[
              expanded
                ? 'static ml-auto'
                : 'absolute top-0.5 right-0.5 h-4 min-w-4 px-1 text-[10px]',
              queuePaused
                ? 'bg-surface-2 text-muted'
                : 'bg-accent text-on-accent',
            ]"
            :title="
              queueFocus
                ? t('queue.focusTitle')
                : queuePaused
                  ? t('queue.pausedTitle')
                  : undefined
            "
            >{{ pending }}</span
          >
          <span
            v-if="item.name === 'Maintenance' && maintenanceBadge"
            class="tabular flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-on-accent"
            :class="
              expanded
                ? 'static ml-auto'
                : 'absolute top-0.5 right-0.5 h-4 min-w-4 px-1 text-[10px]'
            "
            >{{ maintenanceBadge }}</span
          >
        </RouterLink>
        <button
          v-if="showChevron(item)"
          type="button"
          class="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-fg"
          :aria-label="t('maintenance.sectionsNav')"
          :aria-expanded="showSubEntries"
          @click="maintenanceOpen = !maintenanceOpen"
        >
          <AppIcon
            :name="showSubEntries ? 'chevron-up' : 'chevron-down'"
            :size="14"
          />
        </button>
        <ul
          v-if="item.name === 'Maintenance' && showSubEntries"
          class="mt-0.5 ml-5 flex flex-col gap-0.5 border-l border-line pl-2"
          :aria-label="t('maintenance.sectionsNav')"
        >
          <li v-for="section in subEntries" :key="section.id">
            <RouterLink
              :to="{ name: 'Maintenance', hash: '#' + section.id }"
              :data-subentry="section.id"
              :aria-current="isSubActive(section.id) ? 'location' : undefined"
              class="flex h-8 items-center gap-2 rounded-control px-3 text-[13px] transition-colors"
              :class="
                isSubActive(section.id)
                  ? 'bg-surface-2 font-semibold text-fg'
                  : 'font-medium text-muted hover:bg-surface-2/60 hover:text-fg'
              "
            >
              <span class="min-w-0 flex-1 truncate">{{
                t(section.labelKey)
              }}</span>
              <span
                v-if="busySections.has(section.id)"
                data-dot
                class="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                role="img"
                :aria-label="t('maintenance.sectionBusy')"
                :title="t('maintenance.sectionBusy')"
              ></span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </nav>

    <!-- Your playlists, as on Spotify: the one part that scrolls, so the
         pages above and the account below always stay in reach. Narrow
         (tablet, or collapsed) it keeps the covers, named on hover. -->
    <section
      class="-mx-1 flex min-h-0 flex-1 flex-col border-t border-line pt-4"
      :aria-label="t('nav.playlists')"
    >
      <div
        class="flex items-center gap-1 px-3 pb-2"
        :class="expanded ? 'justify-between' : 'justify-center'"
      >
        <RouterLink
          :to="{ name: 'Library', params: { tab: 'playlists' } }"
          class="eyebrow hover:text-fg"
          :class="labelClass"
          >{{ t('nav.playlists') }}</RouterLink
        >
        <button
          type="button"
          class="press transition-press flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg"
          :title="t('playlists.create')"
          :aria-label="t('playlists.create')"
          @click="playlistActions.openCreate()"
        >
          <AppIcon name="plus" :size="18" />
        </button>
      </div>
      <div
        class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain px-1 pb-2 [scrollbar-width:thin]"
      >
        <RouterLink
          v-for="playlist in navPlaylists"
          :key="playlist.key"
          :to="{ name: 'Playlist', query: { name: playlist.name } }"
          class="flex h-12 shrink-0 items-center gap-2.5 rounded-control px-2 transition-colors"
          :class="[
            rowAlign,
            dropTarget === playlist.key
              ? 'bg-accent/15 ring-2 ring-accent ring-inset'
              : isOpen(playlist)
                ? 'bg-surface-2'
                : 'hover:bg-surface-2/60',
          ]"
          :title="playlist.title"
          :aria-current="isOpen(playlist) ? 'page' : undefined"
          @dragover="onDragOver($event, playlist)"
          @dragleave="onDragLeave(playlist)"
          @drop="onDrop($event, playlist)"
        >
          <CoverArt
            :thumb="150"
            :src="playlist.cover"
            :covers="playlist.covers"
            :name="playlist.title"
            rounded="rounded-[7px]"
            :letter-size="13"
            :icon-size="16"
            :icon="playlist.liked ? 'heart' : 'playlist'"
            :symbol="playlist.liked"
            class="size-9 shrink-0"
          />
          <span class="min-w-0 flex-col" :class="labelFlex">
            <span
              class="truncate text-[13px] font-medium"
              :class="isPlaying(playlist) ? 'text-accent' : 'text-fg-2'"
              >{{ playlist.title }}</span
            >
            <span class="truncate text-[11px] text-faint">{{
              playlist.shared
                ? playlist.owner
                : t('common.tracks', { count: itemTrackCount(playlist) })
            }}</span>
          </span>
          <!-- Its own visibility class: the label's (inline, truncated)
               clipped the bars down to a single jittering one. -->
          <EqBars
            v-if="isPlaying(playlist)"
            :size="12"
            :playing="player.isAdvancing?.value !== false"
            class="mr-1 shrink-0"
            :class="markClass('bars')"
          />
          <span
            v-else-if="playlist.isNew"
            class="mr-1 size-2 shrink-0 rounded-full bg-accent"
            :class="markClass('dot')"
            :title="t('sharing.new')"
          />
        </RouterLink>
      </div>
    </section>

    <div class="flex shrink-0 flex-col gap-0.5">
      <a
        v-if="update?.update_available"
        :href="update.release_url"
        target="_blank"
        rel="noopener"
        class="mb-2 flex items-center gap-2.5 rounded-control bg-accent/12 px-3 py-2 text-[13px] font-semibold text-accent"
        :title="t('nav.updateAvailable', { version: update.latest_version })"
      >
        <AppIcon name="sparkle" :size="17" />
        <span :class="labelClass">{{
          t('nav.updateAvailable', { version: update.latest_version })
        }}</span>
      </a>
      <!-- The admin panel: the server, its users and what they play. -->
      <RouterLink
        v-if="auth.isAdmin.value"
        :to="{ name: 'Admin' }"
        class="flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors"
        :class="
          route.name === 'Admin'
            ? 'bg-surface-2 font-semibold text-fg'
            : 'font-medium text-muted hover:bg-surface-2/60 hover:text-fg'
        "
        :title="t('nav.admin')"
      >
        <AppIcon
          name="shield"
          :size="18"
          :class="route.name === 'Admin' ? 'text-accent' : ''"
        />
        <span :class="labelClass">{{ t('nav.admin') }}</span>
      </RouterLink>
      <RouterLink
        :to="{ name: 'Settings' }"
        class="flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors"
        :class="
          route.name === 'Settings'
            ? 'bg-surface-2 font-semibold text-fg'
            : 'font-medium text-muted hover:bg-surface-2/60 hover:text-fg'
        "
        :title="t('nav.settings')"
      >
        <AppIcon
          name="settings"
          :size="18"
          :class="route.name === 'Settings' ? 'text-accent' : ''"
        />
        <span :class="labelClass">{{ t('nav.settings') }}</span>
      </RouterLink>
      <button
        v-if="auth.user.value && !auth.authDisabled.value"
        type="button"
        class="flex h-10 items-center gap-3 rounded-control px-3 text-left text-sm font-medium text-muted transition-colors hover:bg-surface-2/60 hover:text-fg"
        :title="t('nav.signOutAs', { name: auth.user.value.username })"
        @click="auth.signOut"
      >
        <AppIcon name="log-out" :size="18" />
        <span :class="labelClass">{{ t('nav.signOut') }}</span>
        <span
          class="truncate text-[12px] text-faint"
          :class="expanded ? 'inline' : 'hidden'"
          >{{ auth.user.value.username }}</span
        >
      </button>
      <button
        type="button"
        class="flex h-10 items-center gap-3 rounded-control px-3 text-left text-sm font-medium text-faint transition-colors hover:bg-surface-2/60 hover:text-fg"
        :title="expanded ? t('nav.collapse') : t('nav.expand')"
        :aria-expanded="expanded"
        @click="toggle"
      >
        <AppIcon name="panel-left" :size="18" />
        <span :class="labelClass">{{ t('nav.collapse') }}</span>
      </button>
      <p
        v-if="version"
        class="tabular px-3 pt-2 text-[11px] text-faint"
        :class="labelClass"
      >
        Castify {{ version }}
      </p>
    </div>

    <!-- The right edge: dragged (or moved with the arrow keys) to resize
         the open sidebar; a double click puts the default width back, and
         dragging it most of the way in folds the sidebar to icons. -->
    <div
      v-if="expanded"
      role="separator"
      aria-orientation="vertical"
      tabindex="0"
      :aria-label="t('nav.resize')"
      :aria-valuenow="width"
      :aria-valuemin="SIDEBAR_MIN"
      :aria-valuemax="maxWidth"
      :title="t('nav.resizeHint')"
      data-sidebar-grip
      class="group absolute inset-y-0 -right-px z-30 flex w-2 cursor-col-resize touch-none justify-end outline-none"
      @pointerdown="startResize"
      @dblclick="storedWidth = SIDEBAR_DEFAULT"
      @keydown.left.prevent="nudge(-SIDEBAR_STEP)"
      @keydown.right.prevent="nudge(SIDEBAR_STEP)"
      @keydown.home.prevent="storedWidth = SIDEBAR_MIN"
      @keydown.end.prevent="storedWidth = maxWidth"
    >
      <span
        class="h-full w-0.5 transition-colors duration-(--dur-fast) ease-out-soft group-hover:bg-accent/60 group-focus-visible:bg-accent"
        :class="resizing ? 'bg-accent' : ''"
      />
    </div>
  </aside>
</template>

<script setup>
import { useJamSheet } from '/src/model/jamSheet'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useLocalStorage, useMediaQuery, useWindowSize } from '@vueuse/core'
import AppIcon from '../ui/AppIcon.vue'
import AppLogo from '../ui/AppLogo.vue'
import CoverArt from '../ui/CoverArt.vue'
import EqBars from '../ui/EqBars.vue'
import { useI18n } from '/src/i18n'
import { itemTrackCount } from '/src/lib/library'
import { useAuth } from '/src/model/auth'
import { useLibrary } from '/src/model/library'
import { useMaintenance } from '/src/model/maintenance'
import { SECTIONS, busySectionIds } from '/src/model/maintenanceSections'
import { useQueuePause } from '/src/model/queuePause'
import { useUpdateCheck } from '/src/model/updateCheck'
import { usePendingCount } from './navState'
import {
  SIDEBAR_COLLAPSE_AT,
  SIDEBAR_DEFAULT,
  SIDEBAR_MIN,
  SIDEBAR_STEP,
  clampSidebarWidth,
  sidebarMax,
} from './sidebarWidth'
import { usePlaylistActions } from '/src/model/playlistActions'
import { isSongDrag, readDragSongs } from '/src/lib/dragSongs'
import { useMyPlaylists } from '/src/model/myPlaylists'
import { usePlayer } from '/src/model/player'

const { t } = useI18n()
const playlistActions = usePlaylistActions()
const route = useRoute()
const jamSheet = useJamSheet()
const library = useLibrary()
const myPlaylists = useMyPlaylists()
const auth = useAuth()
const player = usePlayer()
const pending = usePendingCount()
// The one shared copy of the page's state: it polls only while an admin is
// signed in, so reading it for the dots starts nothing new.
const { badge: maintenanceBadge, view: maintenanceView } = useMaintenance()
const { paused: queuePaused, focus: queueFocus } = useQueuePause()
const update = useUpdateCheck().status
const collapsed = useLocalStorage('downtify-sidebar-collapsed', false)
const maintenanceOpen = useLocalStorage(
  'downtify-sidebar-maintenance-open',
  false
)
// Below 1280px the sidebar starts as icons only. Its own button there
// opens it, and that choice is kept apart from the wide-window one.
const wide = useMediaQuery('(min-width: 1280px)')
const openNarrow = useLocalStorage('downtify-sidebar-open-narrow', false)
const expanded = computed(() =>
  wide.value ? !collapsed.value : openNarrow.value
)
function toggle() {
  if (wide.value) collapsed.value = !collapsed.value
  else openNarrow.value = !openNarrow.value
}

// The open sidebar's width, dragged from its right edge and kept in this
// browser. The window decides how wide it may get.
const storedWidth = useLocalStorage('downtify-sidebar-width', SIDEBAR_DEFAULT)
const { width: viewport } = useWindowSize()
const maxWidth = computed(() => sidebarMax(viewport.value))
const width = computed(() =>
  clampSidebarWidth(storedWidth.value, viewport.value)
)
const resizing = ref(false)

function setWidth(next) {
  storedWidth.value = clampSidebarWidth(next, viewport.value)
}

function nudge(delta) {
  setWidth(width.value + delta)
}

function startResize(event) {
  if (event.button !== 0) return
  // No text selection on the page while the edge moves.
  event.preventDefault()
  const grip = event.currentTarget
  const startX = event.clientX
  const from = width.value
  resizing.value = true
  grip.setPointerCapture?.(event.pointerId)
  const stop = () => {
    resizing.value = false
    grip.removeEventListener('pointermove', move)
    grip.removeEventListener('pointerup', stop)
    grip.removeEventListener('pointercancel', stop)
  }
  function move(e) {
    const next = from + e.clientX - startX
    if (next < SIDEBAR_COLLAPSE_AT) {
      // Dragged most of the way in: fold it to icons, and keep the width
      // it had for when it opens again.
      stop()
      storedWidth.value = from
      toggle()
      return
    }
    setWidth(next)
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('pointerup', stop)
  grip.addEventListener('pointercancel', stop)
}

const version = computed(() => {
  const v = localStorage.getItem('version')
  return v && v !== '0.0.0' ? v : ''
})

const items = [
  { name: 'Home', icon: 'home', label: 'nav.home' },
  {
    name: 'Search',
    icon: 'search',
    label: 'nav.search',
    match: ['Link', 'TopSongs'],
  },
  {
    name: 'Library',
    icon: 'library',
    label: 'nav.library',
    match: ['Album', 'Artist', 'Playlist'],
  },
  { name: 'Queue', icon: 'download', label: 'nav.queue' },
  { name: 'Maintenance', icon: 'gauge', label: 'nav.maintenance', admin: true },
  { name: 'Jam', icon: 'users', label: 'nav.jam' },
  {
    name: 'Discover',
    icon: 'sparkle',
    label: 'nav.discover',
    match: ['FinderBrowse'],
  },
  {
    name: 'Stats',
    icon: 'chart-column',
    label: 'nav.stats',
    match: ['StatsYear'],
  },
  {
    name: 'Monitor',
    icon: 'radar',
    label: 'nav.monitor',
    match: ['MonitorWatch'],
  },
  { name: 'Charts', icon: 'trending', label: 'nav.charts' },
]

// Maintenance is the admins' page.
const visibleItems = computed(() =>
  items.filter((item) => !item.admin || auth.isAdmin.value)
)

function isActive(item) {
  // The Jam is a sheet, not a page: lit while it is open.
  if (item.name === 'Jam') return jamSheet.open.value
  return route.name === item.name || (item.match || []).includes(route.name)
}

// The Maintenance sections, folder-style under its item: for admins, where
// labels show, and on the page itself or once the user unfolds them.
const subEntries = SECTIONS.filter((section) => section.subEntry)
const showSubEntries = computed(
  () =>
    auth.isAdmin.value &&
    expanded.value &&
    (route.name === 'Maintenance' || maintenanceOpen.value)
)
// The chevron only matters elsewhere: on the page the list is always open.
const showChevron = (item) =>
  item.name === 'Maintenance' && expanded.value && route.name !== 'Maintenance'
const busySections = computed(() => busySectionIds(maintenanceView.value))
const isSubActive = (id) =>
  route.name === 'Maintenance' && route.hash === '#' + id

const labelClass = computed(() =>
  expanded.value ? 'inline flex-1 truncate' : 'hidden'
)
// The mark at the end of a playlist row, shown with the labels but in
// its own display (the label's inline/truncate clipped it): the playing
// bars are a flex row, the "new" dot a block. Full class names, so
// Tailwind sees them.
const MARK_DISPLAY = {
  bars: 'inline-flex',
  dot: 'block',
}
function markClass(kind) {
  return expanded.value ? MARK_DISPLAY[kind] : 'hidden'
}
// A playlist row's title block, and its alignment: centred on the cover
// while the bar is narrow.
const labelFlex = computed(() => (expanded.value ? 'flex flex-1' : 'hidden'))
const rowAlign = computed(() =>
  expanded.value ? 'justify-start' : 'justify-center'
)

function isOpen(playlist) {
  return route.name === 'Playlist' && route.query.name === playlist.name
}

function isPlaying(playlist) {
  const ctx = player.context.value
  return (
    player.isPlaying?.value !== false &&
    ctx?.type === 'playlist' &&
    ctx?.title === playlist.title
  )
}

// Songs dragged from a list are dropped on a playlist here, as on
// Spotify: library files go in at once, the rest download first.
const dropTarget = ref('')

function onDragOver(event, playlist) {
  if (!playlist.canEditTracks || !isSongDrag(event)) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
  dropTarget.value = playlist.key
}

function onDragLeave(playlist) {
  if (dropTarget.value === playlist.key) dropTarget.value = ''
}

async function onDrop(event, playlist) {
  dropTarget.value = ''
  if (!playlist.canEditTracks) return
  const dropped = readDragSongs(event)
  if (!dropped) return
  event.preventDefault()
  await playlistActions.addDropped(playlist, dropped)
}

// Every playlist of the user's own (an admin may open everyone's, but
// "See all" is where those are; watched ones included), liked songs
// first, then the newest; then what was shared with them (new ones
// first) and the public ones they follow.
const NAV_PLAYLISTS_MAX = 80
const navPlaylists = computed(() => {
  const own = [...myPlaylists.value]
    // An empty Library playlist stays listed: songs can be dropped on it;
    // so does a watch still downloading its first songs.
    .filter(
      (playlist) =>
        itemTrackCount(playlist) || playlist.manual || playlist.batch
    )
    .sort((a, b) => Number(b.liked) - Number(a.liked) || b.added - a.added)
  const shared = [
    ...library.sharedPlaylists.value,
    ...library.publicPlaylists.value.filter((playlist) => playlist.followed),
  ]
    .sort((a, b) => Number(b.isNew) - Number(a.isNew))
    .map((playlist) => ({ ...playlist, shared: true }))
  const seen = new Set()
  return [...own, ...shared]
    .filter((playlist) => !seen.has(playlist.key) && seen.add(playlist.key))
    .slice(0, NAV_PLAYLISTS_MAX)
})
</script>
