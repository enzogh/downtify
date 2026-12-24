---
layout: home
title: Castify
titleTemplate: Самостоятельно размещаемый загрузчик музыки
description: Самостоятельно размещаемый загрузчик музыки. Вставьте ссылку Spotify и получите аудиофайл с тегами — без API-ключей и без аккаунта.
icon: lucide/house
hero:
  eyebrow: Самостоятельно размещаемый загрузчик музыки
  lead:
    - Загрузчик музыки, который работает на вашем собственном сервере.
    - Вставьте ссылку Spotify и получите аудиофайл с тегами. Без аккаунта, без API-ключа, без Premium.
  actions:
    - text: Начать
      link: /getting-started/installation/
      primary: true
    - text: Исходный код на GitHub
      link: https://github.com/henriquesebastiao/downtify
      icon: github
  shields:
    - alt: Релиз
      src: https://img.shields.io/github/v/release/henriquesebastiao/downtify?color=1AD05C&label=release
      link: https://github.com/henriquesebastiao/downtify/releases
    - alt: Загрузки Docker
      src: https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fghcr-badge.elias.eu.org%2Fapi%2Fhenriquesebastiao%2Fdowntify%2Fdowntify&query=downloadCount&style=flat&label=docker%20pulls
      link: https://github.com/henriquesebastiao/downtify/pkgs/container/downtify
    - alt: Лицензия
      src: https://img.shields.io/github/license/henriquesebastiao/downtify?color=1AD05C
      link: https://github.com/henriquesebastiao/downtify/blob/main/LICENSE
pipeline:
  - title: Spotify embed
    text: метаданные
  - title: YouTube Music
    text: подбор аудио
  - title: yt-dlp · ffmpeg · mutagen
    text: скачивание и теги
highlights:
  - icon: eye
    title: Отслеживание плейлистов
    text: Следит за плейлистом и сам скачивает новые песни.
    link: /features/playlist-monitor/
  - icon: sliders-horizontal
    title: Пять форматов
    text: MP3, FLAC, M4A, OGG и OPUS — с выбранным вами битрейтом.
    link: /features/download-settings/
  - icon: mic-vocal
    title: Тексты песен
    text: Обычные и синхронизированные тексты с lrclib, встроенные в файл.
    link: /features/lyrics/
  - icon: headphones
    title: Веб-плеер
    text: Перемешивание, повтор, громкость и обложки — прямо в браузере.
    link: /features/player/
  - icon: list-music
    title: Экспорт M3U
    text: Стандартные файлы EXTM3U, которые Jellyfin, Navidrome и Plex подхватывают сами.
    link: /features/m3u-export/
  - icon: folder
    title: Структура библиотеки
    text: Одна папка или папки по артистам — как удобнее вашему медиасерверу.
    link: /features/file-organization/
  - icon: import
    title: Импорт библиотеки из CSV
    text: Загрузите экспорт из Soundiiz, TuneMyMusic или Exportify и поставьте всё в очередь.
    link: /features/library-import/
quickStart:
  - text: Руководство по установке
    link: /getting-started/installation/
    primary: true
  - text: Docker Compose
    link: /getting-started/docker-compose/
---

## Как это работает

Castify не использует официальный API Spotify: он читает метаданные с публичных встраиваемых страниц Spotify, находит на YouTube Music самое подходящее аудио, передаёт файл `yt-dlp` и `ffmpeg` и записывает теги с помощью `mutagen`. Всё это работает в одном контейнере Docker.

<HomePipeline :steps="$frontmatter.pipeline" />

## Что можно вставить

|                    |                                    |
| ------------------ | ---------------------------------- |
| Песня Spotify      | `open.spotify.com/track/…`         |
| Альбом Spotify      | `open.spotify.com/album/…`         |
| Плейлист Spotify   | `open.spotify.com/playlist/…`      |
| YouTube / YT Music | `youtube.com/watch?v=…`            |
| Поиск по тексту   | `The Night Owls Do I Still Recall` |

## Главное

<HomeHighlights :items="$frontmatter.highlights" />

## Одна команда — и готово

```bash
docker run -d -p 8000:8000 --name downtify \
  -v /path/to/music:/downloads \
  -v downtify_data:/data \
  ghcr.io/henriquesebastiao/downtify
```

Откройте [`localhost:8000`](http://localhost:8000), вставьте ссылку и нажмите «Скачать». Файлы появятся в `/path/to/music` уже с тегами.

<HomeActions :actions="$frontmatter.quickStart" />
