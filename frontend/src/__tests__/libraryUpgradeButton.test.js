import { describe, expect, it } from 'vitest'

import source from '../views/LibraryView.vue?raw'

// The Library page is too heavy to mount here, so read its source: the
// tools menu's "Upgrade library" goes to Maintenance, which is admin-only.
describe('Library "Upgrade library" entry', () => {
  it('is shown to admins only', () => {
    const at = source.indexOf("hash: '#library-upgrade'")
    expect(at).toBeGreaterThan(-1)
    const entry = source.slice(source.lastIndexOf('hidden:', at), at)
    expect(entry).toMatch(/^hidden: !auth\.isAdmin\.value \|\|/)
    expect(entry).toContain("t('library.upgrade')")
  })
})
