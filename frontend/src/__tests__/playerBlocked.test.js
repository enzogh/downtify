import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('/src/model/streamResolve', () => ({
  resolveTrackUrl: vi.fn(),
  warmServerCache: vi.fn(),
}))

const audios = vi.hoisted(() => ({ list: [] }))

function stubAudio() {
  const handlers = {}
  const audio = {
    src: '',
    currentTime: 0,
    duration: 0,
    volume: 1,
    playbackRate: 1,
    buffered: { length: 0, end: () => 0 },
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
    addEventListener: vi.fn((event, fn) => {
      handlers[event] = fn
    }),
    fire: (event) => handlers[event]?.(),
  }
  audios.list.push(audio)
  return audio
}

const lib = (title) => ({
  file: `${title}.mp3`,
  title,
  artist: 'Artist',
  url: `/downloads/${title}.mp3`,
})

describe('play refused by the browser', () => {
  let player

  beforeEach(async () => {
    vi.resetModules()
    audios.list.length = 0
    globalThis.window = {
      innerWidth: 1280,
      addEventListener: () => {},
      location: { protocol: 'http:', hostname: 'localhost', port: '' },
    }
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    }
    globalThis.Audio = function () {
      return stubAudio()
    }
    player = (await import('../model/player.js')).usePlayer()
  })

  const refuse = (name) => {
    const error = new Error('refused')
    error.name = name
    audios.list[0].play = vi.fn(() => Promise.reject(error))
  }

  it('flags a NotAllowedError', async () => {
    player.playList([lib('A')])
    refuse('NotAllowedError')
    player.play()
    await Promise.resolve()
    await Promise.resolve()
    // When it was refused: the shell asks for a tap from it.
    expect(player.playBlocked.value).toBeGreaterThan(0)
  })

  it('ignores other failures', async () => {
    player.playList([lib('A')])
    refuse('AbortError')
    player.play()
    await Promise.resolve()
    await Promise.resolve()
    expect(player.playBlocked.value).toBe(0)
  })
})
