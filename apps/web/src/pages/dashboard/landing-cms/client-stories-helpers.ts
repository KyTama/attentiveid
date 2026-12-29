import {
  LANDING_REPEATER_BOUNDS,
  TESTIMONIALS_HOMEPAGE_DEFAULT,
  testimonialKey,
  type ClientStoriesSection,
} from '@attentiveid/shared'

export type ClientStoryItem = ClientStoriesSection['items'][number]

export function countVisibleClientStories(section: ClientStoriesSection): number {
  const hiddenKeys = new Set(section.display?.hiddenKeys ?? [])
  return section.items.filter((item) => !hiddenKeys.has(testimonialKey(item))).length
}

export function updateClientStoryItemPreservingHidden(
  section: ClientStoriesSection,
  index: number,
  updater: (item: ClientStoryItem) => ClientStoryItem,
): ClientStoriesSection {
  const target = section.items[index]
  if (!target) return section

  const updatedItem = updater(target)
  const beforeKey = testimonialKey(target)
  const afterKey = testimonialKey(updatedItem)
  const nextItems = section.items.map((entry, idx) =>
    idx === index ? updatedItem : entry,
  )
  const currentDisplay = section.display

  if (
    beforeKey === afterKey ||
    !currentDisplay ||
    !currentDisplay.hiddenKeys.includes(beforeKey)
  ) {
    return {
      ...section,
      items: nextItems,
    }
  }

  const nextHiddenKeys = Array.from(
    new Set(
      currentDisplay.hiddenKeys.map((key) =>
        key === beforeKey ? afterKey : key,
      ),
    ),
  )

  return {
    ...section,
    display: {
      ...currentDisplay,
      hiddenKeys: nextHiddenKeys,
    },
    items: nextItems,
  }
}

export function removeClientStoryItem(
  section: ClientStoriesSection,
  index: number,
): ClientStoriesSection {
  if (
    section.items.length <= LANDING_REPEATER_BOUNDS.clientStories.min ||
    index < 0 ||
    index >= section.items.length
  ) {
    return section
  }

  const removedItem = section.items[index]
  if (!removedItem) return section

  const removedKey = testimonialKey(removedItem)
  const nextItems = section.items
    .filter((_, idx) => idx !== index)
    .map((item, position) => ({ ...item, position }))

  if (!section.display) {
    return {
      ...section,
      items: nextItems,
    }
  }

  const stillHasRemovedKey = nextItems.some(
    (item) => testimonialKey(item) === removedKey,
  )
  const nextHiddenKeys = stillHasRemovedKey
    ? section.display.hiddenKeys
    : section.display.hiddenKeys.filter((key) => key !== removedKey)

  return {
    ...section,
    display: {
      ...section.display,
      hiddenKeys: nextHiddenKeys,
    },
    items: nextItems,
  }
}

export function toggleClientStoryVisibility(
  section: ClientStoriesSection,
  key: string,
): ClientStoriesSection {
  const currentDisplay = section.display ?? {
    homepageCount: TESTIMONIALS_HOMEPAGE_DEFAULT,
    hiddenKeys: [],
  }
  const currentlyHidden = currentDisplay.hiddenKeys.includes(key)
  if (
    !currentlyHidden &&
    countVisibleClientStories(section) <= LANDING_REPEATER_BOUNDS.clientStories.min
  ) {
    return section
  }

  const nextHiddenKeys = currentlyHidden
    ? currentDisplay.hiddenKeys.filter((k) => k !== key)
    : Array.from(new Set([...currentDisplay.hiddenKeys, key]))

  return {
    ...section,
    display: {
      ...currentDisplay,
      hiddenKeys: nextHiddenKeys,
    },
  }
}
