// Always transform the pinned base so restoring favorites is byte-for-byte reversible.
export function withoutFavorites(source: string) {
  const button = source.indexOf('          <button\n            :aria-label="\'Save \' + p.name"')
  const end = source.indexOf('          </button>\n', button)
  if (button < 0 || end < 0 || !source.slice(button, end).includes('<Heart '))
    throw Error('This storefront version has a different favorites control. Start a new proposal.')
  const result = (source.slice(0, button) + source.slice(end + '          </button>\n'.length))
    .replace('Heart, ShoppingBasket', 'ShoppingBasket')
    .replace('  saved = ref<number[]>([]),\n', '')
    .replace("(page.value === 'Offers' ? p.old : saved.value.includes(p.id))", 'p.old')
    .replace("['Shop', 'Offers', 'Favorites']", "['Shop', 'Offers']")
    .replace(' or save a favorite', '')
  if (/\bsaved\b|\bHeart\b|favorites?/i.test(result))
    throw Error('Unexpected favorites references remain. No files changed.')
  return result
}
