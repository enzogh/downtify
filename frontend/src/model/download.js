// Download queue: mirrors the backend's jobs (`GET /api/queue`) and the
// progress events it pushes over the WebSocket.
import { reactive, ref } from 'vue'
import {
  isDeezerPlaylistURL,
  isYouTubePlaylistURL,
  normalizeSpotifyURL,
} from '/src/model/url'

import API from '/src/model/api'
import { notifyWaiting } from '/src/model/waiting'
import { originOf } from '/src/lib/queueOrigin'
import { useSettingsManager } from '/src/model/settings'

const STATUS = {
  QUEUED: 'In Queue',
  DOWNLOADING: 'Downloading...',
  DOWNLOADED: 'Done',
  ERROR: 'Error',
}

const downloadQueue = ref([])
// Bumped on every in-place item change so computed counts refresh.
const queueVersion = ref(0)
// Keep the same reactive objects in the public array and the lookup index.
const itemsByKey = new Map()
let queueBatchDepth = 0
let queueDirty = false
// Jobs taken off this queue while they still ran: their late progress
// frames must not bring the row back. Forgotten once the song is asked
// for again here or the server lists it again.
const dismissed = new Set()

function touchQueue() {
  queueDirty = true
  if (queueBatchDepth) return
  queueDirty = false
  downloadQueue.value = downloadQueue.value.slice()
  queueVersion.value += 1
}

function batchQueueChanges(change) {
  queueBatchDepth += 1
  try {
    return change()
  } finally {
    queueBatchDepth -= 1
    if (!queueBatchDepth && queueDirty) touchQueue()
  }
}

function removeItems(matches) {
  const kept = downloadQueue.value.filter((item) => !matches(item))
  if (kept.length === downloadQueue.value.length) return
  itemsByKey.clear()
  for (const item of kept) {
    if (item.key && !itemsByKey.has(item.key)) itemsByKey.set(item.key, item)
  }
  downloadQueue.value = kept
  touchQueue()
}

/** Match backend ``_register_job`` / queue keys. */
export function jobSongKey(song) {
  if (!song || typeof song !== 'object') return ''
  return String(song.song_id || song.url || '').trim()
}

class DownloadItem {
  constructor(song) {
    this.song = song
    this.web_status = STATUS.QUEUED
    this.progress = 0
    this.message = ''
    this.provider = ''
    this.web_download_url = null
    this.filename = null
    // 1-based place among the waiting jobs (`GET /api/queue`), or null.
    this.position = null
    // Who asked for it (`GET /api/queue`: an admin sees usernames) and
    // whether this account is one of them.
    this.users = []
    this.mine = true
    // Last time the server mentioned the job (list or frame), 0 = never:
    // a row the server knew and no longer lists was taken off its queue.
    this.seenAt = 0
    // When it ended (ms; `finished_at` from the server, kept across its
    // restarts), 0 while it hasn't.
    this.finishedAt = 0
    // The Monitor watch downloading this song (see lib/queueWatches.js).
    this.watch = null
    // What else put it in the queue (see lib/queueOrigin.js).
    this.origin = originOf(song)
    // A failure's error text, and what each audio source did
    // (see lib/sourceAttempts.js).
    this.detail = ''
    this.sources = []
    this.updatedAt = Date.now()
  }
  get key() {
    return jobSongKey(this.song)
  }
  patch(values) {
    let changed = false
    for (const [name, value] of Object.entries(values)) {
      if (this[name] === value) continue
      this[name] = value
      changed = true
    }
    if (changed) touchQueue()
  }
  setStatus(status) {
    if (this.web_status === status) return
    this.patch({ web_status: status, updatedAt: Date.now() })
  }
  setDownloading() {
    this.setStatus(STATUS.DOWNLOADING)
  }
  setDownloaded() {
    batchQueueChanges(() => {
      this.patch({ progress: 100 })
      if (!this.isDownloaded() && !this.finishedAt)
        this.patch({ finishedAt: Date.now() })
      this.setStatus(STATUS.DOWNLOADED)
    })
  }
  setError() {
    if (!this.isErrored() && !this.finishedAt)
      this.patch({ finishedAt: Date.now() })
    this.setStatus(STATUS.ERROR)
  }
  resetForRetry() {
    this.patch({
      web_status: STATUS.QUEUED,
      progress: 0,
      message: '',
      provider: '',
      web_download_url: null,
      filename: null,
      position: null,
      finishedAt: 0,
      detail: '',
      sources: [],
      updatedAt: Date.now(),
    })
  }
  setFile(filename) {
    if (!filename) return
    this.patch({ filename, web_download_url: API.downloadFileURL(filename) })
  }
  setWebURL(url) {
    this.patch({ web_download_url: url })
  }
  setFilename(name) {
    this.patch({ filename: name })
  }
  isQueued() {
    return this.web_status === STATUS.QUEUED
  }
  isDownloading() {
    return this.web_status === STATUS.DOWNLOADING
  }
  isDownloaded() {
    return this.web_status === STATUS.DOWNLOADED
  }
  isErrored() {
    return this.web_status === STATUS.ERROR
  }
  /** 'active' | 'queued' | 'done' | 'failed' */
  get state() {
    if (this.isErrored()) return 'failed'
    if (this.isDownloaded()) return 'done'
    if (this.isQueued()) return 'queued'
    return 'active'
  }
  wsUpdate(message) {
    const values = {}
    if (message.progress !== undefined) values.progress = message.progress
    if (message.message !== undefined) values.message = message.message
    if (message.provider) values.provider = message.provider
    if (message.reused) values.provider = ''
    if (message.watch) values.watch = message.watch
    const origin = originOf(message.song)
    if (origin && !sameOrigin(origin, this.origin)) values.origin = origin
    if (message.status === 'error') {
      values.detail = message.detail || ''
      values.sources = Array.isArray(message.sources) ? message.sources : []
    }
    this.patch(values)
  }
}

function sameUsers(a, b) {
  return a.length === b.length && a.every((name, i) => name === b[i])
}

function sameOrigin(a, b) {
  return JSON.stringify(a || null) === JSON.stringify(b || null)
}

function applyServerJob(item, job) {
  const users = Array.isArray(job.users) ? job.users.map(String) : []
  const origin = originOf(job)
  item.seenAt = Date.now()
  item.patch({
    ...(origin && !sameOrigin(origin, item.origin) ? { origin } : {}),
    ...(job.provider ? { provider: job.provider } : {}),
    // Only a changed list: the poll re-reads every failed job.
    ...(job.status === 'error' &&
    JSON.stringify(job.sources || []) !== JSON.stringify(item.sources)
      ? { sources: Array.isArray(job.sources) ? job.sources : [] }
      : {}),
    message: job.message || '',
    progress: job.status === 'done' ? 100 : job.progress || 0,
    position: job.position ?? null,
    mine: job.mine !== false,
    ...(sameUsers(users, item.users) ? {} : { users }),
  })
  if (job.status === 'done') {
    item.setFile(job.filename)
    item.setDownloaded()
  } else if (job.status === 'error') {
    item.setError()
  } else if (job.status === 'downloading') {
    item.setDownloading()
  } else {
    item.setStatus(STATUS.QUEUED)
  }
  const ended = Number(job.finished_at) * 1000
  if ((job.status === 'done' || job.status === 'error') && ended > 0) {
    // The server's own time: a reload keeps "newest first" right.
    item.patch({ finishedAt: ended, updatedAt: ended })
  }
}

function findItem(song) {
  const key = jobSongKey(song)
  if (!key) return null
  return itemsByKey.get(key) || null
}

function appendSong(song) {
  const item = reactive(new DownloadItem(song))
  downloadQueue.value.push(item)
  // appendSong is also public: preserve first-match behavior for duplicates.
  if (item.key && !itemsByKey.has(item.key)) itemsByKey.set(item.key, item)
  touchQueue()
  return item
}

function upsertSong(song) {
  dismissed.delete(jobSongKey(song))
  const existing = findItem(song)
  if (existing) {
    existing.song = { ...existing.song, ...song }
    existing.resetForRetry()
    return existing
  }
  return appendSong(song)
}

export function useProgressTracker() {
  function removeSong(song) {
    const key = jobSongKey(song)
    removeItems((item) => item.key === key)
  }
  return {
    appendSong,
    removeSong,
    getBySong: findItem,
    downloadQueue,
    queueVersion,
  }
}

// ── Server sync ──────────────────────────────────────────────────────
let queuePollTimer = null

function queueHasActiveItems() {
  return downloadQueue.value.some(
    (item) => item.isDownloading() || item.isQueued()
  )
}

function stopQueuePoll() {
  if (queuePollTimer) {
    clearInterval(queuePollTimer)
    queuePollTimer = null
  }
}

// While the WebSocket is open it pushes every change: the list is only
// asked for again now and then, in case a frame was missed. Without it,
// every 3 s. Never while the tab is hidden.
const QUEUE_POLL_MS = 3000
const QUEUE_POLL_CONNECTED_MS = 20000
let lastQueueSync = 0

function ensureQueuePoll() {
  if (!queueHasActiveItems()) {
    stopQueuePoll()
    return
  }
  if (queuePollTimer) return
  queuePollTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return
    const wait = API.socketOpen?.() ? QUEUE_POLL_CONNECTED_MS : QUEUE_POLL_MS
    if (Date.now() - lastQueueSync < wait - 100) return
    syncQueueFromServer().catch(() => {})
  }, QUEUE_POLL_MS)
}

/**
 * Rows still waiting or downloading here that the server knew of and no
 * longer lists: taken off its queue (by another device, another account
 * or "remove"), so no frame will ever finish them. Rows only this page
 * has added so far (`seenAt` 0), or heard of since the list was asked
 * for, stay.
 */
export function staleActiveItems(items, listedKeys, askedAt) {
  return items.filter(
    (item) =>
      (item.isDownloading() || item.isQueued()) &&
      item.seenAt &&
      item.seenAt < askedAt &&
      !listedKeys.has(item.key)
  )
}

// Whether the server's queue has been read once (or failed to be): until
// then an empty queue is "not known yet", not "nothing queued".
export const queueSynced = ref(false)

export async function syncQueueFromServer() {
  const askedAt = Date.now()
  lastQueueSync = askedAt
  let res
  try {
    res = await API.getQueue()
  } finally {
    queueSynced.value = true
  }
  const listed = new Set()
  batchQueueChanges(() => {
    for (const job of res.data || []) {
      if (!job.song) continue
      const key = jobSongKey(job.song)
      listed.add(key)
      dismissed.delete(key)
      const item = findItem(job.song) || appendSong(job.song)
      applyServerJob(item, job)
    }
    const stale = new Set(
      staleActiveItems(downloadQueue.value, listed, askedAt)
    )
    if (stale.size) removeItems((item) => stale.has(item))
  })
  if (queueHasActiveItems()) ensureQueuePoll()
  else stopQueuePoll()
}

API.onMessage((data) => {
  if (!data) return
  if (data.type === 'queue_reload') {
    syncQueueFromServer().catch(() => {})
    return
  }
  if (!data.song) return
  if (dismissed.has(jobSongKey(data.song))) return
  const known = findItem(data.song)
  // A progress frame sent before the job ended, arriving after it: the
  // row stays finished (a new download starts again from 0).
  if (known?.isDownloaded() && data.status === 'downloading' && data.progress)
    return
  batchQueueChanges(() => {
    const item = known || appendSong(data.song)
    item.seenAt = Date.now()
    item.wsUpdate(data.status === 'done' ? { ...data, progress: 100 } : data)
    if (data.status === 'done') {
      item.setFile(data.filename)
      item.setDownloaded()
    } else if (data.status === 'error') {
      item.setError()
    } else if (data.status === 'queued') {
      item.setStatus(STATUS.QUEUED)
    } else {
      item.setDownloading()
    }
  })
  // Progress messages can arrive many times a second across parallel
  // downloads; the poll (not every message) reconciles with /api/queue.
  ensureQueuePoll()
})

syncQueueFromServer().catch(() => {})

// ── Actions ──────────────────────────────────────────────────────────
function isPlaylistLink(url) {
  return (
    normalizeSpotifyURL(url).includes('://open.spotify.com/playlist/') ||
    isYouTubePlaylistURL(url) ||
    isDeezerPlaylistURL(url)
  )
}

const loading = ref(false)

export function useDownloadManager() {
  const settingsManager = useSettingsManager()

  function generateM3u() {
    return settingsManager.settings.value.generate_m3u !== false
  }

  /**
   * Queue already-resolved songs as one batch. `playlistUrl` makes it a
   * playlist download (folder, M3U, playlist tracking). Without a real
   * playlist behind it (an artist's top songs), `playlistName` and
   * `coverUrl` name the playlist and its cover instead, and `m3u`
   * overrides the "generate M3U" setting for this batch. `asAlbum` saves
   * the playlist as one album named after it, with `coverUrl` as its
   * cover (issue #531).
   */
  async function fromSongs(
    list,
    {
      playlistUrl = '',
      playlistName = '',
      coverUrl = '',
      m3u,
      asAlbum = false,
    } = {}
  ) {
    const hints = playlistUrl ? { downtify_playlist_url: playlistUrl } : {}
    const songs = list.map((song, i) => ({
      ...song,
      ...hints,
      downtify_track_order: song.downtify_track_order ?? i,
    }))
    batchQueueChanges(() => {
      for (const song of songs) upsertSong(song)
    })
    ensureQueuePoll()
    await API.downloadBatch({
      songs,
      playlist_url: playlistUrl,
      playlist_name: playlistName,
      cover_url: coverUrl,
      generate_m3u: m3u ?? generateM3u(),
      ...(asAlbum ? { as_album: true } : {}),
    })
    await syncQueueFromServer().catch(() => {})
    return songs.length
  }

  /** Resolve a link and queue everything it points at. */
  async function fromURL(url) {
    loading.value = true
    try {
      const res = await API.open(url)
      const data = res.data
      if (Array.isArray(data)) {
        return await fromSongs(data, {
          playlistUrl: isPlaylistLink(url) ? url : '',
        })
      }
      queue(data)
      return 1
    } finally {
      loading.value = false
    }
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(reader.error || new Error('Read failed'))
      reader.readAsText(file)
    })
  }

  async function fromCsvFile(file, playlistName) {
    loading.value = true
    try {
      const csv = await readFileAsText(file)
      const res = await API.downloadCsv({
        csv,
        playlist_name: playlistName || '',
        generate_m3u: generateM3u(),
      })
      syncQueueFromServer().catch(() => {})
      return res.data
    } finally {
      loading.value = false
    }
  }

  async function download(song) {
    dismissed.delete(jobSongKey(song))
    const item = findItem(song) || appendSong(song)
    // Waiting until the server gives it a download slot: its WebSocket
    // `downloading` frame moves it to In progress (issue #678).
    if (!item.isDownloading()) item.setStatus(STATUS.QUEUED)
    ensureQueuePoll()
    try {
      const res = await API.download(song)
      item.setFile(res.data)
      item.setDownloaded()
      return { song, filename: res.data }
    } catch (err) {
      item.message = err?.response?.data?.detail || item.message
      item.setError()
      return { song, filename: null }
    }
  }

  function queue(song, beginDownload = true) {
    // A second tap (or a button still on screen while it animates away)
    // must not send the same song again while it is on its way.
    const existing = findItem(song)
    if (existing && (existing.isQueued() || existing.isDownloading())) {
      return Promise.resolve({ song, filename: null })
    }
    upsertSong(song)
    if (beginDownload) return download(song)
    return Promise.resolve({ song, filename: null })
  }

  // A job that replaced a library file's audio (song.replace) is retried
  // by replacing again - never by downloading the song as a new track.
  async function replaceAgain(song, videoId) {
    const item = findItem(song)
    if (item) item.resetForRetry()
    try {
      // Waiting its turn behind other library jobs: said once; the item
      // follows the job when it starts.
      notifyWaiting(await API.replaceAudio(song.replace.file, videoId))
    } catch (err) {
      if (item) {
        item.message = err?.response?.data?.detail || item.message
        item.setError()
      }
    }
  }

  // A job that replaced a low-bitrate file (song.low_bitrate) is retried
  // with the same Soulseek copy - never by downloading a new track.
  async function replaceLowBitrateAgain(song) {
    const item = findItem(song)
    if (item) item.resetForRetry()
    try {
      const res = await API.lowBitrateReplace([song.low_bitrate])
      notifyWaiting(res)
      const refused = res?.data?.refused?.[0]
      if (refused && item) {
        item.message = refused.code
        item.setError()
      }
    } catch (err) {
      if (item) {
        item.message = err?.response?.data?.detail?.code || item.message
        item.setError()
      }
    }
  }

  // Puts a song the URL endpoint can't take, as it has no URL, back in the
  // provider search queue. `sent` is the song as the server gets it.
  async function requeueWithoutUrl(song, sent) {
    const queuedItem = upsertSong(song)
    ensureQueuePoll()
    try {
      await API.downloadBatch({ songs: [sent], generate_m3u: false })
      await syncQueueFromServer().catch(() => {})
    } catch (err) {
      queuedItem.patch({
        message: err?.response?.data?.detail || err?.message || '',
      })
      queuedItem.setError()
    }
  }

  // `audio` is a YouTube video id, or a SoundCloud track URL when `source`
  // is 'soundcloud'. Setting one clears the other, so a link pasted on an
  // earlier retry can't win over this one.
  function retryWithAudio(song, audio, source = 'youtube') {
    if (song.replace) return replaceAgain(song, audio)
    if (song.low_bitrate) return replaceLowBitrateAgain(song)
    const audioOverride = {
      youtube_id: source === 'soundcloud' ? undefined : audio,
      soundcloud_url: source === 'soundcloud' ? audio : undefined,
      // The link says which audio to take. A song still marked to be
      // matched by its metadata is searched for again instead, and the
      // server drops the video it was given.
      _match_by_metadata: undefined,
      download_by_metadata: undefined,
    }
    const chosen = { ...song, ...audioOverride }
    if (!song.url?.trim()) return requeueWithoutUrl(chosen, chosen)
    const item = findItem(song)
    if (item) {
      item.song = { ...item.song, ...audioOverride }
      item.resetForRetry()
    }
    return download(chosen)
  }

  function remove(song) {
    const songId = jobSongKey(song)
    if (songId) dismissed.add(songId)
    removeItems((item) => item.key === songId)
    if (songId) API.removeQueueItem(songId).catch(() => {})
  }

  /** Admins: take every job they didn't ask for off the queue. */
  async function clearOthers() {
    await API.clearOthersQueue()
    removeItems((item) => {
      if (item.mine) return false
      if (item.key && (item.isDownloading() || item.isQueued()))
        dismissed.add(item.key)
      return true
    })
  }

  async function clearAll() {
    await API.clearQueue()
    for (const item of downloadQueue.value) {
      if (item.key && (item.isDownloading() || item.isQueued()))
        dismissed.add(item.key)
    }
    removeItems(() => true)
  }

  async function clearCompleted() {
    await API.clearCompletedQueue()
    removeItems((item) => item.isDownloaded())
  }

  async function retry(song) {
    if (song.replace) return replaceAgain(song, song.replace.video_id)
    if (song.low_bitrate) return replaceLowBitrateAgain(song)
    const item = findItem(song)
    if (song.url?.trim()) {
      if (item) item.resetForRetry()
      return download(song)
    }

    // CSV imports can have metadata but no URL. Submit them to the same
    // provider search queue as the import instead of the URL endpoint.
    return requeueWithoutUrl(song, {
      ...song,
      _match_by_metadata: true,
      soundcloud_url: undefined,
    })
  }

  function retryAllFailed() {
    const failed = downloadQueue.value.filter((item) => item.isErrored())
    for (const item of failed) retry(item.song)
    return failed.length
  }

  return {
    fromURL,
    fromSongs,
    fromCsvFile,
    download,
    queue,
    retry,
    retryWithAudio,
    retryAllFailed,
    remove,
    clearAll,
    clearCompleted,
    clearOthers,
    loading,
  }
}
