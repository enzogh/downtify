<template>
  <Teleport to="body">
    <Transition name="now-playing">
      <div
        v-if="nowPlaying.isOpen.value && track"
        class="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#07080b] text-white"
        role="dialog"
        aria-modal="true"
        :aria-label="t('player.nowPlaying')"
      >
        <!-- Backdrop: the artwork, blown up and blurred. Clipped, or what
             sticks out lets the whole view scroll. -->
        <div
          ref="backdrop"
          class="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          <div
            class="absolute inset-0 transition-colors duration-700"
            :style="{ backgroundColor: tint }"
          />
          <Transition name="np-backdrop">
            <img
              v-if="track.hasCover"
              :key="track.cover"
              :src="track.cover"
              alt=""
              class="absolute inset-0 size-full scale-125 object-cover opacity-55 blur-[90px] saturate-150"
            />
          </Transition>
          <!-- The song's music video (issue #680): the whole background,
               muted and in step with the song, faded in once it can play,
               under a dark veil so the cover and the lyrics stay readable.
               Cropped like a cover image, never letterboxed. -->
          <template v-if="videoURL">
            <MusicVideo
              :key="videoURL"
              :src="videoURL"
              :player="player"
              class="absolute max-w-none transition-opacity duration-(--dur-sheet) ease-out-soft"
              :class="[
                videoReady ? 'opacity-100' : 'opacity-0',
                videoPlacement ? '' : 'inset-0 object-cover',
              ]"
              :style="videoPlacementStyle"
              @ready="videoReady = true"
              @failed="onVideoFailed"
            />
            <div
              class="absolute inset-0 bg-black/55 transition-opacity duration-(--dur-sheet) ease-out-soft"
              :class="videoReady ? 'opacity-100' : 'opacity-0'"
            />
          </template>
          <div
            class="absolute inset-0 bg-gradient-to-b from-black/25 via-black/45 to-black/80"
          />
        </div>

        <div
          class="relative flex h-full flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:px-10 lg:pt-6 lg:pb-8"
        >
          <!-- Header -->
          <header class="relative z-10 flex h-12 shrink-0 items-center gap-3">
            <button
              ref="closeButton"
              type="button"
              class="flex size-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              :aria-label="t('player.closeNowPlaying')"
              @click="nowPlaying.close()"
            >
              <AppIcon name="chevron-down" :size="22" />
            </button>
            <component
              :is="contextRoute ? RouterLink : 'div'"
              :to="contextRoute || undefined"
              class="flex min-w-0 items-center gap-2 max-lg:flex-1 max-lg:justify-center"
              @click="contextRoute && nowPlaying.close()"
            >
              <CoverArt
                v-if="
                  context?.type === 'playlist' &&
                  (context.cover || context.covers?.length)
                "
                :src="context.cover || ''"
                :covers="context.covers || []"
                :name="context.title"
                rounded="rounded-[5px]"
                :letter-size="10"
                :icon-size="12"
                class="size-8 shrink-0"
              />
              <span class="flex min-w-0 flex-col">
                <span class="eyebrow !text-white/55">{{ contextLabel }}</span>
                <span class="max-w-full truncate text-sm font-semibold">{{
                  contextTitle
                }}</span>
              </span>
            </component>
            <!-- Wide screens: hide the Up next column, the words (or the
                 artwork) take the whole width (issue #679). -->
            <button
              v-if="canHideUpNext"
              type="button"
              class="ml-auto hidden size-10 shrink-0 items-center justify-center rounded-full bg-white/8 text-white/80 transition-colors duration-(--dur-fast) hover:bg-white/15 hover:text-white xl:flex"
              :aria-label="
                showUpNext ? t('player.hideUpNext') : t('player.showUpNext')
              "
              :title="
                showUpNext ? t('player.hideUpNext') : t('player.showUpNext')
              "
              :aria-pressed="!showUpNext"
              @click="showUpNext = !showUpNext"
            >
              <Transition name="swap" mode="out-in">
                <AppIcon
                  :key="showUpNext ? 'close' : 'open'"
                  :name="showUpNext ? 'panel-right-close' : 'panel-right-open'"
                  :size="20"
                />
              </Transition>
            </button>
            <div
              class="hidden gap-1 rounded-[12px] bg-white/8 p-1 lg:flex"
              :class="canHideUpNext ? 'ml-auto xl:ml-0' : 'ml-auto'"
              role="tablist"
            >
              <button
                v-for="tab in panels"
                :key="tab.id"
                type="button"
                role="tab"
                :aria-selected="panel === tab.id"
                class="flex h-9 items-center gap-2 rounded-[9px] px-3.5 text-[13px] transition-colors"
                :class="
                  panel === tab.id
                    ? 'bg-white/15 font-semibold text-white'
                    : 'font-medium text-white/65 hover:text-white'
                "
                @click="setPanel(tab.id)"
              >
                <AppIcon :name="tab.icon" :size="16" />{{ tab.label }}
              </button>
            </div>
            <UiMenu
              :items="trackMenu"
              :label="t('common.more')"
              class="lg:hidden"
            >
              <template #trigger>
                <button
                  type="button"
                  class="flex size-10 items-center justify-center rounded-full hover:bg-white/10"
                  :aria-label="t('common.more')"
                >
                  <AppIcon name="more" :size="22" />
                </button>
              </template>
            </UiMenu>
          </header>

          <!-- Body -->
          <div
            class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-6 overflow-hidden py-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-stretch lg:gap-10 lg:py-4"
            :class="
              sideUpNext
                ? 'xl:grid-cols-[auto_minmax(0,1fr)_minmax(220px,340px)] xl:gap-12'
                : 'xl:gap-16'
            "
          >
            <!-- Artwork + title (hidden on phones while a panel is open) -->
            <div
              class="now-playing-stage flex h-full min-h-0 w-full min-w-0 max-w-full flex-col justify-center gap-4 overflow-hidden lg:gap-5"
              :class="mobilePanel ? 'max-lg:hidden' : ''"
            >
              <!-- Covers stack in one grid cell, so the next one fades in
                   over the last instead of the view blinking empty. -->
              <div class="now-playing-cover mx-auto grid">
                <Transition name="np-cross">
                  <CoverArt
                    :key="trackKey"
                    :src="track.hasCover ? track.cover : ''"
                    :name="track.album || track.title"
                    rounded="rounded-[20px]"
                    :letter-size="140"
                    :icon-size="72"
                    class="aspect-square w-full min-h-0 min-w-0 [grid-area:1/1] transition-[scale] duration-500 ease-out-soft"
                    :class="
                      player.isPlaying.value ? 'scale-100' : 'scale-[0.94]'
                    "
                  />
                </Transition>
              </div>
              <div
                class="flex w-full min-w-0 shrink-0 items-end justify-between gap-4"
              >
                <Transition name="np-swap" mode="out-in">
                  <div :key="trackKey" class="min-w-0 flex-1">
                    <div class="flex min-w-0 items-center gap-2.5">
                      <h2
                        class="now-playing-title text-display truncate font-bold"
                      >
                        {{ track.title }}
                      </h2>
                      <ExplicitBadge v-if="track.explicit" tone="onDark" />
                    </div>
                    <p
                      v-if="track.artists?.length && !track.isPodcast"
                      class="mt-1 truncate text-base text-white/70"
                    >
                      <TrackArtistLinks
                        :artists="track.artists"
                        only-known
                        search-missing
                        link-class="hover:text-white hover:underline"
                        @navigate="nowPlaying.close()"
                      />
                    </p>
                    <p v-else class="mt-1 truncate text-base text-white/70">
                      {{ track.artist }}
                    </p>
                  </div>
                </Transition>
                <div class="flex shrink-0 items-center gap-1">
                  <LikeButton
                    v-if="!track?.isPodcast && !track?.stream"
                    :file="track.file"
                    size="lg"
                  />
                  <UiMenu
                    :items="trackMenu"
                    :label="t('common.more')"
                    class="hidden lg:inline-flex"
                  >
                    <template #trigger>
                      <button
                        type="button"
                        class="flex size-10 items-center justify-center rounded-full hover:bg-white/10"
                        :aria-label="t('common.more')"
                      >
                        <AppIcon name="more" :size="22" />
                      </button>
                    </template>
                  </UiMenu>
                </div>
              </div>
              <!-- A song that won't play: say so, and offer the two ways
                   out instead of leaving the listener stuck on it. -->
              <StreamNotice v-if="track.stream && !player.playError.value" />
              <div
                v-if="player.playError.value"
                class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm"
                role="alert"
              >
                <span class="flex min-w-0 items-center gap-2 text-danger">
                  <AppIcon name="alert" :size="16" class="shrink-0" />{{
                    t('player.cannotPlaySong')
                  }}
                </span>
                <span class="flex items-center gap-2">
                  <button
                    type="button"
                    class="flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#0b0c0e] transition-transform active:scale-95"
                    @click="player.retry()"
                  >
                    <AppIcon name="refresh" :size="14" />{{ t('common.retry') }}
                  </button>
                  <button
                    type="button"
                    class="flex h-9 items-center gap-1.5 rounded-full border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10 active:scale-95"
                    @click="player.next()"
                  >
                    <AppIcon name="next" :size="14" />{{ t('player.skipSong') }}
                  </button>
                </span>
              </div>
            </div>

            <!-- Main panel -->
            <div
              class="min-h-0 lg:h-full"
              :class="mobilePanel ? '' : 'max-lg:hidden'"
            >
              <LyricsPanel v-if="panel === 'lyrics'" :compact="isMobile" />
              <UpNextPanel v-else-if="panel === 'queue'" />
              <TrackDetails v-else-if="panel === 'details'" class="lg:pt-10" />
              <EqualizerPanel
                v-else-if="panel === 'equalizer'"
                :palette="palette"
              />
            </div>

            <!-- Up next always visible on wide screens -->
            <aside
              v-if="sideUpNext"
              class="hidden h-full min-h-0 max-h-full rounded-panel border border-white/10 bg-white/6 p-3 backdrop-blur-xl xl:block"
            >
              <UpNextPanel />
            </aside>
          </div>

          <!-- Transport -->
          <footer class="relative z-10 shrink-0">
            <div class="flex items-center gap-3">
              <span class="tabular w-12 text-xs text-white/65">{{
                formatDuration(scrub ?? player.currentTime.value)
              }}</span>
              <div class="relative min-w-0 flex-1">
                <WaveSeekBar
                  :model-value="
                    scrub ??
                    (player.knownDuration.value ? player.currentTime.value : 0)
                  "
                  :max="player.knownDuration.value || 1"
                  :label="t('player.seek')"
                  :value-text="formatDuration(player.currentTime.value)"
                  :playing="player.isAdvancing.value"
                  :palette="palette"
                  @update:model-value="(v) => (scrub = v)"
                  @commit="commitSeek"
                />
                <!-- Waiting on the song: say so over the (still) bar,
                     so a silent moment never looks like a frozen app. -->
                <Transition name="fade">
                  <div
                    v-if="loading.labelKey.value"
                    class="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <span
                      class="flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-xs font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)] backdrop-blur-md"
                      role="status"
                    >
                      <span
                        class="size-3 shrink-0 animate-spin rounded-full border-2 border-accent border-r-transparent"
                        aria-hidden="true"
                      />
                      <span class="truncate">{{
                        t(loading.labelKey.value)
                      }}</span>
                    </span>
                  </div>
                </Transition>
              </div>
              <span class="tabular w-12 text-right text-xs text-white/65">{{
                formatDuration(player.knownDuration.value)
              }}</span>
            </div>

            <div class="mt-3 flex items-center lg:mt-4">
              <div class="hidden flex-1 items-center gap-2 lg:flex">
                <span
                  v-if="track.format"
                  class="rounded-md border border-white/20 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-white/75"
                  >{{ track.format }}</span
                >
                <span v-if="track.size" class="text-xs text-white/55">
                  {{ formatBytes(track.size) }}
                </span>
              </div>

              <div
                class="flex flex-1 items-center justify-between lg:flex-none lg:justify-center lg:gap-7"
              >
                <button
                  type="button"
                  class="flex size-11 items-center justify-center rounded-full transition-colors hover:bg-white/10"
                  :class="
                    player.shuffle.value ? 'text-accent' : 'text-white/80'
                  "
                  :aria-label="t('player.shuffle')"
                  :aria-pressed="player.shuffle.value"
                  @click="player.toggleShuffle()"
                >
                  <AppIcon name="shuffle" :size="22" />
                </button>
                <button
                  type="button"
                  class="flex size-13 items-center justify-center rounded-full hover:bg-white/10"
                  :aria-label="t('player.previous')"
                  @click="player.prev()"
                >
                  <AppIcon name="prev" :size="28" />
                </button>
                <button
                  type="button"
                  class="now-playing-play flex items-center justify-center rounded-full bg-white text-[#0b0c0e] shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition-transform hover:scale-105 active:scale-95"
                  :aria-label="
                    player.isPlaying.value
                      ? t('player.pause')
                      : t('player.play')
                  "
                  :aria-busy="loading.visible.value"
                  @click="player.toggle()"
                >
                  <span
                    v-if="loading.visible.value"
                    class="size-6 animate-spin rounded-full border-[3px] border-current border-r-transparent"
                    aria-hidden="true"
                  />
                  <AppIcon
                    v-else
                    :name="player.isPlaying.value ? 'pause' : 'play'"
                    :size="26"
                  />
                </button>
                <button
                  type="button"
                  class="flex size-13 items-center justify-center rounded-full hover:bg-white/10"
                  :aria-label="t('player.next')"
                  @click="player.next()"
                >
                  <AppIcon name="next" :size="28" />
                </button>
                <button
                  type="button"
                  class="relative flex size-11 items-center justify-center rounded-full transition-colors hover:bg-white/10"
                  :class="
                    player.repeatMode.value !== 'off'
                      ? 'text-accent'
                      : 'text-white/80'
                  "
                  :aria-label="repeatLabel"
                  @click="player.cycleRepeat()"
                >
                  <AppIcon
                    :name="
                      player.repeatMode.value === 'one'
                        ? 'repeat-one'
                        : 'repeat'
                    "
                    :size="22"
                  />
                </button>
                <!-- Right of repeat: a song on the server shows a static
                     check. A stream is saved from the labelled button
                     under the title (StreamNotice) - one way to do it on
                     screen, not two - unless that notice is hidden by a
                     playback error. -->
                <StreamSaveButton
                  v-if="
                    !track.isPodcast &&
                    !(track.stream && !player.playError.value)
                  "
                  size="lg"
                  on-dark
                />
              </div>

              <div class="hidden flex-1 items-center justify-end gap-2 lg:flex">
                <DevicesButton v-if="auth.user.value" size="lg" on-dark />
                <UiMenu :items="sleepMenu" :label="t('player.sleepTimer')">
                  <template #trigger>
                    <button
                      type="button"
                      class="flex h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors hover:bg-white/10"
                      :class="
                        player.sleepAt.value ? 'text-accent' : 'text-white/75'
                      "
                      :aria-label="t('player.sleepTimer')"
                    >
                      <AppIcon name="timer" :size="20" />
                      <span v-if="sleepLabel" class="tabular">{{
                        sleepLabel
                      }}</span>
                    </button>
                  </template>
                </UiMenu>
                <VolumeControl
                  width="w-28"
                  track-class="bg-white/20"
                  fill-class="bg-white"
                  thumb-class="bg-white"
                  class="text-white [&_button]:text-white/80 [&_button:hover]:bg-white/10"
                />
              </div>
            </div>

            <!-- Phone extras -->
            <div class="mt-4 flex items-center justify-between gap-2 lg:hidden">
              <div class="flex shrink-0 items-center gap-1">
                <DevicesButton v-if="auth.user.value" size="lg" on-dark />
                <UiMenu
                  :items="sleepMenu"
                  :label="t('player.sleepTimer')"
                  align="start"
                >
                  <template #trigger>
                    <button
                      type="button"
                      class="flex h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold"
                      :class="
                        player.sleepAt.value ? 'text-accent' : 'text-white/75'
                      "
                      :aria-label="t('player.sleepTimer')"
                    >
                      <AppIcon name="timer" :size="20" />
                      <span v-if="sleepLabel" class="tabular">{{
                        sleepLabel
                      }}</span>
                    </button>
                  </template>
                </UiMenu>
              </div>
              <!-- More tabs than a phone's width: they scroll sideways
                   under a finger instead of spilling off the screen. -->
              <div
                ref="mobileTabs"
                class="-my-1 flex min-w-0 touch-pan-x gap-2 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <button
                  v-for="tab in panels"
                  :key="tab.id"
                  type="button"
                  :data-panel="tab.id"
                  class="flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors"
                  :class="
                    panel === tab.id && mobilePanel
                      ? 'bg-white text-[#0b0c0e]'
                      : 'bg-white/12 text-white'
                  "
                  :aria-pressed="panel === tab.id && mobilePanel"
                  @click="toggleMobilePanel(tab.id)"
                >
                  <AppIcon :name="tab.icon" :size="16" />
                  <span class="max-xs:sr-only">{{ tab.label }}</span>
                </button>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useElementSize, useMediaQuery, useNow } from '@vueuse/core'
import AppIcon from '../ui/AppIcon.vue'
import CoverArt from '../ui/CoverArt.vue'
import ExplicitBadge from '../ui/ExplicitBadge.vue'
import UiMenu from '../ui/UiMenu.vue'
import WaveSeekBar from '../player/WaveSeekBar.vue'
import DevicesButton from '../player/DevicesButton.vue'
import { useAuth } from '/src/model/auth'
import VolumeControl from '../player/VolumeControl.vue'
import LikeButton from '../player/LikeButton.vue'
import LyricsPanel from '../player/LyricsPanel.vue'
import UpNextPanel from '../player/UpNextPanel.vue'
import TrackDetails from '../player/TrackDetails.vue'
import TrackArtistLinks from '../library/TrackArtistLinks.vue'
import EqualizerPanel from '../player/EqualizerPanel.vue'
import { usePlaybackLoading } from '../player/usePlaybackLoading'
import MusicVideo from '../player/MusicVideo.vue'
import { coverPicture } from '/src/lib/musicVideo'
import { musicVideoCrop, useMusicVideo } from '/src/model/musicVideo'
import { usePlayer } from '/src/model/player'
import StreamNotice from '../player/StreamNotice.vue'
import StreamSaveButton from '../player/StreamSaveButton.vue'
import { useStreamSave } from '/src/model/streamSave'
import { usePlayerPrefs } from '/src/model/playerPrefs'
import { useNowPlaying } from '/src/model/ui'
import { formatBytes, formatDuration, hueFor } from '/src/lib/format'
import {
  availablePanels,
  canShowUpNextBeside,
  defaultPanel,
  requestedPanel,
  showsUpNextBeside,
} from '/src/lib/panels'
import { useCoverPalette } from '/src/model/coverPalette'
import { groupingArtistName } from '/src/lib/library'
import { saveName } from '/src/lib/paths'
import { useBuyLinks } from '/src/model/buyLinks'
import { usePlaylistActions } from '/src/model/playlistActions'
import { buyTargetForTrack } from '/src/lib/buyLinks'
import { hasLyricsSource, prefetchLyrics } from '/src/model/lyrics'
import { useI18n } from '/src/i18n'

const player = usePlayer()
const playlistActions = usePlaylistActions()
const streamSave = useStreamSave()
const { showLyrics, showUpNext, playVideos } = usePlayerPrefs()
const nowPlaying = useNowPlaying()
const auth = useAuth()
const buyLinks = useBuyLinks()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const isMobile = useMediaQuery('(max-width: 1023px)')
const now = useNow({ interval: 15000 })
const scrub = ref(null)
const loading = usePlaybackLoading(() => player.loadingPhase.value)
const closeButton = ref(null)

const track = computed(() => player.currentTrack.value)

// One key per song: what the cover, title and lyrics fade between.
const trackKey = computed(() => {
  const tr = track.value
  if (!tr) return ''
  return tr.file || tr.video_id || tr.url || `${tr.artist} - ${tr.title}`
})

// The next library songs' lyrics load ahead, so they're on screen the
// moment their song starts instead of after a skeleton.
const LYRICS_LOOKAHEAD = 3
const comingUp = computed(() =>
  nowPlaying.isOpen.value && showLyrics.value
    ? player.upcoming.value
        .slice(0, LYRICS_LOOKAHEAD)
        .map((entry) => entry.track)
        .filter(hasLyricsSource)
    : []
)
watch(
  () => comingUp.value.map((tr) => tr.file).join('\n'),
  () => prefetchLyrics(comingUp.value),
  { immediate: true }
)
const palette = useCoverPalette(track)
const tint = computed(
  () =>
    palette.value?.background ||
    `oklch(0.3 0.06 ${hueFor(track.value?.album || track.value?.title)})`
)

// The playing song's music video (Settings > General > Play music videos),
// shown as the backdrop behind a dark veil.
const videoURL = useMusicVideo(track, () => playVideos.value !== false)
const videoCrop = computed(() =>
  videoURL.value ? musicVideoCrop(track.value?.file) : null
)
const videoReady = ref(false)
const backdrop = ref(null)
const { width: backdropWidth, height: backdropHeight } =
  useElementSize(backdrop)
const videoPlacement = computed(() =>
  coverPicture(videoCrop.value, backdropWidth.value, backdropHeight.value)
)
const videoPlacementStyle = computed(() => {
  const box = videoPlacement.value
  if (!box) return undefined
  return {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  }
})
watch(videoURL, () => {
  videoReady.value = false
})
function onVideoFailed() {
  videoReady.value = false
  videoURL.value = ''
}

const PANEL_TABS = {
  lyrics: { icon: 'lyrics', label: 'player.lyrics' },
  queue: { icon: 'queue', label: 'player.upNext' },
  details: { icon: 'info', label: 'player.details' },
  equalizer: { icon: 'equalizer', label: 'player.equalizer' },
}

const panels = computed(() =>
  availablePanels({
    lyrics: showLyrics.value,
    isPodcast: track.value?.isPodcast,
    isStream: track.value?.stream,
  })
    // A panel this player can't draw (no tab for it) is left out rather
    // than taking every tab down with it.
    .filter((id) => PANEL_TABS[id])
    .map((id) => ({
      id,
      icon: PANEL_TABS[id].icon,
      label: t(PANEL_TABS[id].label),
    }))
)

// ?panel= picks the side panel; phones show it instead of the artwork.
const requested = computed(() =>
  requestedPanel(
    route.query.panel,
    panels.value.map((tab) => tab.id)
  )
)
const panel = computed(
  () =>
    requested.value ||
    defaultPanel({
      lyrics: showLyrics.value,
      isPodcast: track.value?.isPodcast,
      isStream: track.value?.stream,
    })
)
const mobilePanel = computed(() => isMobile.value && !!requested.value)
// The Up next column beside the main panel (wide screens only), unless
// the main panel is the queue itself or the viewer hid it (issue #679).
const canHideUpNext = computed(() => canShowUpNextBeside(panel.value))
const sideUpNext = computed(() =>
  showsUpNextBeside(panel.value, showUpNext.value)
)

function setPanel(id) {
  router.replace({ query: { ...route.query, panel: id } })
}

// The open tab is scrolled into sight (one off the edge opened by
// ?panel= or picked after a scroll).
const mobileTabs = ref(null)
watch(
  () => [panel.value, mobilePanel.value, nowPlaying.isOpen.value],
  () =>
    nextTick(() => {
      const button = mobileTabs.value?.querySelector(
        `[data-panel="${panel.value}"]`
      )
      button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    })
)

function toggleMobilePanel(id) {
  if (mobilePanel.value && panel.value === id) {
    const { panel: _panel, ...query } = route.query
    router.replace({ query })
  } else {
    setPanel(id)
  }
}

const context = computed(() => player.context.value)
const contextLabel = computed(() => {
  const type = context.value?.type
  return type ? t(`player.playingFrom.${type}`) : t('player.nowPlaying')
})
const contextTitle = computed(
  () => context.value?.title || track.value?.album || t('player.queue')
)
const contextRoute = computed(() => context.value?.route || null)

const repeatLabel = computed(
  () =>
    ({
      off: t('player.repeatOff'),
      all: t('player.repeatAll'),
      one: t('player.repeatOne'),
    })[player.repeatMode.value]
)

const sleepLabel = computed(() => {
  const at = player.sleepAt.value
  if (!at) return ''
  if (at === 'track') return t('player.sleepEndOfTrackShort')
  const minutes = Math.max(1, Math.ceil((at - now.value.getTime()) / 60000))
  return t('player.minutesLeft', { count: minutes })
})

const sleepMenu = computed(() => [
  { heading: t('player.sleepTimer') },
  ...[15, 30, 45, 60, 90].map((minutes) => ({
    label: t('player.sleepMinutes', { count: minutes }),
    action: () => player.setSleepTimer(minutes),
  })),
  {
    label: t('player.sleepEndOfTrack'),
    checked: player.sleepAt.value === 'track',
    action: () => player.setSleepTimer('track'),
  },
  { divider: true, hidden: !player.sleepAt.value },
  {
    label: t('player.sleepOff'),
    icon: 'x',
    hidden: !player.sleepAt.value,
    action: () => player.setSleepTimer(null),
  },
])

const trackMenu = computed(() => {
  const tr = track.value
  if (!tr) return []
  const addTo = playlistActions.playerMenuItems(tr)
  const saveState = streamSave.state.value
  const canSave =
    !!streamSave.song.value && (saveState === 'new' || saveState === 'failed')
  return [
    ...(addTo.length ? [...addTo, { divider: true }] : []),
    {
      label: saveState === 'failed' ? t('common.retry') : t('stream.save'),
      icon: saveState === 'failed' ? 'retry' : 'download',
      hidden: !canSave,
      action: () => streamSave.save(),
    },
    {
      label: t('player.goToAlbum'),
      icon: 'disc',
      // A stream's album isn't in the library: its page would be empty.
      hidden: !tr.album || tr.isPodcast || !!tr.stream,
      action: () =>
        navigate({
          name: 'Album',
          query: { artist: tr.albumArtist, title: tr.album },
        }),
    },
    {
      label: t('player.goToArtist'),
      icon: 'user',
      hidden: !groupingArtistName(tr) || tr.isPodcast,
      action: () =>
        navigate({ name: 'Artist', query: { name: groupingArtistName(tr) } }),
    },
    {
      label: t('buy.menu'),
      icon: 'tag',
      hidden: !tr.artist || tr.isPodcast,
      action: () => buyLinks.open(buyTargetForTrack(tr)),
    },
    {
      label: t('library.saveToDevice'),
      icon: 'download',
      hidden: !!tr.stream,
      action: () => saveFile(tr),
    },
    { divider: true },
    {
      label: t('player.details'),
      icon: 'info',
      action: () =>
        isMobile.value ? toggleMobilePanel('details') : setPanel('details'),
    },
  ]
})

function navigate(to) {
  // Leave the overlay first so the new page isn't opened "under" it.
  router.replace({ query: {} }).then(() => router.push(to))
}

function saveFile(tr) {
  const a = document.createElement('a')
  a.href = tr.url
  a.download = saveName(tr.file)
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function commitSeek(value) {
  player.seek(value)
  scrub.value = null
}

// Nothing to show once the queue empties.
watch(track, (value) => {
  if (!value && nowPlaying.isOpen.value) nowPlaying.close()
})

watch(
  () => nowPlaying.isOpen.value,
  async (open) => {
    document.documentElement.style.overflow = open ? 'hidden' : ''
    if (open) {
      await nextTick()
      closeButton.value?.focus()
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  document.documentElement.style.overflow = ''
})
</script>
